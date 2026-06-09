// 真实测试：在 Conduit 仓库运行 vitest（node 环境，不依赖 PostgreSQL）
import { runCommand } from "../adapters/shell.adapter.js";
import { REPO_PATH } from "../adapters/repo-adapter.js";

export async function runConduitTests() {
  // 用 node 环境跑后端纯函数单测，避开 jsdom/DB 依赖
  const command = "npx vitest run backend/helper/helpers.test.js --environment node";
  const r = await runCommand(command, {
    cwd: REPO_PATH,
    // 缓存/临时指向 D:（本机 C: 已满）
    env: { TEMP: "D:\\npm-tmp", TMP: "D:\\npm-tmp", npm_config_cache: "D:\\npm-cache" },
    timeoutMs: 180000,
  });
  const passed = r.code === 0;
  const out = `${r.stdout}\n${r.stderr}`;
  const m = out.match(/Tests\s+\d+\s+passed[^\n]*/) || out.match(/Test Files[^\n]*/);
  return {
    command,
    passed,
    summary: m ? m[0].trim() : passed ? "tests passed" : "tests failed",
    code: r.code,
  };
}
