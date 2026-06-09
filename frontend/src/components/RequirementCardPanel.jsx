import { STAGES, STAGE_LABEL, statusClass } from "./constants.js";
import { Value } from "./Value.jsx";

// 中栏：需求交付卡全字段
export function RequirementCardPanel({ card }) {
  if (!card) return <div className="panel">加载中…</div>;
  return (
    <div className="card-panel">
      <header className="card-head">
        <h1>{card.title}</h1>
        <div className="card-meta">
          <span className="mono">{card.card_id}</span>
          <span className="badge neutral">{STAGE_LABEL[card.current_stage]}</span>
          <span className={`badge ${statusClass(card.stage_status)}`}>{card.stage_status}</span>
          <span className={`badge ${statusClass(card.overall_status)}`}>{card.overall_status}</span>
        </div>
      </header>

      {STAGES.map((s) => {
        const product = card[s === "intake" ? "raw_requirement" : s];
        const empty = !product || Object.keys(product).length === 0;
        return (
          <section key={s} className={empty ? "stage-section empty" : "stage-section"}>
            <h3>{STAGE_LABEL[s]}</h3>
            {empty ? <p className="muted">尚无产物</p> : <Value v={product} />}
          </section>
        );
      })}
    </div>
  );
}
