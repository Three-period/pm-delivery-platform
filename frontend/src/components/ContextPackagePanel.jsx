// 右栏：C0/C1/C2/C3 上下文包（来自技术方案产物）
export function ContextPackagePanel({ card }) {
  const pkgs = card?.technical_design?.context_packages;
  if (!pkgs || Object.keys(pkgs).length === 0) return null;
  return (
    <div className="panel">
      <h3>上下文包</h3>
      {Object.entries(pkgs).map(([k, v]) => (
        <div key={k} className="kv">
          <span className="k">{k}</span>
          <div className="v">{v}</div>
        </div>
      ))}
    </div>
  );
}
