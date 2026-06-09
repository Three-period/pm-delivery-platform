// 标题旁的信息提示图标：鼠标悬停（title）显示说明文字
export function InfoTip({ text }) {
  return (
    <span
      className="info-tip"
      title={text}
      aria-label={text}
      style={{ marginLeft: 6, fontSize: "0.8em", opacity: 0.6, cursor: "help" }}
    >
      ⓘ
    </span>
  );
}
