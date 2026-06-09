// 后端 API 客户端（开发期经 Vite 代理 /api -> :4000）
const json = (r) => r.json();

async function post(url, body = {}) {
  const r = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return json(r);
}

export const DEMO_CARD_ID = "card_cover_image_001";

// 幂等地确保 coverImage 演示卡存在（精修样例 mock_key=coverImage）
export const ensureDemo = () =>
  post("/api/runs", {
    runId: "run_cover_image_001",
    cardId: DEMO_CARD_ID,
    title: "Article supports coverImage",
    mock_key: "coverImage",
    source_text:
      "我希望文章支持封面图，发文章的时候可以填一个图片链接，文章列表和详情页都能展示。",
  });

// 用任意需求文本新建一张需求交付卡（走通用模板流程）
export const createRequirement = (text) =>
  post("/api/runs", {
    title: text.trim().slice(0, 30) || "未命名需求",
    source_text: text,
  });

export const getCard = (id) => fetch(`/api/cards/${id}`).then(json);
export const runAll = (id, body = {}) => post(`/api/cards/${id}/run`, body);
export const runStage = (id) => post(`/api/cards/${id}/run-stage`, {});
export const processStage = (id) => post(`/api/cards/${id}/process-stage`, {});
export const advance = (id, body = {}) => post(`/api/cards/${id}/advance`, body);
export const returnTo = (id, targetStage) => post(`/api/cards/${id}/return`, { targetStage });
export const submitClarifyAnswers = (id, answers) =>
  post(`/api/cards/${id}/clarify-answers`, { answers });
export const evaluateGate = (id, stage) => post(`/api/gates/evaluate`, { cardId: id, stage });
export const getSkills = () => fetch(`/api/skills`).then(json);
