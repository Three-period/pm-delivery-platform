import * as store from "../adapters/file-store.adapter.js";
import { createEmptyCard } from "../models/card.model.js";

const COLLECTION = "cards";

// 业务错误：带 code 便于路由层映射 HTTP 状态
class ServiceError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export async function getCard(cardId) {
  return store.readJson(COLLECTION, cardId);
}

export async function cardExists(cardId) {
  return store.exists(COLLECTION, cardId);
}

// 保存并刷新 updated_at
export async function saveCard(card) {
  card.updated_at = new Date().toISOString();
  return store.writeJson(COLLECTION, card.card_id, card);
}

// 创建新卡；若 card_id 已存在则抛 EXISTS
export async function createCard({ card_id, run_id, title, source_text, mock_key }) {
  if (!title) throw new ServiceError("VALIDATION", "title 不能为空");
  if (await cardExists(card_id)) {
    throw new ServiceError("EXISTS", `card_id 已存在: ${card_id}`);
  }
  const card = createEmptyCard({ card_id, run_id, title, source_text, mock_key });
  await store.writeJson(COLLECTION, card_id, card);
  return card;
}

// 重置卡片到 intake（清空各阶段产物，保留原始需求文本），便于 Demo 重复跑
export async function resetCard(cardId, { keepEvidence = false } = {}) {
  const card = await getCard(cardId);
  if (!card) throw new ServiceError("NOT_FOUND", `card 不存在: ${cardId}`);
  const source_text = card.raw_requirement?.source_text;
  card.current_stage = "intake";
  card.stage_status = "in_progress";
  card.overall_status = "active";
  card.raw_requirement = source_text ? { source_text } : {};
  card.clarification = {};
  card.prd = {};
  card.technical_design = {};
  card.spec = {};
  card.skill_execution = {};
  card.dynamic_test = {};
  card.release = {};
  if (!keepEvidence) card.evidence = [];
  await saveCard(card);
  return card;
}

// 向卡片追加一条 Evidence（读-改-写）
export async function appendEvidence(cardId, evidence) {
  const card = await getCard(cardId);
  if (!card) throw new ServiceError("NOT_FOUND", `card 不存在: ${cardId}`);
  card.evidence.push(evidence);
  await saveCard(card);
  return card;
}

export { ServiceError };
