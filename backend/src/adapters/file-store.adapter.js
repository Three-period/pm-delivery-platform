import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

// 本地 JSON 存储适配层：按 <collection>/<id>.json 落盘
// data 目录默认定位到 pm-delivery-platform/data，可用 DATA_DIR 覆盖
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.DATA_DIR || path.resolve(__dirname, "../../../data");

function resolveFile(collection, id) {
  return path.join(DATA_DIR, collection, `${id}.json`);
}

async function ensureDir(dir) {
  await fs.mkdir(dir, { recursive: true });
}

// 读取：不存在返回 null，不抛异常
export async function readJson(collection, id) {
  const file = resolveFile(collection, id);
  try {
    const raw = await fs.readFile(file, "utf8");
    return JSON.parse(raw);
  } catch (err) {
    if (err.code === "ENOENT") return null;
    throw err;
  }
}

// 原子写：先写临时文件再 rename，避免并发/中断产生半截文件
export async function writeJson(collection, id, obj) {
  const file = resolveFile(collection, id);
  await ensureDir(path.dirname(file));
  const tmp = `${file}.tmp-${process.pid}-${Date.now()}`;
  await fs.writeFile(tmp, JSON.stringify(obj, null, 2), "utf8");
  await fs.rename(tmp, file);
  return obj;
}

export async function exists(collection, id) {
  try {
    await fs.access(resolveFile(collection, id));
    return true;
  } catch {
    return false;
  }
}

// 列出某 collection 下所有 id（去掉 .json 后缀）
export async function list(collection) {
  const dir = path.join(DATA_DIR, collection);
  try {
    const files = await fs.readdir(dir);
    return files
      .filter((f) => f.endsWith(".json"))
      .map((f) => f.slice(0, -5));
  } catch (err) {
    if (err.code === "ENOENT") return [];
    throw err;
  }
}

export { DATA_DIR };
