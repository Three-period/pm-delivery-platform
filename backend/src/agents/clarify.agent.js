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

  return {
    ...json,
    completeness_level: "基本充分",
    clarify_gate_result: "pass",
    model: "doubao (ark)",
    ai_usage: usage, // tokens/延迟用于可观测性
    _source: "ark-model",
  };
}
