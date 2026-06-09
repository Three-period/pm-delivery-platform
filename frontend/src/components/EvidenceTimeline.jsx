import { STAGE_LABEL } from "./constants.js";

// 右栏：证据链时间线
export function EvidenceTimeline({ items = [] }) {
  return (
    <div className="panel">
      <h3>证据链 <span className="badge neutral">{items.length}</span></h3>
      {items.length === 0 && <p className="muted">暂无证据</p>}
      <ol className="timeline">
        {items.map((e) => (
          <li key={e.evidence_id} className="ev">
            <div className="ev-head">
              <span className="badge neutral">{STAGE_LABEL[e.stage] ?? e.stage}</span>
              <span className="ev-agent">{e.agent}</span>
              {e.skill && <span className="ev-skill mono">{e.skill}</span>}
            </div>
            <div className="ev-body">{e.output_summary}</div>
            {e.decision_reason && <div className="ev-reason muted">理由：{e.decision_reason}</div>}
          </li>
        ))}
      </ol>
    </div>
  );
}
