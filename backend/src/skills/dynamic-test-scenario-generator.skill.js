// Skill: 动态测试场景生成器
// 根据上游产物（PRD 验收、反模式、技术影响层、变更说明）动态生成测试场景
// 体现"测试场景由需求动态生成"的副出彩点
export default {
  skill_id: "dynamic-test-scenario-generator",
  category: "test",
  served_stage: "dynamic_test",
  trigger_task_type: "dynamic-test",
  input_schema: ["prd_acceptance", "anti_patterns", "technical_layers", "code_change_summary"],
  output_schema: ["test_scenarios", "test_results", "test_gate_result", "release_readiness"],
  failure_schema: ["no_acceptance"],
  human_review_points: ["确认 warning 是否可接受"],
  version: "0.1",

  run(task, ctx = {}) {
    const field = ctx.field || "coverImage";
    const acc = (ctx.prd_acceptance && ctx.prd_acceptance[0]) || `${field} 正常展示`;
    const anti = (ctx.anti_patterns && ctx.anti_patterns[0]) || "隐性约束缺失";
    const layers = (ctx.technical_layers || ["data", "backend", "frontend"]).join("/");

    const scenarios = [
      { type: "正常路径", case: `填写合法值后：${acc}` },
      { type: "边界路径", case: `${field} 为空/缺省时不展示空内容` },
      { type: "反模式路径", case: `针对「${anti}」：非法或缺失输入不致崩溃，降级展示` },
      { type: "回归路径", case: "原有创建/编辑/列表/详情功能不受影响" },
      { type: "跨栈一致性", case: `${layers} 各层 ${field} 字段命名与读写一致` },
    ];

    return {
      test_scenarios: scenarios,
      test_results: scenarios.map((s) => ({ type: s.type, status: "mock_pass" })),
      test_gate_result: "warning",
      failure_reason: null,
      feedback_target: null,
      release_readiness: "warning：Mock 通过，真实 lint/test 待执行后转 pass",
    };
  },
};
