import { useState } from "react";
import { InfoTip } from "./InfoTip.jsx";

// 中栏顶部：PM 需求输入入口
export function IntakePanel({ busy, onSubmit, onLoadDemo }) {
  const [text, setText] = useState("");
  return (
    <div className="panel intake">
      <h3>
        ① 输入 PM 需求
        <InfoTip text="在这里输入需求。系统会自动澄清并逐关推进；需求模糊会被拦下，要求你补充后再继续。" />
      </h3>
      <textarea
        className="intake-input"
        rows={3}
        placeholder="例如：我希望文章支持封面图，发文章时可以填图片链接，列表和详情页都能展示。"
        value={text}
        onChange={(e) => setText(e.target.value)}
        disabled={busy}
      />
      <div className="intake-actions">
        <button
          className="btn primary"
          disabled={busy || !text.trim()}
          onClick={() => onSubmit(text)}
        >
          创建需求并自动跑完
        </button>
        <button className="btn ghost dark" disabled={busy} onClick={onLoadDemo}>
          加载 coverImage 示例
        </button>
      </div>
      <p className="muted intake-hint">
        提交后系统会把需求从「澄清」一路推进到「提测」。coverImage 为精修样例；其它需求走通用模板流程。
      </p>
    </div>
  );
}
