// Mock Agent 注册表：阶段 -> 处理该阶段的 Agent
// 每个 Agent 从 Mock 数据包取出本阶段产物，写入需求交付卡对应字段
// 真实模型接入时，只需把 produce() 换成真实 Agent 调用，编排不变
import * as store from "../adapters/file-store.adapter.js";

// 阶段 -> 卡片承载字段（对齐 enums.STAGE_FIELDS）
const STAGE_FIELD = {
  intake: "raw_requirement",
  clarify: "clarification",
  prd: "prd",
  technical_design: "technical_design",
  spec: "spec",
  skill_execution: "skill_execution",
  dynamic_test: "dynamic_test",
  release: "release",
};

// 阶段 -> Agent 元信息（名称与所用 Skill，写入 Evidence）
const AGENT_META = {
  intake: { name: "Intake Agent", skill: "requirement-typer" },
  clarify: { name: "Clarify Agent", skill: "clarify-question-generator" },
  prd: { name: "PRD Agent", skill: "prd-draft-generator" },
  technical_design: { name: "Architect Agent", skill: "impact-analyzer" },
  spec: { name: "Spec Agent", skill: "spec-task-splitter" },
  skill_execution: { name: "Skill Runner", skill: "add-backend-field/add-form-input/add-frontend-display" },
  dynamic_test: { name: "Test Agent", skill: "dynamic-test-scenario-generator" },
  release: { name: "Reporter Agent", skill: "release-summary-generator" },
};

// 加载 Mock 数据包（按 mock_key，缺省 coverImage）
export async function loadMockPack(mockKey = "coverImage") {
  const pack = await store.readJson("mocks", mockKey);
  if (!pack) throw new Error(`Mock 数据包不存在: ${mockKey}`);
  return pack;
}

// 通用 Mock：任意需求文本都能走完整流程（产物为模板，引用原始需求）
function buildGenericStage(card, stage) {
  const txt = (card.raw_requirement?.source_text || card.title || "未命名需求").trim();
  const short = txt.length > 24 ? txt.slice(0, 24) + "…" : txt;
  const map = {
    intake: {
      requirement_type: "通用需求（Mock 模板）",
      intake_quality: "待澄清",
      intake_gate_result: "pass",
    },
    clarify: {
      completeness_level: "基本充分",
      core_goal: txt,
      target_user: "目标用户（待明确）",
      usage_scenario: "（待明确）",
      in_scope: [short],
      out_of_scope: ["本期暂不扩展的部分"],
      constraints: ["在 MVP 范围内实现", "不破坏既有功能"],
      acceptance_direction: "功能可用且不影响既有功能",
      clarification_questions: [
        "该需求是必填还是可选？",
        "涉及哪些页面或接口？",
        "是否需要后端字段，还是仅前端？",
      ],
      user_answers: ["（示例）按常规默认", "（示例）相关列表/详情页", "（示例）按需新增"],
      anti_patterns: ["需求描述较粗，存在隐性约束"],
      clarify_gate_result: "pass",
    },
    prd: {
      prd_mode: "新建/变更",
      prd_summary: `针对「${short}」形成 PRD`,
      prd_rules: ["按澄清结论实现"],
      prd_acceptance: [`${short} 功能可用`, "不破坏既有功能"],
      prd_risks: ["需求细节待补"],
      prd_gate_result: "pass",
    },
    technical_design: {
      technical_layers: ["frontend", "backend"],
      candidate_modules: ["相关页面", "相关接口/模型"],
      technical_path: `实现「${short}」涉及的前后端改动`,
      matched_skills: ["add-backend-field", "add-frontend-display"],
      technical_risks: ["真实文件路径未知（Conduit 占位）"],
      context_packages: {
        C0: "需求包：澄清结论与 PRD 验收",
        C1: "架构包：目标仓库分层",
        C2: "模块包：相关页面与接口",
        C3: "证据包：相似历史方案",
      },
      technical_gate_result: "warning",
    },
    spec: {
      spec_tasks: [
        {
          task_id: "T01",
          task_type: "backend-field",
          target_layer: "backend",
          target_module: "相关模型",
          suggested_skill: "add-backend-field",
          verification: "接口响应包含新字段",
        },
        {
          task_id: "T02",
          task_type: "frontend-display",
          target_layer: "frontend",
          target_module: "相关页面",
          suggested_skill: "add-frontend-display",
          verification: "页面展示该字段",
        },
        {
          task_id: "T03",
          task_type: "dynamic-test",
          target_layer: "test",
          target_module: "测试场景",
          suggested_skill: "dynamic-test-scenario-generator",
          verification: "生成测试场景",
        },
      ],
      task_dependencies: [],
      spec_gate_result: "pass",
    },
  };
  return map[stage] ?? {};
}

// 取得某阶段产物：coverImage 用精修样例文件，其余用通用模板
export async function getStageProduct(card, stage) {
  if (card.mock_key === "coverImage") {
    const pack = await loadMockPack("coverImage");
    return pack?.stages?.[stage] ?? {};
  }
  return buildGenericStage(card, stage);
}

// 取得某阶段的 Agent 描述与产物
export function getAgent(stage) {
  const meta = AGENT_META[stage];
  const field = STAGE_FIELD[stage];
  if (!meta || !field) return null;
  return {
    stage,
    name: meta.name,
    skill: meta.skill,
    field,
    // 从 Mock 包取本阶段产物
    produce: (pack) => pack?.stages?.[stage] ?? {},
  };
}

export { STAGE_FIELD, AGENT_META };
