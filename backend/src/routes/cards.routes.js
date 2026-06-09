import { Router } from "express";
import * as cardService from "../services/card.service.js";
import * as orchestrator from "../services/orchestrator.service.js";

const router = Router();

// GET /api/cards/:cardId —— 获取需求交付卡全量
router.get("/:cardId", async (req, res, next) => {
  try {
    const card = await cardService.getCard(req.params.cardId);
    if (!card) return res.status(404).json({ error: `card 不存在: ${req.params.cardId}` });
    res.json(card);
  } catch (err) {
    next(err);
  }
});

// POST /api/cards/:cardId/advance —— 推进到下一阶段
// body: { gateResult?, humanConfirmed? }
router.post("/:cardId/advance", async (req, res, next) => {
  try {
    const { gateResult, humanConfirmed } = req.body ?? {};
    const result = await orchestrator.advance(req.params.cardId, { gateResult, humanConfirmed });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// POST /api/cards/:cardId/run-stage —— 运行当前阶段 Mock Agent 并推进一步
router.post("/:cardId/run-stage", async (req, res, next) => {
  try {
    const { mockKey } = req.body ?? {};
    const result = await orchestrator.runStage(req.params.cardId, { mockKey });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// POST /api/cards/:cardId/process-stage —— 处理当前阶段并停下等人工确认
router.post("/:cardId/process-stage", async (req, res, next) => {
  try {
    const { mockKey } = req.body ?? {};
    const result = await orchestrator.processStage(req.params.cardId, { mockKey });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// POST /api/cards/:cardId/run —— 自动跑完整 Mock 链路到 release_ready
// body: { reset?, mockKey? }
router.post("/:cardId/run", async (req, res, next) => {
  try {
    const { reset, mockKey } = req.body ?? {};
    const result = await orchestrator.runAll(req.params.cardId, { reset, mockKey });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// POST /api/cards/:cardId/clarify-answers —— PM 提交澄清采访答案并推进
// body: { answers: string[] }
router.post("/:cardId/clarify-answers", async (req, res, next) => {
  try {
    const { answers } = req.body ?? {};
    const result = await orchestrator.submitClarifyAnswers(req.params.cardId, answers);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// POST /api/cards/:cardId/return —— 退回到指定阶段
// body: { targetStage }
router.post("/:cardId/return", async (req, res, next) => {
  try {
    const { targetStage } = req.body ?? {};
    const result = await orchestrator.returnTo(req.params.cardId, targetStage);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
