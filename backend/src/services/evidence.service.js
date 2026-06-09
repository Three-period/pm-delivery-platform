import * as cardService from "./card.service.js";
import { ServiceError } from "./card.service.js";
import { createEvidence } from "../models/evidence.model.js";

// 追加一条 Evidence 到指定卡片，返回新建的 evidence
export async function addEvidence(cardId, input) {
  const evidence = createEvidence(input);
  await cardService.appendEvidence(cardId, evidence);
  return evidence;
}

// 读取某卡片的证据链
export async function listEvidence(cardId) {
  const card = await cardService.getCard(cardId);
  if (!card) throw new ServiceError("NOT_FOUND", `card 不存在: ${cardId}`);
  return card.evidence ?? [];
}
