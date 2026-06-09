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
      code_change_summary: `在 ${module} 按字段类型条件渲染 ${field}（详情页 + 列表卡片），无值时不渲染空节点`,
      pseudo_patch: [
        `${module}: + {article.${field} && <span className="article-${field}">…按类型展示…</span>}`,
      ],
      verification_hint: task.verification || `有值展示、无值不渲染；前端 build/lint 不破`,
      // 真改由 orchestrator 调 conduit/frontend-display-change.js 落地，非 describe_only
      risks: ["真改前端展示组件，需确保前端构建/lint 不破坏"],
    };
  },
};
