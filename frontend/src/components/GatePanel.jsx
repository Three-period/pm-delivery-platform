import { statusClass } from "./constants.js";

// 右栏：当前阶段 Gate 判定（按结果着色的 banner）
export function GatePanel({ gate }) {
  if (!gate) return null;
  const cls = statusClass(gate.result);
  return (
    <div className={`panel gate gate-${cls}`}>
      <h3>
        Gate 判定
        <span className={`badge ${cls}`}>{gate.result}</span>
      </h3>
      <div className="kv"><span className="k">阶段</span><div className="v">{gate.stage}</div></div>
      <div className="kv"><span className="k">理由</span><div className="v">{gate.reason}</div></div>
      <div className="kv"><span className="k">准入</span><div className="v">{gate.admission ?? "—"}</div></div>
      <div className="kv"><span className="k">准出</span><div className="v">{gate.exit_criteria ?? "—"}</div></div>
      <div className="kv"><span className="k">失败处理</span><div className="v">{gate.failure_handling ?? "—"}</div></div>
      <div className="kv"><span className="k">人工确认</span><div className="v">{gate.human_confirm_point ?? "—"}</div></div>
    </div>
  );
}
