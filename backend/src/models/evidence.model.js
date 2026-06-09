import { genId } from "../utils/id.js";

// Evidence 工厂：记录某次 Agent / Skill / Gate 动作的输入、输出、理由、上下文
export function createEvidence({
  stage,
  agent = null,
  skill = null,
  input_summary = "",
  output_summary = "",
  decision_reason = "",
  context_used = [],
  human_confirmed = false,
}) {
  return {
    evidence_id: genId("ev"),
    stage,
    agent,
    skill,
    input_summary,
    output_summary,
    decision_reason,
    context_used,
    human_confirmed,
    created_at: new Date().toISOString(),
  };
}
