// 真实 lint：在 Conduit 仓库跑 ESLint
// 优先只 lint 本次改动的 js/jsx 文件（对新改文件严格、更快），无指定则全量
import { runCommand } from "../adapters/shell.adapter.js";
import { REPO_PATH } from "../adapters/repo-adapter.js";

export async function runConduitLint(files = []) {
  // 过滤出可 lint 的文件（排除迁移/非 js）
  const targets = files.filter((f) => /\.(jsx?|mjs)$/.test(f) && !f.includes("migrations"));
  const target = targets.length ? targets.map((f) => `"${f}"`).join(" ") : "backend frontend";
  const command = `npx eslint ${target}`;
  const r = await runCommand(command, {
    cwd: REPO_PATH,
    // 缓存/临时指向 D:（与 test-runner 一致，避开 C: 空间问题）
    env: { TEMP: "D:\\npm-tmp", TMP: "D:\\npm-tmp", npm_config_cache: "D:\\npm-cache" },
    timeoutMs: 120000,
  });
  const passed = r.code === 0;
  const out = `${r.stdout}\n${r.stderr}`;
  const m = out.match(/[✖✗][^\n]*/) || out.match(/\d+\s+problems?[^\n]*/);
  return {
    command,
    passed,
    summary: m ? m[0].trim() : passed ? "lint 通过（0 error）" : "lint 失败",
    code: r.code,
  };
}
