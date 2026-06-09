// 阶段、状态、Gate 结果枚举 —— 全后端的单一事实源
// 字段口径对齐 2-understand/13-需求交付卡数据结构与Gate总表.md

// 8 个阶段
export const STAGES = [
  "intake",
  "clarify",
  "prd",
  "technical_design",
  "spec",
  "skill_execution",
  "dynamic_test",
  "release",
];

// 阶段状态
export const STAGE_STATUS = [
  "not_started",
  "in_progress",
  "waiting_user",
  "pass",
  "warning",
  "fail",
  "blocked",
  "returned",
];

// 总体状态
export const OVERALL_STATUS = [
  "active",
  "paused",
  "release_ready",
  "closed",
  "archived",
];

// Gate 结果
export const GATE_RESULT = ["pass", "warning", "fail", "blocked"];

// 卡片中按阶段承载产物的字段名（与 STAGES 一一对应，供后续阶段回填）
export const STAGE_FIELDS = [
  "raw_requirement",
  "clarification",
  "prd",
  "technical_design",
  "spec",
  "skill_execution",
  "dynamic_test",
  "release",
];

export const isStage = (v) => STAGES.includes(v);
export const isStageStatus = (v) => STAGE_STATUS.includes(v);
export const isGateResult = (v) => GATE_RESULT.includes(v);
