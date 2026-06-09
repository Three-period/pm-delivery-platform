// Skill: 表单新增输入项
export default {
  skill_id: "add-form-input",
  category: "engineering",
  served_stage: "skill_execution",
  trigger_task_type: "form-input",
  input_schema: ["task.target_module", "task.verification"],
  output_schema: ["code_change_summary", "pseudo_patch", "verification_hint", "risks"],
  failure_schema: ["missing_target_file"],
  human_review_points: ["确认输入控件类型与校验强度"],
  version: "0.1",

  run(task, ctx = {}) {
    const field = ctx.fieldName || "coverImage";
    const module = task.target_module || "Editor 表单";
    return {
      code_change_summary: `在 ${module} 新增 ${field} 输入框（URL 文本，非必填），提交时带上该字段`,
      pseudo_patch: [
        `${module}: + <input name="${field}" placeholder="封面图链接" value={form.${field}} onChange=... />`,
        `submit: payload.article.${field} = form.${field}`,
      ],
      verification_hint: task.verification || `表单可输入 ${field} 并随文章提交`,
      risks: ["describe_only：未真实写入仓库", "URL 仅弱约束"],
    };
  },
};
