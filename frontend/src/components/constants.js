// 阶段中文标签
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

export const STAGE_LABEL = {
  intake: "原始需求",
  clarify: "需求澄清",
  prd: "PRD",
  technical_design: "技术方案",
  spec: "Spec 拆解",
  skill_execution: "Skill 执行",
  dynamic_test: "动态测试",
  release: "提测",
};

// 状态 -> 徽章样式类
export function statusClass(s) {
  if (s === "pass" || s === "release_ready") return "ok";
  if (s === "warning" || s === "waiting_user") return "warn";
  if (s === "fail" || s === "blocked" || s === "returned") return "bad";
  return "neutral";
}
