import { useState } from "react";

// 首次启动新手指引：分步介绍工作台；localStorage 记录已看过，可从顶栏"使用引导"重新打开
const STEPS = [
  {
    title: "欢迎使用 PM 需求交付台",
    body: "把一句模糊的 PM 需求，自动推进成可提测的真实代码变更：需求澄清 → PRD → 技术方案 → Spec → 真改代码 → 真测 → 真提 PR。下面 3 步带你看懂界面。",
  },
  {
    title: "左栏 · 交付主链路",
    body: "需求要依次过 8 道关卡。走到哪、绿到哪（✓）；停在某一关（⏸/!）说明需要你确认或补充，不会闷头跑完。",
  },
  {
    title: "中栏 · 需求与交付卡",
    body: "在顶部输入需求；下方「需求交付卡」记录每一关产出了什么；当需求模糊被门控拦下时，这里会弹出采访表单，逐条回答补全真实需求。",
  },
  {
    title: "右栏 · 质检台",
    body: "Gate 判定（这一关过没过）、上下文包（用了哪些资料）、动态测试结论、真实代码变更与 PR 入口、全程证据链 —— 都在右栏。",
  },
];

export function GuideOverlay({ onClose }) {
  const [i, setI] = useState(0);
  const last = i === STEPS.length - 1;
  return (
    <div className="guide-mask" role="dialog" aria-modal="true">
      <div className="guide-card">
        <div className="guide-step">
          {i + 1} / {STEPS.length}
        </div>
        <h2>{STEPS[i].title}</h2>
        <p>{STEPS[i].body}</p>
        <div className="guide-actions">
          <button className="btn ghost dark" onClick={onClose}>
            跳过
          </button>
          {i > 0 && (
            <button className="btn" onClick={() => setI(i - 1)}>
              上一步
            </button>
          )}
          {!last && (
            <button className="btn primary" onClick={() => setI(i + 1)}>
              下一步
            </button>
          )}
          {last && (
            <button className="btn primary" onClick={onClose}>
              开始使用
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
