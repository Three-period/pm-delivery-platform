import { Router } from "express";
import * as cardService from "../services/card.service.js";
import * as gateService from "../services/gate.service.js";

const router = Router();

// POST /api/gates/evaluate —— 只读评估某阶段 Gate
// body: { cardId, stage? }  stage 缺省时评估卡片当前阶段
router.post("/evaluate", async (req, res, next) => {
  try {
    const { cardId, stage } = req.body ?? {};
    if (!cardId) return res.status(400).json({ error: "cardId 不能为空" });
    const card = await cardService.getCard(cardId);
    if (!card) return res.status(404).json({ error: `card 不存在: ${cardId}` });
    res.json(gateService.evaluate(card, stage));
  } catch (err) {
    next(err);
  }
});

export default router;
