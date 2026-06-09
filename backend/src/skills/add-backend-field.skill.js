// Skill: 新增后端字段
// 契约对齐 2-understand/18 §8；首期 describe_only + pseudo_patch，不真实写仓库
export default {
  skill_id: "add-backend-field",
  category: "engineering",
  served_stage: "skill_execution",
  trigger_task_type: "backend-field",
  input_schema: ["task.target_module", "task.verification"],
  output_schema: ["code_change_summary", "pseudo_patch", "verification_hint", "risks"],
  failure_schema: ["missing_target_file"],
  human_review_points: ["确认字段类型与可空性", "确认老数据默认值"],
  version: "0.1",

  run(task, ctx = {}) {
    const field = ctx.fieldName || "coverImage";
    const module = task.target_module || "Article model";
    return {
      code_change_summary: `在 ${module} 新增字段 ${field}（STRING，可空），创建/编辑接口透传该字段`,
      pseudo_patch: [
        `${module}: + ${field}: { type: DataTypes.STRING, allowNull: true }`,
        `routes: 创建/更新时读取并保存 req.body.article.${field}`,
      ],
      verification_hint: task.verification || `接口响应包含 ${field}`,
      risks: ["describe_only：未真实写入仓库", "真实文件路径占位 <CONDUIT>"],
    };
  },
};
