import { useState, useEffect } from "react";

// 需求侧门控拦下时的「采访表单」：
// clarify 阶段被 warning 拦住时，列出 AI 生成的待澄清问题，PM 逐条作答，
// 提交后写回答案 -> 重新评估澄清门控 -> 放行进入 PRD。形成「拦截→追问→作答→再评估」闭环。
export function ClarifyInterview({ card, busy, onSubmit }) {
  const cl = card?.clarification;
  const questions = cl?.clarification_questions ?? [];
  const blocked =
    card?.current_stage === "clarify" &&
    card?.stage_status === "waiting_user" &&
    !cl?.clarified_by_user &&
    questions.length > 0;

  const round = cl?.interview_round ?? 1;
  const [answers, setAnswers] = useState([]);
  // 切换卡片或进入新一轮采访（round 递增）时，清空答案重新作答
  useEffect(() => {
    setAnswers(questions.map(() => ""));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card?.card_id, round]);

  if (!blocked) return null;

  const antiPatterns = cl?.anti_patterns ?? [];
  const ready = answers.length === questions.length && answers.every((a) => a.trim());

  return (
    <div className="panel interview">
      <h3>
        ② 需求被门控拦下 · 第 {round} 轮采访
        <span className="badge warn">需采访</span>
      </h3>
      {round > 1 && (
        <p className="muted">上一轮回答后仍识别到隐性约束，AI 继续追问（最多 3 轮）：</p>
      )}
      {antiPatterns.length > 0 && (
        <div className="interview-anti">
          <strong>识别到的反模式 / 隐性约束</strong>
          <ul className="val-list">
            {antiPatterns.map((a, i) => (
              <li key={i}>{a}</li>
            ))}
          </ul>
        </div>
      )}
      <p className="muted">逐条回答以下问题，挖掘真实需求后才放行进入 PRD：</p>
      {questions.map((q, i) => (
        <div key={i} className="interview-q">
          <label>
            {i + 1}. {q}
          </label>
          <textarea
            className="intake-input"
            rows={2}
            disabled={busy}
            value={answers[i] ?? ""}
            placeholder="请填写你的答复…"
            onChange={(e) => {
              const next = [...answers];
              next[i] = e.target.value;
              setAnswers(next);
            }}
          />
        </div>
      ))}
      <div className="intake-actions">
        <button
          className="btn primary"
          disabled={busy || !ready}
          onClick={() => onSubmit(answers)}
        >
          提交澄清并继续 →
        </button>
      </div>
    </div>
  );
}
