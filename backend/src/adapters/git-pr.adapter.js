// GitHub PR 适配层：在 sandbox-repo 建分支、提交真实改动、push 到用户 fork、调 GitHub API 开 PR
// Token 仅从环境变量读取，错误信息做脱敏，绝不写入日志/返回体
import { runCommand } from "./shell.adapter.js";
import { REPO_PATH } from "./repo-adapter.js";

const OWNER = process.env.GITHUB_OWNER;
const REPO = process.env.GITHUB_REPO;
const BASE = process.env.GITHUB_BASE_BRANCH || "main";
const TOKEN = process.env.GITHUB_TOKEN;

// 是否已配置可真实提 PR
export function prAvailable() {
  return Boolean(TOKEN && OWNER && REPO && !TOKEN.includes("YOUR_"));
}

// 从任意文本中抹掉 token，防止泄露到日志/Evidence
const sanitize = (s) => (TOKEN ? String(s || "").split(TOKEN).join("***") : String(s || ""));

async function git(cmd) {
  return runCommand(cmd, { cwd: REPO_PATH, timeoutMs: 120000 });
}

// 调 GitHub REST API 开 PR；若同 head 已存在 PR，则返回既有 PR
async function openPR({ title, body, head, base }) {
  const api = `https://api.github.com/repos/${OWNER}/${REPO}/pulls`;
  const headers = {
    Authorization: `Bearer ${TOKEN}`,
    Accept: "application/vnd.github+json",
    "Content-Type": "application/json",
  };
  const r = await fetch(api, {
    method: "POST",
    headers,
    body: JSON.stringify({ title, body, head, base }),
  });
  if (r.ok) return await r.json();

  // 422 多为「该分支已存在 PR」，查现有 PR 返回
  if (r.status === 422) {
    const q = await fetch(`${api}?head=${OWNER}:${head}&state=open`, { headers });
    if (q.ok) {
      const list = await q.json();
      if (Array.isArray(list) && list.length) return list[0];
    }
  }
  const t = await r.text();
  throw new Error(`开 PR 失败 ${r.status}: ${sanitize(t).slice(0, 200)}`);
}

// 建分支 + 提交工作区改动 + push 到 fork + 开 PR，返回 { branch, pr_url, pr_number }
export async function commitAndOpenPR({ branch, title, body, files = [], authorName, authorEmail }) {
  if (!prAvailable()) throw new Error("GitHub 未配置（GITHUB_TOKEN/OWNER/REPO 缺失）");
  const name = authorName || "PM Delivery Platform";
  const email = authorEmail || "pm-delivery@example.com";

  // 1. 基于当前工作区（含 skill_execution 真改）切到新分支
  let r = await git(`git checkout -B ${branch}`);
  if (r.code !== 0) throw new Error(`建分支失败: ${sanitize(r.stderr).slice(0, 200)}`);

  // 2. 只暂存本次变更涉及的文件，避免把工作区历史残留混入 PR
  await git(`git reset`);
  if (files.length) {
    for (const f of files) await git(`git add "${f}"`);
  } else {
    await git(`git add -A`);
  }

  // 3. 提交（用 -c 临时署名，不改全局配置）
  const msg = String(title).replace(/"/g, "'");
  r = await git(`git -c user.name="${name}" -c user.email="${email}" commit -m "${msg}"`);
  if (r.code !== 0 && !/nothing to commit/i.test(r.stdout + r.stderr)) {
    throw new Error(`commit 失败: ${sanitize(r.stderr || r.stdout).slice(0, 200)}`);
  }

  // 4. push 到 fork（token 仅嵌入本次 push url，不写入 remote 配置）
  const pushUrl = `https://${TOKEN}@github.com/${OWNER}/${REPO}.git`;
  r = await git(`git push --force ${pushUrl} ${branch}:${branch}`);
  if (r.code !== 0) throw new Error(`push 失败: ${sanitize(r.stderr).slice(0, 200)}`);

  // 5. 开 PR
  const pr = await openPR({ title, body, head: branch, base: BASE });

  // 6. 切回 base，便于下次
  await git(`git checkout ${BASE}`);

  return { branch, pr_url: pr.html_url, pr_number: pr.number };
}
