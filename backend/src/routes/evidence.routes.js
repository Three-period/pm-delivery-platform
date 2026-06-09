import { Router } from "express";
import * as evidenceService from "../services/evidence.service.js";

const router = Router();

// GET /api/evidence/:cardId —— 读取证据链
router.get("/:cardId", async (req, res, next) => {
  try {
    const list = await evidenceService.listEvidence(req.params.cardId);
    res.json(list);
  } catch (err) {
    next(err);
  }
});

// POST /api/evidence/:cardId —— 追加一条 Evidence
// 真实流程中由各阶段内部调用；此处显式暴露，便于 T1 验证与调试
router.post("/:cardId", async (req, res, next) => {
  try {
    const { stage } = req.body ?? {};
    if (!stage) return res.status(400).json({ error: "stage 不能为空" });
    const evidence = await evidenceService.addEvidence(req.params.cardId, req.body);
    res.status(201).json(evidence);
  } catch (err) {
    next(err);
  }
});

export default router;
