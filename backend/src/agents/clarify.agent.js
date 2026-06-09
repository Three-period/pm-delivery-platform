// Clarify Agent（真实模型版）：调用豆包对原始需求做结构化澄清 + 反模式识别
import { chat } from "../adapters/model.adapter.js";

// 从模型输出中抽取 JSON（容忍 ```json 代码块或多余文字）
function extractJson(s) {
  const a = s.indexOf("{");
  const b = s.lastIndexOf("}");
  if (a < 0 || b < 0) throw new Error("模型未返回 JSON");
  return JSON.parse(s.slice(a, b + 1));
}

export async function clarifyWithModel(rawText) {
  const system =
    "你是资深需求澄清助手，擅长识别 PM 模糊需求中的隐性约束与反模式。只输出 JSON，不要任何多余文字。";
  const user = `针对以下 PM 需求，输出严格 JSON：
{"core_goal":"","target_user":"","usage_scenario":"","in_scope":[],"out_of_scope":[],"constraints":[],"acceptance_direction":"","clarification_questions":["最多3条关键问题"],"anti_patterns":["识别到的反模式或隐性约束"]}
需求：${rawText}`;

  const { content, usage } = await chat([
    { role: "system", content: system },
    { role: "user", content: user },
  ]);
  const json = extractJson(content);

  // 识别到反模式则门控判 warning（需人工澄清），否则 pass —— 与 gate.service 的 clarify 规则口径一致
  const anti = Array.isArray(json.anti_patterns) ? json.anti_patterns : [];
  return {
    ...json,
    completeness_level: json.completeness_level || "基本充分",
    clarify_gate_result: anti.length > 0 ? "warning" : "pass",
    model: "doubao (ark)",
    ai_usage: usage, // tokens/延迟用于可观测性
    _source: "ark-model",
  };
}

// 带答案重新澄清：把 PM 对上一轮追问的回答喂回模型，重新判断反模式是否真消除
// resolved=true 表示已澄清充分（可放行）；否则返回新一轮 clarification_questions 继续采访
export async function reclarifyWithAnswers(rawText, questions, answers) {
  const qa = (questions ?? [])
    .map((q, i) => `${i + 1}. 问：${q}\n   答：${(answers ?? [])[i] ?? "（未答）"}`)
    .join("\n");
  const system =
    "你是资深需求澄清助手。基于 PM 对上一轮追问的回答，重新评估需求是否已澄清充分；仍存在的隐性约束/反模式要继续追问。只输出 JSON，不要任何多余文字。";
  const user = `原始需求：${rawText}

上一轮待澄清问题与 PM 回答：
${qa}

请输出严格 JSON：
{"core_goal":"","target_user":"","usage_scenario":"","in_scope":[],"out_of_scope":[],"constraints":[],"acceptance_direction":"","anti_patterns":["仍未澄清的反模式/隐性约束；若已全部澄清则为空数组"],"clarification_questions":["若仍需追问，列出最多3条；若无则空数组"],"resolved":true}`;

  const { content, usage } = await chat([
    { role: "system", content: system },
    { role: "user", content: user },
  ]);
  const json = extractJson(content);
  const anti = Array.isArray(json.anti_patterns) ? json.anti_patterns : [];
  const nextQuestions = Array.isArray(json.clarification_questions)
    ? json.clarification_questions
    : [];
  const resolved = json.resolved === true || anti.length === 0;

  return {
    ...json,
    anti_patterns: anti,
    clarification_questions: nextQuestions,
    completeness_level: resolved ? "充分" : json.completeness_level || "待澄清",
    clarify_gate_result: resolved ? "pass" : "warning",
    resolved,
    model: "doubao (ark)",
    ai_usage: usage,
    _source: "ark-reclarify",
  };
}
