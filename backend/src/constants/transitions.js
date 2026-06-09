// 状态机转移表
// 对齐 3-spec/3-design/current.md §9 与 2-understand/13 §9 失败回退规则

// 正常推进：当前阶段 -> 下一阶段（release 无下一阶段）
export const NEXT = {
  intake: "clarify",
  clarify: "prd",
  prd: "technical_design",
  technical_design: "spec",
  spec: "skill_execution",
  skill_execution: "dynamic_test",
  dynamic_test: "release",
  release: null,
};

// 失败回退：当前阶段 fail 时回退到的上游阶段
export const FAIL_TARGET = {
  intake: "intake",
  clarify: "clarify",
  prd: "clarify",
  technical_design: "technical_design",
  spec: "technical_design",
  skill_execution: "spec",
  dynamic_test: "skill_execution",
  release: "dynamic_test",
};
