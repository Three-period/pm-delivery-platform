// 递归渲染任意 JSON 结构（字符串/数组/对象），用于展示各阶段产物
export function Value({ v }) {
  if (v === null || v === undefined || v === "") {
    return <span className="muted">—</span>;
  }
  if (Array.isArray(v)) {
    if (v.length === 0) return <span className="muted">[]</span>;
    return (
      <ul className="val-list">
        {v.map((it, i) => (
          <li key={i}>
            <Value v={it} />
          </li>
        ))}
      </ul>
    );
  }
  if (typeof v === "object") {
    return (
      <div className="val-obj">
        {Object.entries(v).map(([k, val]) => (
          <div key={k} className="kv">
            <span className="k">{k}</span>
            <div className="v">
              <Value v={val} />
            </div>
          </div>
        ))}
      </div>
    );
  }
  if (typeof v === "boolean") return <span>{v ? "是" : "否"}</span>;
  // 长文本/多行（如 git diff、代码片段）用 pre 渲染，避免平铺成一长串
  if (typeof v === "string" && (v.includes("\n") || v.length > 160)) {
    return <pre className="diff">{v}</pre>;
  }
  return <span>{String(v)}</span>;
}
