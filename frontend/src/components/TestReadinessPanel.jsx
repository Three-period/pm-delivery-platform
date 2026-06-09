import { statusClass } from "./constants.js";
import { InfoTip } from "./InfoTip.jsx";

// 右栏：动态测试场景与准出结论
export function TestReadinessPanel({ card }) {
  const t = card?.dynamic_test;
  if (!t || Object.keys(t).length === 0) return null;
  return (
    <div className="panel">
      <h3>
        动态测试准出
        <InfoTip text="按需求动态生成的测试场景，以及真实 lint + 单测的执行结论（真测通过才放行提测）。" />
        {t.test_gate_result && (
          <span className={`badge ${statusClass(t.test_gate_result)}`}>{t.test_gate_result}</span>
        )}
      </h3>
      {(t.test_scenarios ?? []).map((sc, i) => (
        <div key={i} className="scenario">
          <span className="badge neutral">{sc.type}</span>
          <span className="sc-case">{sc.case}</span>
        </div>
      ))}
      {t.release_readiness && (
        <p className="muted readiness">准出：{t.release_readiness}</p>
      )}
    </div>
  );
}
