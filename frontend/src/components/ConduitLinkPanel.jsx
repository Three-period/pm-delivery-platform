// 右栏：PM 交付台 ↔ Conduit（目标仓库）联动
// skill_execution 真实写入 sandbox-repo 后，展示改动文件、真实 git diff 与到 3000 的验证入口，
// 让「交付台把需求翻译成代码 -> 真实改造 Conduit -> 在 3000 看到效果」这条关系显性可见。
import { InfoTip } from "./InfoTip.jsx";

const START_CMD = `cd sandbox-repo
# 后端 (3001)
cd backend && npm install && npm run dev
# 前端 (3000)
cd frontend && npm install && npm run dev`;

export function ConduitLinkPanel({ card }) {
  const se = card?.skill_execution;
  if (!se || se.real_change !== true) return null;
  const prUrl = card?.release?.pr_url;
  const prErr = card?.release?.pr_error;

  return (
    <div className="panel conduit">
      <h3>
        真实变更 · Conduit 联动
        <InfoTip text="本次需求真实写入 Conduit 的代码改动、git diff，以及自动生成的 PR 入口和启动验证命令。" />
        <span className="badge ok">已写入 sandbox-repo</span>
      </h3>

      {prUrl && (
        <div className="pr-box">
          <a className="btn-pr" href={prUrl} target="_blank" rel="noreferrer">
            🔗 查看已提交的 Pull Request #{card.release.pr_number}
          </a>
          <div className="mono pr-branch">分支：{card.release.pr_branch}</div>
        </div>
      )}
      {prErr && <p className="readiness">提 PR 失败：{prErr}</p>}
      <p className="muted">
        本次变更已由 Skill 真实写入目标仓库 <code>sandbox-repo</code>（Conduit）。启动 Conduit 后访问{" "}
        <a href="http://localhost:3000" target="_blank" rel="noreferrer">
          localhost:3000
        </a>
        ，在文章编辑器填写封面图 URL，即可在列表页与详情页看到效果。
      </p>

      {(se.applied_files ?? []).length > 0 && (
        <div className="conduit-files">
          <span className="k">改动文件（{se.applied_files.length}）</span>
          <ul className="val-list">
            {se.applied_files.map((f, i) => (
              <li key={i} className="mono">
                {f}
              </li>
            ))}
          </ul>
        </div>
      )}

      {se.real_diff && (
        <details className="diff-box">
          <summary>查看真实 git diff</summary>
          <pre className="diff">{se.real_diff}</pre>
        </details>
      )}

      <div className="conduit-cmd">
        <span className="k">启动 Conduit 验证</span>
        <pre className="diff">{START_CMD}</pre>
      </div>
    </div>
  );
}
