// 阶段 Agent（真实模型版）：PRD / 技术方案 / Spec 三阶段调豆包生成真实产物
// 与 clarify.agent 一致：由 orchestrator 在 modelAvailable 时调用，失败回退 Mock
// 输出字段对齐各阶段既有 schema（mock-agents.js），保证 Gate 判定与前端展示无需改动
import { chat } from "../adapters/model.adapter.js";

// 从模型输出中抽取 JSON（容忍 ```json 代码块或多余文字）
function extractJson(s) {
  const a = s.indexOf("{");
  const b = s.lastIndexOf("}");
  if (a < 0 || b < 0) throw new Error("模型未返回 JSON");
  return JSON.parse(s.slice(a, b + 1));
}

// 约束模型只能产出系统支持的工程任务类型，保证下游 Skill 能命中（否则 skill_execution 断链）
const SUPPORTED_TASKS = `task_type 只能取以下之一，且 suggested_skill 必须严格匹配：
- "backend-field" -> "add-backend-field"（后端模型/接口加字段）
- "form-input" -> "add-form-input"（前端表单加输入项）
- "frontend-display" -> "add-frontend-display"（前端页面展示字段）
- "dynamic-test" -> "dynamic-test-scenario-generator"（生成测试场景）`;

// PRD Agent：基于澄清结论生成结构化 PRD
export async function prdWithModel(card) {
  const cl = card.clarification ?? {};
  const system =
    "你是资深产品经理，基于需求澄清结论输出结构化 PRD。只输出 JSON，不要任何多余文字。";
  const user = `澄清结论：
核心目标：${cl.core_goal ?? ""}
目标用户：${cl.target_user ?? ""}
使用场景：${cl.usage_scenario ?? ""}
范围内：${(cl.in_scope ?? []).join("、")}
范围外：${(cl.out_of_scope ?? []).join("、")}
约束：${(cl.constraints ?? []).join("、")}
验收方向：${cl.acceptance_direction ?? ""}
PM 采访答复：${(cl.user_answers ?? []).join("；")}

请输出严格 JSON：
{"prd_mode":"新建或变更","prd_summary":"一句话概述","prd_rules":["业务规则，至少2条"],"prd_acceptance":["可验收的验收标准，至少2条"],"prd_risks":["风险"]}`;

  const { content, usage } = await chat([
    { role: "system", content: system },
    { role: "user", content: user },
  ]);
  const json = extractJson(content);
  return {
    ...json,
    prd_acceptance:
      Array.isArray(json.prd_acceptance) && json.prd_acceptance.length
        ? json.prd_acceptance
        : ["功能可用且不破坏既有功能"],
    prd_gate_result: "pass",
    model: "doubao (ark)",
    ai_usage: usage,
    _source: "ark-prd",
  };
}

// 技术方案 Agent：基于 PRD 输出技术影响面与实现路径（目标仓库为 React+Express+Sequelize 的 Conduit）
export async function technicalDesignWithModel(card) {
  const prd = card.prd ?? {};
  const cl = card.clarification ?? {};
  const system =
    "你是资深软件架构师。目标仓库是一个 React + Express + Sequelize 的博客应用（Conduit）。基于 PRD 输出技术方案，只输出 JSON。";
  const user = `PRD 概述：${prd.prd_summary ?? cl.core_goal ?? ""}
PRD 规则：${(prd.prd_rules ?? []).join("；")}
PRD 验收：${(prd.prd_acceptance ?? []).join("；")}

请输出严格 JSON：
{"technical_layers":["涉及的层，取自 data/backend/frontend/test"],"candidate_modules":["涉及模块"],"technical_path":"实现路径一句话","matched_skills":["从 add-backend-field/add-form-input/add-frontend-display 中选"],"technical_risks":["风险"],"context_packages":{"C0":"需求包说明","C1":"架构包说明","C2":"模块包说明","C3":"证据包说明"}}`;

  const { content, usage } = await chat([
    { role: "system", content: system },
    { role: "user", content: user },
  ]);
  const json = extractJson(content);
  return {
    ...json,
    technical_layers:
      Array.isArray(json.technical_layers) && json.technical_layers.length
        ? json.technical_layers
        : ["backend", "frontend"],
    technical_gate_result: "warning",
    model: "doubao (ark)",
    ai_usage: usage,
    _source: "ark-techdesign",
  };
}

// 字段参数提取 Agent：从需求/PRD 中提出"给 Article 加什么字段、什么类型"，供真实改代码使用
export async function extractFieldSpec(card) {
  const cl = card.clarification ?? {};
  const prd = card.prd ?? {};
  const system =
    "你是后端工程师。从需求中提取要给文章模型(Article)新增的一个字段。只输出 JSON，不要多余文字。";
  const user = `需求核心目标：${cl.core_goal ?? ""}
PRD 概述：${prd.prd_summary ?? ""}
PRD 规则：${(prd.prd_rules ?? []).join("；")}

请输出严格 JSON（field 用小驼峰英文，type 从 STRING/TEXT/INTEGER/BOOLEAN/FLOAT/DATE 中选最贴切的）：
{"field":"字段名","type":"类型","reason":"选择理由"}`;

  const { content, usage } = await chat([
    { role: "system", content: system },
    { role: "user", content: user },
  ]);
  const json = extractJson(content);
  if (!json.field || !/^[a-zA-Z][a-zA-Z0-9_]*$/.test(json.field)) {
    throw new Error(`模型未提取出合法字段名: ${json.field}`);
  }
  return { field: json.field, type: (json.type || "STRING").toUpperCase(), reason: json.reason, ai_usage: usage };
}

// Spec Agent：把技术方案拆成可执行任务（task_type 受约束，保证下游 Skill 命中）
export async function specWithModel(card) {
  const td = card.technical_design ?? {};
  const prd = card.prd ?? {};
  const system = `你是资深技术负责人，把技术方案拆成可执行的开发任务。
${SUPPORTED_TASKS}
要求：至少包含一个工程任务（backend-field/form-input/frontend-display），并包含一个 dynamic-test 任务。只输出 JSON，不要多余文字。`;
  const user = `技术路径：${td.technical_path ?? ""}
涉及层：${(td.technical_layers ?? []).join("、")}
涉及模块：${(td.candidate_modules ?? []).join("、")}
PRD 验收：${(prd.prd_acceptance ?? []).join("；")}

请输出严格 JSON：
{"spec_tasks":[{"task_id":"T01","task_type":"backend-field","target_layer":"backend","target_module":"模块名","suggested_skill":"add-backend-field","verification":"验证方式"}],"task_dependencies":[]}`;

  const { content, usage } = await chat([
    { role: "system", content: system },
    { role: "user", content: user },
  ]);
  const json = extractJson(content);
  const valid = Array.isArray(json.spec_tasks)
    ? json.spec_tasks.filter((t) => t && t.task_type)
    : [];
  if (!valid.length) throw new Error("spec 模型未产出有效 spec_tasks");
  return {
    spec_tasks: valid,
    task_dependencies: json.task_dependencies ?? [],
    spec_gate_result: "pass",
    model: "doubao (ark)",
    ai_usage: usage,
    _source: "ark-spec",
  };
}
