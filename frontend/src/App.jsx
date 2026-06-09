import { useEffect, useState } from "react";
import "./styles.css";
import * as api from "./api/client.js";
import { STAGES, statusClass } from "./components/constants.js";
import { IntakePanel } from "./components/IntakePanel.jsx";
import { StageStepper } from "./components/StageStepper.jsx";
import { RequirementCardPanel } from "./components/RequirementCardPanel.jsx";
import { ClarifyInterview } from "./components/ClarifyInterview.jsx";
import { ConfirmBar } from "./components/ConfirmBar.jsx";
import { GatePanel } from "./components/GatePanel.jsx";
import { ContextPackagePanel } from "./components/ContextPackagePanel.jsx";
import { TestReadinessPanel } from "./components/TestReadinessPanel.jsx";
import { ConduitLinkPanel } from "./components/ConduitLinkPanel.jsx";
import { EvidenceTimeline } from "./components/EvidenceTimeline.jsx";
import { GuideOverlay } from "./components/GuideOverlay.jsx";

export default function App() {
  const [cardId, setCardId] = useState(null);
  const [card, setCard] = useState(null);
  const [gate, setGate] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  // 首次启动新手指引（localStorage 记录已看过；带守卫避免 SSR 冒烟报错）
  const [showGuide, setShowGuide] = useState(
    () => typeof localStorage !== "undefined" && !localStorage.getItem("pm_guide_seen")
  );
  const closeGuide = () => {
    try {
      localStorage.setItem("pm_guide_seen", "1");
    } catch (e) {
      /* ignore */
    }
    setShowGuide(false);
  };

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

  // 人工确认通过 -> 放行当前门控，并自动续跑到下一个门控点（warning/blocked）或终点
  const handleConfirm = () =>
    withBusy(async () => {
      await api.advance(cardId, { humanConfirmed: true });
      await api.runAll(cardId, {});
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

  // 提交澄清采访答案：模型重判。已放行(advanced)则续跑到下一门控点；
  // 仍未澄清则停在 clarify 显示新一轮追问（不可 runAll，否则会重跑 clarify 覆盖新问题）
  const handleSubmitAnswers = (answers) =>
    withBusy(async () => {
      const res = await api.submitClarifyAnswers(cardId, answers);
      if (res?.advanced) await api.runAll(cardId, {});
      await loadCard(cardId);
    });

  const waiting = card?.stage_status === "waiting_user";
  const done = card?.overall_status === "release_ready";
  // 正在采访（clarify 被拦且未作答）时，让位给采访表单，隐藏通用确认条
  const inInterview =
    card?.current_stage === "clarify" &&
    waiting &&
    !card?.clarification?.clarified_by_user &&
    (card?.clarification?.clarification_questions?.length ?? 0) > 0;

  return (
    <div className="app">
      {showGuide && <GuideOverlay onClose={closeGuide} />}
      <header className="topbar">
        <div className="brand">
          <span className="logo">◆</span>
          <div>
            <div className="title">PM 需求交付台</div>
            <div className="sub">需求交付卡 · Gate 门控 · Evidence 证据链 · 动态测试准出</div>
          </div>
        </div>
        <div className="toolbar">
          <button className="btn" onClick={() => setShowGuide(true)}>
            ? 使用引导
          </button>
          <button className="btn primary" disabled={busy || !cardId} onClick={handleRunAll}>
            ▶ 重置并运行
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
      {!inInterview && (
        <ConfirmBar card={card} gate={gate} busy={busy} onConfirm={handleConfirm} onReturn={handleReturn} />
      )}

      <div className="workbench">
        <aside className="col col-left">{card && <StageStepper card={card} />}</aside>

        <main className="col col-center">
          <IntakePanel busy={busy} onSubmit={handleSubmit} onLoadDemo={handleLoadDemo} />
          {card && <ClarifyInterview card={card} busy={busy} onSubmit={handleSubmitAnswers} />}
          {card ? <RequirementCardPanel card={card} /> : <div className="panel">加载中…</div>}
        </main>

        <aside className="col col-right">
          <GatePanel gate={gate} />
          {card && <ContextPackagePanel card={card} />}
          {card && <TestReadinessPanel card={card} />}
          {card && <ConduitLinkPanel card={card} />}
          {card && <EvidenceTimeline items={card.evidence} />}
        </aside>
      </div>
    </div>
  );
}
