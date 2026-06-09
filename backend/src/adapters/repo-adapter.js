import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runCommand } from "./shell.adapter.js";

// 目标仓库（Conduit sandbox-repo）适配层：真实读写文件 + git diff/restore
const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_PATH =
  process.env.CONDUIT_REPO_PATH || path.resolve(__dirname, "../../../sandbox-repo");

export async function repoAvailable() {
  try {
    await fs.access(path.join(REPO_PATH, ".git"));
    return true;
  } catch {
    return false;
  }
}

export async function readFile(rel) {
  return fs.readFile(path.join(REPO_PATH, rel), "utf8");
}

export async function writeFile(rel, content) {
  const p = path.join(REPO_PATH, rel);
  await fs.mkdir(path.dirname(p), { recursive: true });
  await fs.writeFile(p, content, "utf8");
}

export async function removeIfExists(rel) {
  try {
    await fs.rm(path.join(REPO_PATH, rel));
  } catch {
    /* ignore */
  }
}

// 还原指定文件到 git 版本（保证补丁幂等）
export async function gitRestore(files) {
  return runCommand(`git checkout -- ${files.join(" ")}`, { cwd: REPO_PATH });
}

// 取得指定文件的 git diff 文本
export async function gitDiff(files = []) {
  const r = await runCommand(`git diff -- ${files.join(" ")}`, { cwd: REPO_PATH });
  return r.stdout;
}
