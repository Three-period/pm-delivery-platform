import { STAGES, STAGE_LABEL, statusClass } from "./constants.js";

// 左栏：垂直阶段进度（完成/当前/待办）+ 连接线
export function StageStepper({ card }) {
  const currentIdx = STAGES.indexOf(card?.current_stage);
  const done = card?.overall_status === "release_ready";

  return (
    <div className="stepper">
      <h2>交付主链路</h2>
      <ol className="stage-list">
        {STAGES.map((s, idx) => {
          let state = "pending";
          if (done || idx < currentIdx) state = "done";
          else if (idx === currentIdx) state = "current";
          return (
            <li key={s} className={`stage ${state}`}>
              <span className="marker">{state === "done" ? "✓" : idx + 1}</span>
              <span className="stage-name">{STAGE_LABEL[s]}</span>
              {state === "current" && (
                <span className={`badge ${statusClass(card.stage_status)}`}>{card.stage_status}</span>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
