// 评测/性能指标聚合脚本
// 读取 data/cards/*.json 真实需求卡，聚合：门控通过率、反模式/采访、真改真测、token 消耗
// 用途：C1 评测样例结果 + C2 性能指标报告的数据来源（只读，不改任何数据）
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const CARDS_DIR = join(__dirname, "..", "data", "cards");

const files = readdirSync(CARDS_DIR).filter((f) => f.endsWith(".json"));
const cards = files.map((f) => JSON.parse(readFileSync(join(CARDS_DIR, f), "utf8")));

const STAGES = [
  "intake",
  "clarify",
  "prd",
  "technical_design",
  "spec",
  "skill_execution",
  "dynamic_test",
  "release",
];
const stageOrder = Object.fromEntries(STAGES.map((s, i) => [s, i]));

const sum = (arr) => arr.reduce((a, b) => a + b, 0);
const pct = (n, d) => (d === 0 ? "0%" : `${((n / d) * 100).toFixed(1)}%`);

// ---- 总览 ----
const total = cards.length;

// 到达阶段分布（current_stage 的最远进度）
const reached = {};
for (const s of STAGES) reached[s] = 0;
for (const c of cards) {
  const idx = stageOrder[c.current_stage] ?? 0;
  for (let i = 0; i <= idx; i++) reached[STAGES[i]]++;
}

// ---- 模型真实调用统计（_source 以 ark 开头 = 真豆包；mock = 兜底）----
let arkCalls = 0;
let mockProducts = 0;
const stageModel = {}; // stage -> {ark, mock}
for (const c of cards) {
  for (const st of ["clarification", "prd", "technical_design", "spec"]) {
    const node = c[st];
    if (!node || typeof node !== "object") continue;
    const src = node._source || "";
    stageModel[st] = stageModel[st] || { ark: 0, mock: 0 };
    if (src.startsWith("ark")) {
      arkCalls++;
      stageModel[st].ark++;
    } else if (node.model || node.prd_summary || node.spec_tasks || node.technical_path) {
      mockProducts++;
      stageModel[st].mock++;
    }
  }
}

// ---- token 统计 ----
const tokenRecords = []; // {stage, total, prompt, completion}
const stageTokens = {};
for (const c of cards) {
  for (const [st, key] of [
    ["clarify", "clarification"],
    ["prd", "prd"],
    ["technical_design", "technical_design"],
    ["spec", "spec"],
  ]) {
    const u = c[key]?.ai_usage;
    if (u && typeof u.total_tokens === "number") {
      tokenRecords.push({
        stage: st,
        total: u.total_tokens,
        prompt: u.prompt_tokens || 0,
        completion: u.completion_tokens || 0,
        reasoning: u.completion_tokens_details?.reasoning_tokens || 0,
      });
      stageTokens[st] = stageTokens[st] || { calls: 0, total: 0, prompt: 0, completion: 0, reasoning: 0 };
      stageTokens[st].calls++;
      stageTokens[st].total += u.total_tokens;
      stageTokens[st].prompt += u.prompt_tokens || 0;
      stageTokens[st].completion += u.completion_tokens || 0;
      stageTokens[st].reasoning += u.completion_tokens_details?.reasoning_tokens || 0;
    }
  }
}
const totalTokens = sum(tokenRecords.map((r) => r.total));
const totalCalls = tokenRecords.length;

// ---- 门控结果统计 ----
const gateKeys = {
  intake: "raw_requirement.intake_gate_result",
  clarify: "clarification.clarify_gate_result",
  prd: "prd.prd_gate_result",
  technical_design: "technical_design.technical_gate_result",
  spec: "spec.spec_gate_result",
  skill_execution: "skill_execution.skill_gate_result",
  dynamic_test: "dynamic_test.test_gate_result",
};
const get = (obj, path) => path.split(".").reduce((o, k) => (o == null ? undefined : o[k]), obj);
const gateStats = {};
for (const [stage, path] of Object.entries(gateKeys)) {
  const counts = { pass: 0, warning: 0, fail: 0, blocked: 0, none: 0 };
  for (const c of cards) {
    const v = get(c, path);
    if (v && counts[v] !== undefined) counts[v]++;
    else if (v == null) counts.none++;
  }
  gateStats[stage] = counts;
}

// ---- 反模式 + 采访统计（以 clarify 为准）----
let cardsWithClarify = 0;
let triggeredInterview = 0; // interview_round>1 或 clarified_by_user
let antiPatternFinalCleared = 0; // 最终 anti_patterns 为空
let interviewRoundsSum = 0;
let interviewRoundsCnt = 0;
for (const c of cards) {
  const cl = c.clarification;
  if (!cl || typeof cl !== "object") continue;
  cardsWithClarify++;
  const rounds = cl.interview_round || (cl.interview_history?.length ? cl.interview_history.length + 1 : 0);
  if (cl.clarified_by_user || (cl.interview_history && cl.interview_history.length > 0)) {
    triggeredInterview++;
    if (rounds) {
      interviewRoundsSum += rounds;
      interviewRoundsCnt++;
    }
  }
  if (Array.isArray(cl.anti_patterns) && cl.anti_patterns.length === 0) antiPatternFinalCleared++;
}

// ---- 真改 / 真 lint / 真测 / 真 PR ----
// 真改：skill_execution.real_change===true
// 真 lint/真测：dynamic_test.real_lint.passed / real_test.passed
// 真 PR：release.pr_url 存在
let realChange = 0;
let realLintPass = 0;
let realTestPass = 0;
let prOpened = 0;
for (const c of cards) {
  if (c.skill_execution?.real_change === true) realChange++;
  if (c.dynamic_test?.real_lint?.passed === true) realLintPass++;
  if (c.dynamic_test?.real_test?.passed === true) realTestPass++;
  if (c.release?.pr_url) prOpened++;
}

// ---- 输出 ----
const out = {
  生成时间: new Date().toISOString(),
  样本总数: total,
  到达阶段累计: reached,
  模型真实调用: {
    豆包真实产物条数: arkCalls,
    Mock兜底产物条数: mockProducts,
    真实率: pct(arkCalls, arkCalls + mockProducts),
    分阶段: stageModel,
  },
  token消耗: {
    记录到的模型调用次数: totalCalls,
    总token: totalTokens,
    平均每次token: totalCalls ? Math.round(totalTokens / totalCalls) : 0,
    分阶段: Object.fromEntries(
      Object.entries(stageTokens).map(([k, v]) => [
        k,
        { 调用次数: v.calls, 总token: v.total, 平均token: Math.round(v.total / v.calls), 平均prompt: Math.round(v.prompt / v.calls), 平均completion: Math.round(v.completion / v.calls), 平均reasoning: Math.round(v.reasoning / v.calls) },
      ])
    ),
  },
  门控结果分布: gateStats,
  反模式与采访: {
    有澄清产物的卡: cardsWithClarify,
    触发采访闭环的卡: triggeredInterview,
    采访触发率: pct(triggeredInterview, cardsWithClarify),
    平均采访轮次: interviewRoundsCnt ? (interviewRoundsSum / interviewRoundsCnt).toFixed(2) : 0,
    最终反模式清零的卡: antiPatternFinalCleared,
  },
  真改真测真PR: {
    真改代码的卡: realChange,
    真lint通过的卡: realLintPass,
    真测通过的卡: realTestPass,
    真开PR的卡: prOpened,
  },
};

console.log(JSON.stringify(out, null, 2));
