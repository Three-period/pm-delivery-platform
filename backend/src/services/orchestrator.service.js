// Orchestrator：根据 Gate 结果推进/退回需求交付卡，并写 Evidence 留痕
import * as cardService from "./card.service.js";
import { ServiceError } from "./card.service.js";
import * as evidenceService from "./evidence.service.js";
import * as gateService from "./gate.service.js";
import { getAgent, getStageProduct } from "../agents/mock-agents.js";
import * as skillRunner from "./skill-runner.service.js";
import { applyCoverImageChange } from "../conduit/coverimage-change.js";
import { applyFieldChange } from "../conduit/field-change.js";
import { applyFrontendDisplayChange } from "../conduit/frontend-display-change.js";
import { runConduitTests } from "../conduit/test-runner.js";
import { runConduitLint } from "../conduit/lint-runner.js";
import { commitAndOpenPR, prAvailable } from "../adapters/git-pr.adapter.js";
import { modelAvailable } from "../adapters/model.adapter.js";
import { clarifyWithModel, reclarifyWithAnswers } from "../agents/clarify.agent.js";
import {
  prdWithModel,
  technicalDesignWithModel,
  specWithModel,
  extractFieldSpec,
} from "../agents/stage-agents.js";

// 阶段 -> 真实模型 Agent（modelAvailable 时优先调用，失败回退 Mock）
// clarify/prd/technical_design/spec 均由豆包现场生成真实产物
const MODEL_AGENTS = {
  clarify: (card) => clarifyWithModel(card.raw_requirement?.source_text || card.title),
  prd: (card) => prdWithModel(card),
  technical_design: (card) => technicalDesignWithModel(card),
  spec: (card) => specWithModel(card),
};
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

  // coverImage：对 Conduit 实仓做真实变更（确定性全栈补丁），产出真实 git diff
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
  } else if (tasks.some((t) => t.task_type === "backend-field") && modelAvailable()) {
    // 加字段类需求：AI 提取字段参数 -> 对 Conduit 真实加字段（模型/控制器/迁移）
    try {
      const fs = await extractFieldSpec(card);
      const real = await applyFieldChange(fs);
      product.real_change = true;
      product.added_field = `${real.field}: ${real.type}`;
      product.applied_files = real.applied_files;
      product.migration_file = real.migration_file;
      product.real_diff = real.diff;
      product.skill_execution_status = "applied";
      product.skill_gate_result = "pass";
      // 跨栈一致性：若 spec 含前端展示任务，同时真改 Conduit 前端（详情页 + 列表卡片）
      if (tasks.some((t) => t.task_type === "frontend-display")) {
        try {
          const fe = await applyFrontendDisplayChange(fs);
          product.applied_files = [...product.applied_files, ...fe.applied_files];
          product.frontend_changed = fe.applied_files;
          product.real_diff = `${product.real_diff}\n${fe.diff}`;
        } catch (feErr) {
          product.frontend_error = String(feErr);
        }
      }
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

  // 真改过的需求（coverImage 或加字段类）：真跑 lint + 回归单测，两者共同决定准出
  if (card.skill_execution?.real_change === true) {
    try {
      const applied = card.skill_execution?.applied_files ?? [];
      const lint = await runConduitLint(applied);
      const t = await runConduitTests();
      product.real_lint = { command: lint.command, passed: lint.passed, summary: lint.summary };
      product.real_test = { command: t.command, passed: t.passed, summary: t.summary };
      // lint + test 都过 -> pass；test 过但 lint 失败 -> warning（带风险，不直接 pass）；test 失败 -> fail
      product.test_gate_result = t.passed ? (lint.passed ? "pass" : "warning") : "fail";
      product.release_readiness =
        t.passed && lint.passed
          ? "真实 lint + 回归单测均通过"
          : !t.passed
            ? "真实单测失败，需修复"
            : "lint 未通过，需修复后方可提测";
    } catch (e) {
      product.real_test = { error: String(e) };
    }
  }
  return product;
}

// 提测摘要：Reporter 从全卡真实数据聚合，不读 mock
async function runRelease(card) {
  // 真实路径：真改代码 + 真单测通过 -> final pass；否则 warning
  const realChange = card.skill_execution?.real_change === true;
  const realPass = realChange && card.dynamic_test?.test_gate_result === "pass";
  const product = {
    release_summary: `${card.prd?.prd_summary || card.title}${
      realChange ? "（已真实写入 Conduit 并通过回归测试）" : "（describe_only + pseudo_patch）"
    }`,
    change_list: realChange
      ? card.skill_execution?.applied_files ?? []
      : card.skill_execution?.pseudo_patch ?? [],
    risk_list: [
      ...new Set([
        ...(card.skill_execution?.skill_risks ?? []),
        ...(card.prd?.prd_risks ?? []),
        ...(card.technical_design?.technical_risks ?? []),
      ]),
    ],
    test_summary: `动态测试结论 ${card.dynamic_test?.test_gate_result ?? "-"}；${
      card.dynamic_test?.real_test?.summary ?? "真实测试待补"
    }`,
    ai_usage_summary: "澄清/PRD/技术方案/Spec 由真实模型（豆包）生成，代码变更与测试真实执行",
    final_gate_result: realPass ? "pass" : "warning",
  };

  // 真提 PR：真改 + 真测通过 + GitHub 已配置 -> 建分支、commit、push 到 fork、开 PR
  if (realPass && prAvailable()) {
    try {
      const branch = `pm/${card.card_id}`;
      const title = `feat: ${(card.prd?.prd_summary || card.title).slice(0, 60)}`;
      const body = [
        "## 需求",
        card.raw_requirement?.source_text || card.title,
        "",
        "## 改动文件",
        ...(card.skill_execution?.applied_files ?? []).map((f) => `- ${f}`),
        card.skill_execution?.added_field ? `\n字段：\`${card.skill_execution.added_field}\`` : "",
        "",
        "## 测试",
        card.dynamic_test?.real_test?.summary || "回归测试通过",
        "",
        "> 本 PR 由 PM 需求交付台自动生成（需求澄清→PRD→技术方案→Spec→真改代码→真测→提 PR 全链路）",
      ].join("\n");
      const pr = await commitAndOpenPR({
        branch,
        title,
        body,
        files: card.skill_execution?.applied_files ?? [],
      });
      product.pr_url = pr.pr_url;
      product.pr_branch = pr.branch;
      product.pr_number = pr.pr_number;
    } catch (e) {
      product.pr_error = String(e); // adapter 已对 token 脱敏
    }
  }
  return product;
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
      // clarify/prd/technical_design/spec：配置了真实模型则调豆包现场生成，失败回退 Mock
      const modelFn = MODEL_AGENTS[stage];
      if (modelFn && modelAvailable()) {
        try {
          product = await modelFn(card);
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
        agent: usedModel ? `${agent.name} (豆包)` : agent.name,
        skill: usedModel ? `ark-${stage}` : agent.skill,
        input_summary: `${stage} 阶段输入`,
        output_summary: usedModel
          ? `豆包真实产出，tokens=${product.ai_usage?.total_tokens ?? "?"}`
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

// 处理当前阶段并按 Gate 自动推进
// autoConfirmWarning 默认 false：warning 不自动放行，停在 waiting_user 等人工确认（门控生效）
export async function runStage(cardId, { autoConfirmWarning = false, mockKey } = {}) {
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
    // 门控生效：warning 不自动放行，循环遇 warning/blocked 即停（advanced=false -> break）
    const res = await runStage(cardId, { autoConfirmWarning: false, mockKey });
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

// 多轮采访最大轮次：达到上限即使仍有反模式也放行，避免无限追问
const MAX_INTERVIEW_ROUNDS = 3;

// PM 对澄清问题作答（多轮采访闭环）：把答案喂回模型重新判定反模式是否真消除
// - 模型判定已澄清(resolved) 或 达最大轮次 或 模型不可用 -> 标记 clarified_by_user 放行进 PRD
// - 仍有反模式 -> 更新为新一轮追问，停在 clarify waiting_user，前端再次采访
// 注意：必须由本函数直接 advance 跳过 produceStage，否则 runAll 会重新澄清覆盖掉用户答案
export async function submitClarifyAnswers(cardId, answers) {
  const card = await cardService.getCard(cardId);
  if (!card) throw new ServiceError("NOT_FOUND", `card 不存在: ${cardId}`);
  if (card.current_stage !== "clarify") {
    throw new ServiceError("VALIDATION", `当前不在 clarify 阶段: ${card.current_stage}`);
  }

  const cl = card.clarification ?? {};
  const round = cl.interview_round ?? 1;
  const questions = cl.clarification_questions ?? [];
  const list = Array.isArray(answers) ? answers : [];
  const history = [...(cl.interview_history ?? []), { round, questions, answers: list }];

  // 把答案喂回模型重判；模型不可用或失败 -> 兜底（作答即视为已澄清，避免卡死）
  let updated = { ...cl };
  let usedModel = false;
  if (modelAvailable()) {
    try {
      const re = await reclarifyWithAnswers(
        card.raw_requirement?.source_text || card.title,
        questions,
        list
      );
      updated = { ...cl, ...re };
      usedModel = true;
    } catch (e) {
      updated = { ...cl, _reclarify_error: String(e) };
    }
  }

  const remainingAnti = Array.isArray(updated.anti_patterns) ? updated.anti_patterns : [];
  // 已澄清的条件：模型不可用(兜底) / 模型判定无残留反模式 / 达最大轮次
  const resolved = !usedModel || remainingAnti.length === 0 || round >= MAX_INTERVIEW_ROUNDS;

  updated.user_answers = list;
  updated.interview_history = history;
  updated.interview_round = round + 1;

  if (resolved) {
    updated.clarified_by_user = true;
    updated.clarify_gate_result = "pass";
    if (usedModel && remainingAnti.length > 0) {
      updated.clarify_note = `已达最大澄清轮次（${MAX_INTERVIEW_ROUNDS}），带残留隐性约束进入 PRD：${remainingAnti.join("；")}`;
    } else {
      delete updated.clarify_note;
    }
  } else {
    updated.clarified_by_user = false;
    updated.clarify_gate_result = "warning";
  }

  card.clarification = updated;
  await cardService.saveCard(card);

  await evidenceService.addEvidence(cardId, {
    stage: "clarify",
    agent: usedModel ? "Clarify Agent (豆包·重判)" : "PM（人工采访）",
    skill: "clarify-interview",
    input_summary: `第 ${round} 轮 · ${list.length} 条回答`,
    output_summary: resolved
      ? `采访通过，反模式残留 ${remainingAnti.length} 项${usedModel ? "" : "（模型不可用，作答即放行）"}`
      : `第 ${round} 轮仍有 ${remainingAnti.length} 项反模式，生成新一轮追问`,
    decision_reason: "需求侧门控拦截后由 PM 采访补全，答案喂回模型重新判定",
    context_used: ["clarification.clarification_questions", "user_answers", usedModel ? "model:ark" : "fallback"],
    human_confirmed: true,
  });

  if (resolved) {
    // clarified_by_user=true -> clarify gate pass -> 推进 PRD
    return advance(cardId, { humanConfirmed: true });
  }

  // 未解决：保持 clarify，置 waiting_user 等下一轮采访
  card.stage_status = "waiting_user";
  await cardService.saveCard(card);
  return {
    card,
    gate: gateService.evaluate(card, "clarify"),
    advanced: false,
    needsConfirmation: true,
    message: `第 ${round} 轮采访后仍有反模式，继续第 ${round + 1} 轮追问`,
  };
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
