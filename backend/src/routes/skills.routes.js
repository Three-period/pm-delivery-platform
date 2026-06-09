import { Router } from "express";
import * as skillRunner from "../services/skill-runner.service.js";

const router = Router();

// GET /api/skills —— 读取动态扫描得到的 Skill 注册表
router.get("/", async (_req, res, next) => {
  try {
    res.json(await skillRunner.getRegistry());
  } catch (err) {
    next(err);
  }
});

// POST /api/skills/run —— 按单个 task 执行 Skill（调试/演示用）
// body: { task, context? }
router.post("/run", async (req, res, next) => {
  try {
    const { task, context } = req.body ?? {};
    if (!task) return res.status(400).json({ error: "task 不能为空" });
    res.json(await skillRunner.runSkill(task, context ?? {}));
  } catch (err) {
    next(err);
  }
});

export default router;
