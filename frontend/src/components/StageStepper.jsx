import { STAGES, STAGE_LABEL, statusClass } from "./constants.js";
import { InfoTip } from "./InfoTip.jsx";

// 左栏：垂直阶段进度（完成/当前/待办）+ 连接线
export function StageStepper({ card }) {
  const currentIdx = STAGES.indexOf(card?.current_stage);
  const done = card?.overall_status === "release_ready";

  return (
    <div className="stepper">
      <h2>
        交付主链路
        <InfoTip text="需求当前走到第几关。✓=已通过；⏸/! =停在此关，需你确认或补充后才进入下一步。" />
      </h2>
      <ol className="stage-list">
        {STAGES.map((s, idx) => {
          // 只有真正推进过（idx < 当前阶段）或整体已提测才打绿勾；当前阶段按状态显示
          let state = "pending";
          if (done || idx < currentIdx) state = "done";
          else if (idx === currentIdx) state = "current";

          // marker：完成=✓；当前停在 waiting_user=⏸（等确认）、blocked/returned=!（被拦下）；其余=序号
          let marker = idx + 1;
          if (state === "done") marker = "✓";
          else if (state === "current") {
            if (card.stage_status === "waiting_user") marker = "⏸";
            else if (card.stage_status === "blocked" || card.stage_status === "returned") marker = "!";
          }

          return (
            <li key={s} className={`stage ${state}`}>
              <span className="marker">{marker}</span>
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
