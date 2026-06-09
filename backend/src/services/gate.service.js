// Gate Engine：只读判定，不改卡
// 准入/准出/失败处理/人工确认点对齐 2-understand/13 §7 Gate 总表
// 判定逻辑（T2）基于阶段产物存在性，T3 Mock 数据填入后即可全链路推进

import { isStage } from "../constants/enums.js";

// Gate 总表元信息（展示用）
const GATE_TABLE = {
  intake: {
    admission: "有原始需求",
    exit_criteria: "能识别需求对象和类型",
    failure_handling: "要求补充原始需求",
    human_confirm_point: "PM 确认原始需求",
  },
  clarify: {
    admission: "原始需求可理解",
    exit_criteria: "目标、用户、场景、边界、验收方向明确",
    failure_handling: "继续追问或标记反模式",
    human_confirm_point: "PM 确认澄清结果",
  },
  prd: {
    admission: "需求澄清通过或 warning",
    exit_criteria: "PRD 目标、范围、规则、验收、版本清楚",
    failure_handling: "退回 PRD 或澄清层",
    human_confirm_point: "PM 确认 PRD",
  },
  technical_design: {
    admission: "PRD 可评审",
    exit_criteria: "影响层、上下文、风险、Skill 方向明确",
    failure_handling: "补上下文或人工确认",
    human_confirm_point: "研发确认技术路径",
  },
  spec: {
    admission: "技术方案通过",
    exit_criteria: "任务可执行、可验证、可交给 Skill",
    failure_handling: "退回技术方案",
    human_confirm_point: "研发确认任务粒度",
  },
  skill_execution: {
    admission: "Spec 任务存在",
    exit_criteria: "Skill 命中、变更说明、验证提示明确",
    failure_handling: "回到 Spec 或补上下文",
    human_confirm_point: "研发确认变更范围",
  },
  dynamic_test: {
    admission: "有 PRD 验收、Spec、变更说明",
    exit_criteria: "测试场景、执行结果、准出结论明确",
    failure_handling: "fail 回流，blocked 补环境",
    human_confirm_point: "PM/研发确认 warning",
  },
  release: {
    admission: "测试准出完成",
    exit_criteria: "提测摘要、风险、证据链完整",
    failure_handling: "回到对应失败阶段",
    human_confirm_point: "最终确认",
  },
};

// 完整度达标的口径（其余值视为不足，触发澄清门控）
const COMPLETE_LEVELS = ["充分", "基本充分"];

// 各阶段判定规则：返回 pass / warning / blocked
const RULES = {
  intake: (c) => (c.raw_requirement?.source_text ? "pass" : "blocked"),
  // 澄清门控：无核心目标 -> blocked；PM 已采访作答 -> pass（已挖掘补全）；
  // 识别到反模式或完整度不足 -> warning（拦下，触发采访）；否则 pass
  clarify: (c) => {
    const cl = c.clarification;
    if (!cl?.core_goal) return "blocked";
    if (cl.clarified_by_user) return "pass";
    const hasAnti = Array.isArray(cl.anti_patterns) && cl.anti_patterns.length > 0;
    const weak = cl.completeness_level && !COMPLETE_LEVELS.includes(cl.completeness_level);
    return hasAnti || weak ? "warning" : "pass";
  },
  prd: (c) => (c.prd?.prd_acceptance ? "pass" : "blocked"),
  technical_design: (c) => (c.technical_design?.technical_layers ? "pass" : "blocked"),
  spec: (c) =>
    Array.isArray(c.spec?.spec_tasks) && c.spec.spec_tasks.length > 0 ? "pass" : "blocked",
  skill_execution: (c) => (c.skill_execution?.code_change_summary ? "pass" : "blocked"),
  // 真实 lint + 单测共同判定：都过 -> pass；真测过但 lint 失败 -> warning（带风险）；真测失败 -> fail；只有 mock 场景 -> warning
  dynamic_test: (c) => {
    const dt = c.dynamic_test;
    if (dt?.real_test?.passed === true) {
      if (dt.real_lint && dt.real_lint.passed === false) return "warning";
      return "pass";
    }
    if (dt?.real_test?.passed === false) return "fail";
    return dt?.test_scenarios ? "warning" : "blocked";
  },
  // 提测门控：无摘要 -> blocked；最终结论非 pass（带风险）-> warning，需人工确认才提测
  release: (c) => {
    if (!c.release?.release_summary) return "blocked";
    return c.release.final_gate_result === "pass" ? "pass" : "warning";
  },
};

const REASONS = {
  pass: "准出条件已满足",
  warning: "准出带风险（反模式/隐性约束未澄清，或真实测试未执行），需人工确认后推进",
  blocked: "缺少准出所需的阶段产物",
  fail: "当前产物不满足准出，需回退上游",
};

// 评估某阶段 Gate（默认评估卡片当前阶段），返回结构化判定
export function evaluate(card, stage) {
  const s = stage || card.current_stage;
  if (!isStage(s)) {
    return { stage: s, result: "blocked", reason: `非法阶段: ${s}` };
  }
  const result = RULES[s](card);
  return {
    stage: s,
    result,
    reason: REASONS[result],
    ...GATE_TABLE[s],
  };
}

export { GATE_TABLE };
