// Orchestrator：根据 Gate 结果推进/退回需求交付卡，并写 Evidence 留痕
import * as cardService from "./card.service.js";
import { ServiceError } from "./card.service.js";
import * as evidenceService from "./evidence.service.js";
import * as gateService from "./gate.service.js";
import { getAgent, getStageProduct } from "../agents/mock-agents.js";
import * as skillRunner from "./skill-runner.service.js";
import { applyCoverImageChange } from "../conduit/coverimage-change.js";
import { runConduitTests } from "../conduit/test-runner.js";
import { modelAvailable } from "../adapters/model.adapter.js";
import { clarifyWithModel } from "../agents/clarify.agent.js";
import { NEXT, FAIL_TARGET } from "../constants/transitions.js";
import { isStage } from "../constants/enums.js";

// 在卡上落实"推进到下一阶段"
function applyAdvance(card, stage) {
  const next = NEXT[stage];
  if (next === null) {
    // release：终态，标记可提测
    card.stage_status = "pass";
    card.overall_status = "release_ready";
  } else {
    card.current_stage = next;
    card.stage_status = "in_progress";
  }
}

// 推进：默认自动跑 Gate；也可传 gateResult 显式覆盖（便于测试与 Mock Agent 接管）
export async function advance(cardId, { gateResult, humanConfirmed = false } = {}) {
  const card = await cardService.getCard(cardId);
  if (!card) throw new ServiceError("NOT_FOUND", `card 不存在: ${cardId}`);

  const stage = card.current_stage;

  const gate = gateResult
    ? { stage, result: gateResult, reason: "显式指定 Gate 结果", overridden: true }
    : gateService.evaluate(card, stage);

  let advanced = false;
  let needsConfirmation = false;
  let message = "";

  switch (gate.result) {
    case "pass":
      applyAdvance(card, stage);
      advanced = true;
      message = `gate pass，推进到 ${card.current_stage}`;
      break;
    case "warning":
      if (humanConfirmed) {
        applyAdvance(card, stage);
        advanced = true;
        message = `warning 已人工确认，推进到 ${card.current_stage}`;
      } else {
        card.stage_status = "waiting_user";
        needsConfirmation = true;
        message = "warning：需人工确认后方可推进";
      }
      break;
    case "fail": {
      const target = FAIL_TARGET[stage];
      card.current_stage = target;
      card.stage_status = "returned";
      message = `gate fail，回退到 ${target}`;
      break;
    }
    case "blocked":
    default:
      card.stage_status = "blocked";
      message = "gate blocked，停留当前阶段补充条件";
      break;
  }

  await cardService.saveCard(card);
  await evidenceService.addEvidence(cardId, {
    stage,
    agent: "Orchestrator",
    skill: "gate-engine",
    input_summary: `stage=${stage}`,
    output_summary: `gate=${gate.result}; ${message}`,
    decision_reason: gate.reason,
    context_used: ["card state"],
    human_confirmed: humanConfirmed,
  });

  return { card, gate, advanced, needsConfirmation, message };
}

// 工程任务类型 -> 由 Skill Runner 承接
const ENGINEERING_TASK_TYPES = ["backend-field", "form-input", "frontend-display"];

// 字段名：coverImage 样例用真实字段名，通用需求用占位
const fieldOf = (card) => (card.mock_key === "coverImage" ? "coverImage" : "目标字段");

// 用 Skill Runner 执行 spec 中的工程任务，聚合为 skill_execution 产物
async function runSkillExecution(card) {
  const tasks = (card.spec?.spec_tasks ?? []).filter((t) =>
    ENGINEERING_TASK_TYPES.includes(t.task_type)
  );
  const ctx = { fieldName: fieldOf(card), core_goal: card.clarification?.core_goal };

  const skill_results = [];
  for (const t of tasks) {
    skill_results.push(await skillRunner.runSkill(t, ctx));
  }
  const hit = skill_results.filter((r) => r.skill_id);

  const risks = [...new Set(hit.flatMap((r) => r.output?.risks ?? []))];
  const product = {
    matched_engineering_skills: hit.map((r) => r.skill_id),
    skill_results,
    code_change_summary: hit.map((r) => r.output.code_change_summary).join("；"),
    pseudo_patch: hit.flatMap((r) => r.output.pseudo_patch),
    verification_hint: hit.map((r) => r.output.verification_hint).join("；"),
    skill_risks: risks,
    skill_execution_status: "warning",
    skill_gate_result: "warning",
    real_change: false,
  };

  // coverImage：对 Conduit 实仓做真实变更，产出真实 git diff
  if (card.mock_key === "coverImage") {
    try {
      const real = await applyCoverImageChange();
      product.real_change = true;
      product.applied_files = real.applied_files;
      product.migration_file = real.migration_file;
      product.real_diff = real.diff;
      product.skill_execution_status = "applied";
      product.skill_gate_result = "pass";
    } catch (e) {
      product.real_error = String(e);
    }
  }
  return product;
}

// 动态测试：调用 dynamic-test-scenario-generator Skill，按上游产物生成测试场景
async function runDynamicTest(card) {
  const ctx = {
    field: fieldOf(card),
    prd_acceptance: card.prd?.prd_acceptance,
    anti_patterns: card.clarification?.anti_patterns,
    technical_layers: card.technical_design?.technical_layers,
    code_change_summary: card.skill_execution?.code_change_summary,
  };
  const res = await skillRunner.runSkill(
    { task_id: "T05", task_type: "dynamic-test", suggested_skill: "dynamic-test-scenario-generator" },
    ctx
  );
  const product = res.output ?? {};

  // coverImage：跑真实单测，用真实结果覆盖准出结论
  if (card.mock_key === "coverImage") {
    try {
      const t = await runConduitTests();
      product.real_test = { command: t.command, passed: t.passed, summary: t.summary };
      product.test_gate_result = t.passed ? "pass" : "fail";
      product.release_readiness = t.passed
        ? "真实单测通过（node 环境，无需 DB）"
        : "真实单测失败，需修复";
    } catch (e) {
      product.real_test = { error: String(e) };
    }
  }
  return product;
}

// 提测摘要：Reporter 从全卡真实数据聚合，不读 mock
async function runRelease(card) {
  // 真实路径：真改代码 + 真单测通过 -> final pass；否则 warning
  const realPass =
    card.skill_execution?.real_change === true &&
    card.dynamic_test?.test_gate_result === "pass";
  const warn = !realPass;
  return {
    release_summary: `${card.prd?.prd_summary || card.title}（describe_only + pseudo_patch，未真实写入 Conduit）`,
    change_list: card.skill_execution?.pseudo_patch ?? [],
    risk_list: [
      ...new Set([
        ...(card.skill_execution?.skill_risks ?? []),
        ...(card.prd?.prd_risks ?? []),
        ...(card.technical_design?.technical_risks ?? []),
      ]),
    ],
    test_summary: `${(card.dynamic_test?.test_scenarios ?? []).length} 类测试场景，结论 ${
      card.dynamic_test?.test_gate_result ?? "-"
    }；真实 lint/test 待补`,
    ai_usage_summary: "全流程由 Mock Agent 与可注册 Skill 产出，未调用真实模型",
    final_gate_result: warn ? "warning" : "pass",
  };
}

// 计算驱动的阶段（非 Mock 推理，由上游产物聚合而来）
const COMPUTED = {
  skill_execution: {
    agent: "Skill Runner",
    build: runSkillExecution,
    skill: (p) => p.matched_engineering_skills.join("/") || "skill-runner",
    summary: (p) => `命中 ${p.matched_engineering_skills.length} 个 Skill，输出变更说明与伪 patch`,
    reason: "按 task_type/suggested_skill 命中可注册 Skill",
    context_used: ["spec.spec_tasks"],
  },
  dynamic_test: {
    agent: "Test Agent",
    build: runDynamicTest,
    skill: () => "dynamic-test-scenario-generator",
    summary: (p) => `生成 ${(p.test_scenarios ?? []).length} 类测试场景，准出 ${p.test_gate_result}`,
    reason: "测试场景由 PRD 验收/反模式/技术影响动态生成",
    context_used: ["prd", "skill_execution", "clarification"],
  },
  release: {
    agent: "Reporter Agent",
    build: runRelease,
    skill: () => "release-summary-generator",
    summary: (p) => `输出提测摘要，final=${p.final_gate_result}`,
    reason: "从全卡产物聚合提测摘要与风险清单",
    context_used: ["all stages"],
  },
};

// 只产出当前阶段产物并写 Evidence（不推进）：computed 阶段由上游聚合/Skill 驱动，其余 Mock/模型
async function produceStage(cardId, { mockKey } = {}) {
  const card = await cardService.getCard(cardId);
  if (!card) throw new ServiceError("NOT_FOUND", `card 不存在: ${cardId}`);

  const stage = card.current_stage;
  const comp = COMPUTED[stage];

  if (comp) {
    const product = await comp.build(card);
    card[stage] = { ...card[stage], ...product };
    await cardService.saveCard(card);
    await evidenceService.addEvidence(cardId, {
      stage,
      agent: comp.agent,
      skill: comp.skill(product),
      input_summary: `${stage} 阶段输入`,
      output_summary: comp.summary(product),
      decision_reason: comp.reason,
      context_used: comp.context_used,
      human_confirmed: false,
    });
  } else {
    const agent = getAgent(stage);
    if (agent) {
      let product;
      let usedModel = false;
      // clarify 阶段：配置了真实模型则调豆包，否则回退 Mock
      if (stage === "clarify" && modelAvailable()) {
        try {
          product = await clarifyWithModel(card.raw_requirement?.source_text || card.title);
          usedModel = true;
        } catch (e) {
          product = await getStageProduct(card, stage);
          product._model_error = String(e);
        }
      } else {
        product = await getStageProduct(card, stage);
      }
      card[agent.field] = { ...card[agent.field], ...product };
      await cardService.saveCard(card);
      await evidenceService.addEvidence(cardId, {
        stage,
        agent: usedModel ? "Clarify Agent (豆包)" : agent.name,
        skill: usedModel ? "ark-clarify" : agent.skill,
        input_summary: `${stage} 阶段输入`,
        output_summary: usedModel
          ? `豆包真实澄清，tokens=${product.ai_usage?.total_tokens ?? "?"}`
          : `产出 ${agent.field}`,
        decision_reason: usedModel ? "真实模型调用" : "Mock Agent 产物",
        context_used: [
          usedModel
            ? "model:ark"
            : card.mock_key === "coverImage"
              ? "mock:coverImage"
              : "mock:generic",
        ],
        human_confirmed: false,
      });
    }
  }

}

// 处理当前阶段并按 Gate 自动推进（用于"自动跑完"和 run-all）
export async function runStage(cardId, { autoConfirmWarning = true, mockKey } = {}) {
  await produceStage(cardId, { mockKey });
  return advance(cardId, { humanConfirmed: autoConfirmWarning });
}

// 只处理当前阶段，停在 waiting_user 等待人工确认（不自动推进）
export async function processStage(cardId, { mockKey } = {}) {
  await produceStage(cardId, { mockKey });
  const card = await cardService.getCard(cardId);
  card.stage_status = "waiting_user";
  await cardService.saveCard(card);
  return { card, gate: gateService.evaluate(card, card.current_stage) };
}

// 自动跑完整链路：从当前阶段循环推进到 release_ready（或在 blocked/未推进处停止）
export async function runAll(cardId, { reset = false, mockKey, maxSteps = 16 } = {}) {
  if (reset) await cardService.resetCard(cardId);
  const trace = [];
  for (let i = 0; i < maxSteps; i++) {
    const card = await cardService.getCard(cardId);
    if (!card) throw new ServiceError("NOT_FOUND", `card 不存在: ${cardId}`);
    if (card.overall_status === "release_ready") break;
    const from = card.current_stage;
    const res = await runStage(cardId, { autoConfirmWarning: true, mockKey });
    trace.push({
      stage: from,
      gate: res.gate.result,
      advanced: res.advanced,
      status: res.card.stage_status,
    });
    if (!res.advanced) break; // blocked / 需确认未确认 -> 停止，避免死循环
  }
  const card = await cardService.getCard(cardId);
  return { card, trace };
}

// 退回到指定上游阶段
export async function returnTo(cardId, targetStage) {
  if (!isStage(targetStage)) {
    throw new ServiceError("VALIDATION", `非法目标阶段: ${targetStage}`);
  }
  const card = await cardService.getCard(cardId);
  if (!card) throw new ServiceError("NOT_FOUND", `card 不存在: ${cardId}`);

  const from = card.current_stage;
  card.current_stage = targetStage;
  card.stage_status = "returned";
  await cardService.saveCard(card);

  await evidenceService.addEvidence(cardId, {
    stage: from,
    agent: "Orchestrator",
    skill: "return",
    input_summary: `current=${from}`,
    output_summary: `从 ${from} 退回到 ${targetStage}`,
    decision_reason: "人工退回",
    context_used: ["card state"],
    human_confirmed: true,
  });

  return { card, from, to: targetStage };
}
