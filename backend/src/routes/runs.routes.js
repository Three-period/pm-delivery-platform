import { Router } from "express";
import * as runService from "../services/run.service.js";
import * as cardService from "../services/card.service.js";
import { genId } from "../utils/id.js";

const router = Router();

// POST /api/runs —— 创建一次需求交付：同时建 run 与初始需求交付卡
// body: { title, source_text?, runId?, cardId? }
// 幂等：若 cardId 已存在则返回既有 run + card（created:false）
router.post("/", async (req, res, next) => {
  try {
    const { title, source_text, mock_key } = req.body ?? {};
    if (!title) return res.status(400).json({ error: "title 不能为空" });

    const cardId = req.body?.cardId || genId("card");
    const runId = req.body?.runId || genId("run");

    if (await cardService.cardExists(cardId)) {
      const card = await cardService.getCard(cardId);
      const run = await runService.getRun(card.run_id);
      return res.status(200).json({ created: false, run, card });
    }

    const run = await runService.createRun({ run_id: runId, card_id: cardId, title });
    const card = await cardService.createCard({
      card_id: cardId,
      run_id: runId,
      title,
      source_text,
      mock_key,
    });
    res.status(201).json({ created: true, run, card });
  } catch (err) {
    next(err);
  }
});

// GET /api/runs/:runId
router.get("/:runId", async (req, res, next) => {
  try {
    const run = await runService.getRun(req.params.runId);
    if (!run) return res.status(404).json({ error: `run 不存在: ${req.params.runId}` });
    res.json(run);
  } catch (err) {
    next(err);
  }
});

export default router;
