// Skill: 前端展示已有字段
export default {
  skill_id: "add-frontend-display",
  category: "engineering",
  served_stage: "skill_execution",
  trigger_task_type: "frontend-display",
  input_schema: ["task.target_module", "task.verification"],
  output_schema: ["code_change_summary", "pseudo_patch", "verification_hint", "risks"],
  failure_schema: ["missing_target_file"],
  human_review_points: ["确认无值时的降级展示"],
  version: "0.1",

  run(task, ctx = {}) {
    const field = ctx.fieldName || "coverImage";
    const module = task.target_module || "展示组件";
    return {
      code_change_summary: `在 ${module} 条件渲染 ${field}：有值时展示图片，无值时不展示空图`,
      pseudo_patch: [
        `${module}: + {article.${field} && <img src={article.${field}} alt="cover" />}`,
      ],
      verification_hint: task.verification || `有值展示、无值不渲染`,
      risks: ["describe_only：未真实写入仓库"],
    };
  },
};
