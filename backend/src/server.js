import "dotenv/config";
// PM 需求交付台 MVP — 后端入口
// T1：接入 runs / cards / evidence 路由与本地 JSON 存储
// 推进/回退/Gate（advance/return/gates）留待 T2 Orchestrator
import express from "express";
import cors from "cors";

import runsRouter from "./routes/runs.routes.js";
import cardsRouter from "./routes/cards.routes.js";
import evidenceRouter from "./routes/evidence.routes.js";
import gatesRouter from "./routes/gates.routes.js";
import skillsRouter from "./routes/skills.routes.js";
import { ServiceError } from "./services/card.service.js";

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());
app.use(express.json());

// 健康检查
app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    service: "pm-delivery-platform-backend",
    stage: "T8",
    time: new Date().toISOString(),
  });
});

app.use("/api/runs", runsRouter);
app.use("/api/cards", cardsRouter);
app.use("/api/evidence", evidenceRouter);
app.use("/api/gates", gatesRouter);
app.use("/api/skills", skillsRouter);

// 业务错误 -> HTTP 状态映射
const ERROR_STATUS = {
  VALIDATION: 400,
  NOT_FOUND: 404,
  EXISTS: 409,
};

// 统一错误处理
// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  if (err instanceof ServiceError) {
    return res.status(ERROR_STATUS[err.code] ?? 500).json({ error: err.message, code: err.code });
  }
  console.error("[backend] unhandled error:", err);
  res.status(500).json({ error: "internal server error" });
});

app.listen(PORT, () => {
  console.log(`[backend] listening on http://localhost:${PORT}`);
});
