# PM 需求交付台 · 系统架构

> 本文档基于仓库实际代码核实绘制（非凭空设计）。覆盖官方点名的六个要素：**前端 / 后端 / 模型层 / Skill 注册表 / Orchestrator / sandbox-repo**，并标清调用关系。
>
> 技术栈：前端 React 18 + Vite（JS），后端 Node + Express（ESM），本地 JSON 持久化，pnpm workspace 单仓。前端 `5173`，后端 `4000`，前端 `/api` 经 Vite 代理到 `http://localhost:4000`（见 `frontend/vite.config.js`）。

---

## 1. 系统总览图

```mermaid
flowchart TB
  %% ============ 前端层 ============
  subgraph FE["前端层 · React18 + Vite（:5173）"]
    direction TB
    App["App.jsx 三栏工作台<br/>左:StageStepper · 中:Intake/Clarify/卡片 · 右:Gate/上下文/测试/Conduit/Evidence"]
    Client["api/client.js<br/>runs · cards · gates · skills 调用"]
    App --> Client
  end

  %% ============ 代理 ============
  Proxy["Vite dev proxy<br/>/api → :4000"]
  Client -->|"fetch /api/*"| Proxy

  %% ============ 后端 API 层 ============
  subgraph BE["后端 API 层 · Express（:4000, server.js）"]
    direction TB
    RunsR["runs.routes<br/>POST /api/runs · GET /:runId"]
    CardsR["cards.routes<br/>advance · run-stage · process-stage<br/>run · clarify-answers · return"]
    GatesR["gates.routes<br/>POST /api/gates/evaluate"]
    EvR["evidence.routes"]
    SkillsR["skills.routes<br/>GET /api/skills · POST /run"]
  end
  Proxy --> RunsR
  Proxy --> CardsR
  Proxy --> GatesR
  Proxy --> EvR
  Proxy --> SkillsR

  %% ============ 编排层 ============
  subgraph ORCH["编排层 · Orchestrator + Gate"]
    direction TB
    Orchestrator["orchestrator.service<br/>8 阶段状态机 · produceStage/advance/runAll<br/>MODEL_AGENTS · COMPUTED 阶段"]
    Gate["gate.service<br/>门控引擎(只读判定)<br/>pass/warning/fail/blocked"]
    Orchestrator -->|"每步调用 evaluate()"| Gate
  end
  CardsR --> Orchestrator
  GatesR --> Gate

  %% ============ Agent 层 ============
  subgraph AG["Agent 层（clarify/prd/technical_design/spec）"]
    direction TB
    RealAgents["clarify.agent + stage-agents<br/>真豆包：clarify/prd/technicalDesign/spec<br/>+ extractFieldSpec 字段抽取"]
    MockAgents["mock-agents<br/>回退：coverImage 精修样例 / 通用模板"]
  end
  Orchestrator -->|"modelAvailable() 时优先"| RealAgents
  Orchestrator -->|"模型不可用/调用失败回退"| MockAgents

  %% ============ Skill 注册表 / Runner ============
  subgraph SK["Skill 注册表 / Runner"]
    direction TB
    Runner["skill-runner.service<br/>启动扫描 skills/*.skill.js 动态注册<br/>runSkill: suggested_skill→trigger_task_type 命中"]
    SkillFiles["skills/*.skill.js<br/>add-backend-field · add-form-input<br/>add-frontend-display · dynamic-test-scenario-generator"]
    Runner -->|"动态 import 注册"| SkillFiles
  end
  Orchestrator -->|"skill_execution / dynamic_test 阶段"| Runner
  SkillsR --> Runner

  %% ============ Conduit 变更器 ============
  subgraph CON["Conduit 变更器（计算驱动·真实改码/测/lint）"]
    direction TB
    FieldCh["field-change<br/>加字段:模型+控制器+迁移"]
    FeCh["frontend-display-change<br/>详情页+列表卡片展示"]
    CoverCh["coverimage-change<br/>封面图全栈确定性补丁"]
    TestR["test-runner<br/>npx vitest run"]
    LintR["lint-runner<br/>npx eslint"]
  end
  Orchestrator -->|"runSkillExecution: 真改代码"| FieldCh
  Orchestrator --> FeCh
  Orchestrator --> CoverCh
  Orchestrator -->|"runDynamicTest: 真测+真lint"| TestR
  Orchestrator --> LintR

  %% ============ 适配器层 ============
  subgraph AD["适配器层"]
    direction TB
    ModelAd["model.adapter (Ark)<br/>火山方舟 doubao chat completions"]
    GitPRAd["git-pr.adapter<br/>建分支·commit·push fork·开 GitHub PR"]
    RepoAd["repo-adapter<br/>sandbox-repo 读写/diff/restore"]
    ShellAd["shell.adapter<br/>runCommand"]
    StoreAd["file-store.adapter<br/>本地 JSON 原子读写"]
  end
  RealAgents -->|"chat()"| ModelAd
  FieldCh --> RepoAd
  FeCh --> RepoAd
  CoverCh --> RepoAd
  TestR --> ShellAd
  LintR --> ShellAd
  GitPRAd --> ShellAd
  RepoAd --> ShellAd
  Orchestrator -->|"release 阶段:真测通过+已配置"| GitPRAd

  %% ============ 模型层（外部） ============
  Ark["模型层 · 火山方舟 Ark<br/>doubao-seed-2.0-code（外部 HTTP）"]
  ModelAd -->|"HTTPS Bearer"| Ark

  %% ============ 持久化层 ============
  subgraph DATA["持久化层 · 本地 JSON（data/）"]
    direction LR
    DCards[("cards/")]
    DRuns[("runs/")]
    DEv[("evidence 内嵌于 card")]
    DMocks[("mocks/coverImage.json")]
    DReg[("skill-registry/")]
  end
  Orchestrator -->|"saveCard / addEvidence"| StoreAd
  RunsR --> StoreAd
  MockAgents -->|"读 mocks 样例"| StoreAd
  StoreAd --> DCards
  StoreAd --> DRuns
  StoreAd --> DMocks
  StoreAd --> DReg

  %% ============ sandbox-repo（外部 fork） ============
  Sandbox["sandbox-repo · Conduit fork<br/>React+Express+Sequelize+SQLite<br/>(被 gitignore，不在主仓)"]
  GitHub["GitHub · 用户 fork 远端<br/>分支 + Pull Request"]
  RepoAd -->|"文件读写/git diff"| Sandbox
  ShellAd -->|"git/npx 在 sandbox 内执行"| Sandbox
  GitPRAd -->|"push + REST 开 PR"| GitHub
  Sandbox -.->|"git push"| GitHub

  classDef ext fill:#fde,stroke:#c39
  class Ark,Sandbox,GitHub ext
```

### 六要素落点对照

| 官方要素 | 代码落点 |
| --- | --- |
| 前端 | `frontend/`（React18+Vite，三栏工作台，`/api` 代理 → :4000） |
| 后端 | `backend/src/server.js` + `routes/`（Express，挂载 runs/cards/gates/evidence/skills） |
| 模型层 | `adapters/model.adapter.js`（火山方舟 Ark，doubao chat completions） |
| Skill 注册表 | `services/skill-runner.service.js` 动态扫描 `skills/*.skill.js` 自动注册 |
| Orchestrator | `services/orchestrator.service.js`（8 阶段状态机）+ `services/gate.service.js`（门控） |
| sandbox-repo | `adapters/repo-adapter.js` 指向的 Conduit fork（被 gitignore，不在主仓内） |

---

## 2. 主链路时序 / 流程图（8 阶段：模糊需求 → 开 PR）

```mermaid
flowchart TD
  Start(["PM 输入模糊需求<br/>POST /api/runs 建 run+card"]) --> S1

  S1["① intake 接入<br/>Mock 模板识别需求对象/类型"]
  S2["② clarify 澄清【真豆包】<br/>clarify.agent 识别反模式/隐性约束"]
  S3["③ prd PRD【真豆包】<br/>stage-agents.prdWithModel"]
  S4["④ technical_design 技术方案【真豆包】<br/>technicalDesignWithModel"]
  S5["⑤ spec 任务拆分【真豆包】<br/>specWithModel → spec_tasks"]
  S6["⑥ skill_execution 执行【计算驱动】<br/>Skill Runner 命中 + 真改 sandbox-repo"]
  S7["⑦ dynamic_test 动态测试【计算驱动】<br/>生成场景 + 真跑 vitest + ESLint"]
  S8["⑧ release 提测【计算驱动】<br/>聚合摘要 + 真开 GitHub PR"]

  S1 --> G1{"Gate intake<br/>有原始需求?"}
  G1 -->|pass| S2
  G1 -->|blocked| HoldIn["停留补需求"]

  S2 --> G2{"Gate clarify<br/>反模式/完整度?"}
  G2 -->|"warning：有反模式"| Interview["waiting_user<br/>ClarifyInterview 多轮采访<br/>答案喂回模型重判(≤3轮)"]
  Interview -->|"仍有反模式"| Interview
  Interview -->|"已澄清/达上限"| G2
  G2 -->|pass| S3
  G2 -->|blocked| HoldCl["停留补核心目标"]

  S3 --> G3{"Gate prd"} -->|pass| S4
  G3 -.->|"无验收→blocked"| HoldPrd["补 PRD"]
  S4 --> G4{"Gate tech<br/>warning"} -->|"人工确认"| S5
  S5 --> G5{"Gate spec<br/>有可执行任务?"} -->|pass| S6

  S6 --> RealChange["真改 sandbox-repo：<br/>field-change / frontend-display-change<br/>/ coverimage-change → git diff"]
  RealChange --> G6{"Gate skill_execution<br/>有变更说明?"} -->|pass| S7

  S7 --> RealTest["真跑：runConduitTests(vitest)<br/>+ runConduitLint(eslint)"]
  RealTest --> G7{"Gate dynamic_test"}
  G7 -->|"测过+lint过 → pass"| S8
  G7 -->|"测过+lint失败 → warning"| ConfirmT["waiting_user 人工确认"] --> S8
  G7 -->|"测失败 → fail"| BackToSkill["回退 skill_execution"]
  BackToSkill --> S6

  S8 --> Final{"Gate release<br/>final_gate_result?"}
  Final -->|"真改+真测pass → pass"| PR["commitAndOpenPR<br/>建分支 pm/cardId → push fork → 开 PR"]
  Final -->|"warning"| ConfirmR["waiting_user 人工确认提测"]
  PR --> Done(["release_ready<br/>PR URL 写回卡片"])
  ConfirmR --> Done

  %% 每步都写 Evidence
  S1 -.->|"addEvidence"| EV[("Evidence 证据链<br/>内嵌 card.evidence")]
  S2 -.-> EV
  S6 -.-> EV
  S7 -.-> EV
  S8 -.-> EV

  classDef real fill:#dff,stroke:#39c
  classDef mock fill:#ffd,stroke:#c93
  class S2,S3,S4,S5 real
  class S6,S7,S8,RealChange,RealTest,PR real
  class S1 mock
```

### 阶段性质标注（以代码为准）

| 阶段 | 性质 | 真实/Mock | 触发的真实副作用 |
| --- | --- | --- | --- |
| ① intake | Mock 模板 | mock-agents | 无 |
| ② clarify | 推理 | **真豆包**（失败回退 Mock） | 调 Ark；warning 触发多轮采访 |
| ③ prd | 推理 | **真豆包**（失败回退 Mock） | 调 Ark |
| ④ technical_design | 推理 | **真豆包**（失败回退 Mock） | 调 Ark（gate 固定 warning，需人工确认） |
| ⑤ spec | 推理 | **真豆包**（失败回退 Mock） | 调 Ark，产出 spec_tasks |
| ⑥ skill_execution | 计算驱动 | Skill Runner + Conduit 变更器 | **真改 sandbox-repo**（git diff） |
| ⑦ dynamic_test | 计算驱动 | Test/Lint Runner | **真跑 vitest + ESLint** |
| ⑧ release | 计算驱动 | Reporter + git-pr.adapter | **真建分支/commit/push/开 GitHub PR** |

> 门控拦截点：clarify 的 warning 停在 `waiting_user` 触发 PM 多轮采访（最多 3 轮）；technical_design 固定 warning 需人工确认；dynamic_test 真测失败 fail 回退 skill_execution；release 非 pass 时 warning 需人工确认提测。`runAll` 默认 `autoConfirmWarning=false`，遇 warning/blocked 即停，等人工放行。

---

## 3. 各层职责与关键调用路径

### 前端层（`frontend/`）
React18 + Vite 三栏工作台（`App.jsx`）：左栏阶段进度（`StageStepper`），中栏需求录入/澄清采访/需求交付卡（`IntakePanel`/`ClarifyInterview`/`RequirementCardPanel`），右栏门控/上下文包/测试准出/Conduit 链接/证据链时间线。所有后端调用收敛在 `api/client.js`，开发期由 `vite.config.js` 的 `/api` 代理透传到 `:4000`。

### 后端 API 层（`backend/src/server.js` + `routes/`）
Express ESM。`server.js` 挂载五组路由：`/api/runs`、`/api/cards`、`/api/evidence`、`/api/gates`、`/api/skills`，并用 `ServiceError → HTTP` 统一错误映射。核心驱动入口是 `cards.routes` 的 `run`/`run-stage`/`process-stage`/`advance`/`clarify-answers`/`return`，全部转发到 Orchestrator。

### 编排层 Orchestrator + Gate
- **`orchestrator.service.js`**：8 阶段状态机（转移表见 `constants/transitions.js` 的 `NEXT`/`FAIL_TARGET`）。`produceStage` 产出当前阶段产物，`advance` 跑门控后推进/回退/停等，`runAll` 循环推进到 `release_ready`。`MODEL_AGENTS` 把 clarify/prd/technical_design/spec 映射到真豆包；`COMPUTED` 把 skill_execution/dynamic_test/release 标记为计算驱动阶段（分别调 `runSkillExecution`/`runDynamicTest`/`runRelease`）。每阶段都 `addEvidence` 写证据链。
- **`gate.service.js`**：只读门控引擎，按阶段产物存在性与真实测试结果返回 `pass/warning/fail/blocked`，不改卡。

### Agent 层（`agents/`）
- 真实：`clarify.agent.js`（澄清 + 反模式 + 多轮 `reclarifyWithAnswers`），`stage-agents.js`（`prdWithModel`/`technicalDesignWithModel`/`specWithModel` + `extractFieldSpec` 抽取要给 Article 加的字段）。
- 回退：`mock-agents.js`，`coverImage` 走 `data/mocks/coverImage.json` 精修样例，其余需求走通用模板。`modelAvailable()` 为假或模型调用抛错时自动回退。

### Skill 注册表 / Runner（`services/skill-runner.service.js` + `skills/`）
启动时 `readdir` 扫描 `skills/` 下所有 `*.skill.js` 动态 `import`，凡导出含 `skill_id` 且 `run` 为函数即注册进 Map（**核心亮点：新增 Skill 只需丢一个 `.skill.js`，不改主干**）。`runSkill` 先按 `task.suggested_skill` 命中，未命中再按 `trigger_task_type` 匹配。当前已注册：`add-backend-field`、`add-form-input`、`add-frontend-display`、`dynamic-test-scenario-generator`。`GET /api/skills` 返回去掉 `run` 的元信息注册表。

### Conduit 变更器（`conduit/`）— 对 sandbox-repo 的真实变更
- `field-change.js`：参数化加字段（改 `models/Article.js` + `controllers/articles.js` + 新建 migration）。
- `frontend-display-change.js`：前端展示（详情页 `Article.jsx` + 列表卡 `ArticlesPreview.jsx`），幂等。
- `coverimage-change.js`：封面图全栈确定性补丁（数据/后端/迁移/前端）。
- `test-runner.js` / `lint-runner.js`：在 sandbox-repo 内真跑 `npx vitest run` 与 `npx eslint`。
调用路径：`orchestrator.runSkillExecution` → 变更器 → `repo-adapter` 读写/`git diff`；`orchestrator.runDynamicTest` → test/lint runner → `shell.adapter`。

### 适配器层（`adapters/`）
- `model.adapter.js`：火山方舟 Ark Chat Completions（`ARK_API_KEY`/`ARK_MODEL` 环境变量；`modelAvailable()` 判可用，密钥不入日志）。
- `git-pr.adapter.js`：在 sandbox-repo 建分支 → 暂存改动文件 → commit → push 到 fork → 调 GitHub REST 开 PR（token 仅嵌入本次 push URL 并对错误脱敏；422 视为已存在 PR 复用）。`prAvailable()` 判 `GITHUB_TOKEN/OWNER/REPO`。
- `repo-adapter.js`：sandbox-repo 路径（`CONDUIT_REPO_PATH` 或 `../../../sandbox-repo`）下的文件读写、`gitDiff`、`gitRestore`（保证补丁幂等）。
- `shell.adapter.js`：`runCommand` 子进程执行（git/npx）。
- `file-store.adapter.js`：本地 JSON 原子读写（临时文件 + rename），data 目录默认 `pm-delivery-platform/data`。

### 持久化层（`data/`）
本地 JSON：`cards/`（需求交付卡，Evidence 证据链内嵌在 `card.evidence`）、`runs/`、`mocks/coverImage.json`（精修样例）、`skill-registry/`。无数据库。

### 模型层 / sandbox-repo（外部）
- 模型层：火山方舟 Ark（doubao），经 `model.adapter` HTTPS 调用。
- sandbox-repo：官方 Conduit 仓库（`TonyMckes/conduit-realworld-example-app`）的用户 fork（React+Express+Sequelize+SQLite），被 gitignore、不在主仓内；平台对其真实写入文件、跑测试、并向用户 fork 的 GitHub 远端开 PR。

---

## 关键调用链速览

```
PM 需求
 → POST /api/runs（建卡）
 → POST /api/cards/:id/run（runAll）
   → 每阶段 produceStage → advance(gate.evaluate)
     · clarify/prd/tech/spec：modelAvailable? 真豆包(model.adapter→Ark) : mock-agents
     · skill_execution：skill-runner 命中 + conduit/* 真改 sandbox-repo(repo-adapter)
     · dynamic_test：test-runner(vitest) + lint-runner(eslint)
     · release：final pass 且 prAvailable → git-pr.adapter 开 GitHub PR
   → 每步 addEvidence → file-store 落 data/
```
