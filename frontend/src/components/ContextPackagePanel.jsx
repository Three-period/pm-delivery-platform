// 右栏：C0/C1/C2/C3 上下文包（来自技术方案产物）
import { InfoTip } from "./InfoTip.jsx";

export function ContextPackagePanel({ card }) {
  const pkgs = card?.technical_design?.context_packages;
  if (!pkgs || Object.keys(pkgs).length === 0) return null;
  return (
    <div className="panel">
      <h3>
        上下文包
        <InfoTip text="本阶段按需调用的上下文（C0 需求 / C1 架构 / C2 模块 / C3 证据），让模型只读够用的资料，不全量读仓库。" />
      </h3>
      {Object.entries(pkgs).map(([k, v]) => (
        <div key={k} className="kv">
          <span className="k">{k}</span>
          <div className="v">{v}</div>
        </div>
      ))}
    </div>
  );
}
