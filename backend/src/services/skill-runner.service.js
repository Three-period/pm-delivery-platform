// Skill Runner：动态扫描 skills/ 目录注册所有 *.skill.js
// 主出彩点支撑：新增需求模式 = 丢一个 .skill.js 进目录即自动生效，不改主干
import { readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SKILLS_DIR = path.resolve(__dirname, "../skills");

let _skills = null; // 缓存：skill_id -> skill 对象

// 扫描目录，动态 import 所有 *.skill.js
async function loadSkills(force = false) {
  if (_skills && !force) return _skills;
  const map = new Map();
  let files = [];
  try {
    files = (await readdir(SKILLS_DIR)).filter((f) => f.endsWith(".skill.js"));
  } catch {
    files = [];
  }
  for (const f of files) {
    const url = pathToFileURL(path.join(SKILLS_DIR, f)).href;
    const mod = await import(url);
    const skill = mod.default ?? mod.skill;
    if (skill?.skill_id && typeof skill.run === "function") {
      map.set(skill.skill_id, skill);
    }
  }
  _skills = map;
  return map;
}

// 注册表（去掉 run 函数，仅元信息），供 GET /api/skills
export async function getRegistry() {
  const skills = await loadSkills();
  return [...skills.values()].map(({ run, ...meta }) => meta);
}

// 按 task 命中并执行 Skill；优先 suggested_skill，其次 trigger_task_type
export async function runSkill(task, ctx = {}) {
  const skills = await loadSkills();
  let skill = task?.suggested_skill ? skills.get(task.suggested_skill) : null;
  if (!skill && task?.task_type) {
    skill = [...skills.values()].find((s) => s.trigger_task_type === task.task_type);
  }
  if (!skill) {
    return {
      task_id: task?.task_id ?? null,
      skill_id: null,
      status: "no_match",
      output: null,
      reason: `未匹配到 Skill: task_type=${task?.task_type}`,
    };
  }
  const output = skill.run(task, ctx);
  return {
    task_id: task?.task_id ?? null,
    skill_id: skill.skill_id,
    // describe_only：未真实写仓库，统一 warning
    status: "warning",
    output,
  };
}

export { loadSkills, SKILLS_DIR };
