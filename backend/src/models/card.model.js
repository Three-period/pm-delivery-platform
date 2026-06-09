// RequirementCard 工厂：产出一张处于 intake 阶段的空壳需求交付卡
// 8 个阶段字段初始化为空对象，由后续阶段（clarify/prd/...）回填
export function createEmptyCard({ card_id, run_id, title, source_text, mock_key = null }) {
  const now = new Date().toISOString();
  return {
    card_id,
    run_id,
    title,
    // coverImage = 精修样例；null/其他 = 通用模板流程
    mock_key,
    current_stage: "intake",
    stage_status: "in_progress",
    overall_status: "active",
    // 阶段产物
    raw_requirement: source_text ? { source_text } : {},
    clarification: {},
    prd: {},
    technical_design: {},
    spec: {},
    skill_execution: {},
    dynamic_test: {},
    release: {},
    // 留痕
    evidence: [],
    feedback: [],
    // 元信息
    version: "0.1",
    created_at: now,
    updated_at: now,
  };
}
