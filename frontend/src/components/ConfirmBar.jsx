import { STAGE_LABEL, statusClass } from "./constants.js";

// 人工确认条：阶段处理完停在 waiting_user 时出现，体现"每一步都有人工确认点"
export function ConfirmBar({ card, gate, busy, onConfirm, onReturn }) {
  if (card?.stage_status !== "waiting_user") return null;
  const cls = statusClass(gate?.result);
  return (
    <div className={`confirmbar ${cls}`}>
      <div className="cb-text">
        <span className="cb-stage">{STAGE_LABEL[card.current_stage]} 已处理</span>
        <span className={`badge ${cls}`}>Gate: {gate?.result}</span>
        <span className="cb-reason">{gate?.reason} —— 请人工确认是否进入下一步</span>
      </div>
      <div className="cb-actions">
        <button className="btn primary" disabled={busy} onClick={onConfirm}>
          确认通过 →
        </button>
        <button className="btn ghost dark" disabled={busy} onClick={onReturn}>
          退回上一步 ←
        </button>
      </div>
    </div>
  );
}
