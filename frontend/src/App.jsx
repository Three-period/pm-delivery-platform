import { useEffect, useState } from "react";
import "./styles.css";
import * as api from "./api/client.js";
import { STAGES, statusClass } from "./components/constants.js";
import { IntakePanel } from "./components/IntakePanel.jsx";
import { StageStepper } from "./components/StageStepper.jsx";
import { RequirementCardPanel } from "./components/RequirementCardPanel.jsx";
import { ConfirmBar } from "./components/ConfirmBar.jsx";
import { GatePanel } from "./components/GatePanel.jsx";
import { ContextPackagePanel } from "./components/ContextPackagePanel.jsx";
import { TestReadinessPanel } from "./components/TestReadinessPanel.jsx";
import { EvidenceTimeline } from "./components/EvidenceTimeline.jsx";

export default function App() {
  const [cardId, setCardId] = useState(null);
  const [card, setCard] = useState(null);
  const [gate, setGate] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function loadCard(id) {
    const c = await api.getCard(id);
    setCard(c);
    if (c?.current_stage) setGate(await api.evaluateGate(id, c.current_stage));
  }

  async function withBusy(fn) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    withBusy(async () => {
      const r = await api.ensureDemo();
      setCardId(r.card.card_id);
      await loadCard(r.card.card_id);
    });
  }, []);

  const handleSubmit = (text) =>
    withBusy(async () => {
      const r = await api.createRequirement(text);
      setCardId(r.card.card_id);
      await api.runAll(r.card.card_id, {});
      await loadCard(r.card.card_id);
    });

  const handleLoadDemo = () =>
    withBusy(async () => {
      const r = await api.ensureDemo();
      setCardId(r.card.card_id);
      await loadCard(r.card.card_id);
    });

  const handleRunAll = () =>
    withBusy(async () => {
      await api.runAll(cardId, { reset: true });
      await loadCard(cardId);
    });

  // 处理当前阶段 -> 停在 waiting_user 等确认
  const handleProcess = () =>
    withBusy(async () => {
      await api.processStage(cardId);
      await loadCard(cardId);
    });

  // 人工确认通过 -> 推进下一阶段
  const handleConfirm = () =>
    withBusy(async () => {
      await api.advance(cardId, { humanConfirmed: true });
      await loadCard(cardId);
    });

  // 退回上一阶段
  const handleReturn = () =>
    withBusy(async () => {
      const i = STAGES.indexOf(card.current_stage);
      const prev = i > 0 ? STAGES[i - 1] : "clarify";
      await api.returnTo(cardId, prev);
      await loadCard(cardId);
    });

  const waiting = card?.stage_status === "waiting_user";
  const done = card?.overall_status === "release_ready";

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="logo">◆</span>
          <div>
            <div className="title">PM 需求交付台</div>
            <div className="sub">需求交付卡 · Gate 门控 · Evidence 证据链 · 动态测试准出</div>
          </div>
        </div>
        <div className="toolbar">
          <button className="btn primary" disabled={busy || !cardId} onClick={handleRunAll}>
            ▶ 重置并自动跑完
          </button>
          <button
            className="btn"
            disabled={busy || !cardId || waiting || done}
            onClick={handleProcess}
          >
            处理下一步
          </button>
          {card && (
            <span className={`pill ${statusClass(card.overall_status)}`}>{card.overall_status}</span>
          )}
        </div>
      </header>

      {error && <div className="banner error">出错：{error}</div>}
      <ConfirmBar card={card} gate={gate} busy={busy} onConfirm={handleConfirm} onReturn={handleReturn} />

      <div className="workbench">
        <aside className="col col-left">{card && <StageStepper card={card} />}</aside>

        <main className="col col-center">
          <IntakePanel busy={busy} onSubmit={handleSubmit} onLoadDemo={handleLoadDemo} />
          {card ? <RequirementCardPanel card={card} /> : <div className="panel">加载中…</div>}
        </main>

        <aside className="col col-right">
          <GatePanel gate={gate} />
          {card && <ContextPackagePanel card={card} />}
          {card && <TestReadinessPanel card={card} />}
          {card && <EvidenceTimeline items={card.evidence} />}
        </aside>
      </div>
    </div>
  );
}
