// 火山方舟 Ark（豆包）Chat Completions 适配层
// 密钥仅从环境变量读取，绝不写入日志/返回体
const ARK_URL =
  process.env.ARK_BASE_URL || "https://ark.cn-beijing.volces.com/api/v3/chat/completions";

const isPlaceholder = (v) => !v || v.includes("YOUR_");

// 是否已配置可用的真实模型
export function modelAvailable() {
  return !isPlaceholder(process.env.ARK_API_KEY) && !isPlaceholder(process.env.ARK_MODEL);
}

// 调用模型，返回 { content, usage }；失败抛错（不含密钥）
export async function chat(messages, { temperature = 0.3, timeoutMs = 60000 } = {}) {
  if (!modelAvailable()) throw new Error("模型未配置（ARK_API_KEY/ARK_MODEL 缺失）");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const r = await fetch(ARK_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.ARK_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ model: process.env.ARK_MODEL, messages, temperature }),
      signal: controller.signal,
    });
    if (!r.ok) {
      const t = await r.text();
      // 仅暴露状态与截断响应，不含密钥
      throw new Error(`Ark ${r.status}: ${t.slice(0, 300)}`);
    }
    const data = await r.json();
    return { content: data.choices?.[0]?.message?.content ?? "", usage: data.usage ?? null };
  } finally {
    clearTimeout(timer);
  }
}
