# PM 需求交付台 · PM Delivery Platform

> 把一句模糊的产品需求，**有门控、有证据、可追溯地**交付成一个真实的代码改动与 Pull Request。

PM 需求交付台不是聊天机器人，也不是「丢一句话生成一坨代码」的工具。它把 PM 的需求交付过程建模成一条**带准入/准出门控的主链路**，每个阶段都有 AI 产物、有 Gate 拦截、有 Evidence 留痕，最终把通过门控的需求落成对目标仓库的真实变更并开出 PR。

---

## 核心理念

| | 出彩点 | 说明 |
| --- | --- | --- |
| 主 | **需求交付卡 + Gate 门控 + Evidence 证据链** | 需求是一张贯穿全链路的「交付卡」；每个阶段进出都过 Gate（pass / warning / fail / blocked）；每个动作写一条 Evidence，全程可回放 |
| 副 | **反模式识别 + 动态测试准出** | 澄清阶段由模型现场识别需求反模式（隐性约束缺失、范围漂移等）并拦截追问；准出前按上游产物动态生成测试场景，真跑回归测试才放行 |

设计原则：**门控真生效**——有反模式 / 完整度不足 / 测试未过 → 停在 `waiting_user` 等人工确认，不自动放行。

---

## 端到端链路

一句模糊需求经过 8 个阶段，逐级收敛为可交付的代码变更：

```
intake → clarify → prd → technical_design → spec → skill_execution → dynamic_test → release
 录入     需求澄清   PRD    技术方案/架构    任务拆解   工程变更        动态测试准出    交付/开PR
         ▲多轮采访  ▲活文档                          ▲真改目标仓库   ▲真跑回归测试   ▲真开 GitHub PR
         └────────── clarify / prd / technical_design / spec 由真实豆包模型现场生成 ──────────┘
```

- **需求澄清（多轮采访闭环）**：模型识别反模式 → 拦截并生成待澄清问题 → PM 逐条作答 → 答案喂回模型重判 → 真消除才放行，否则继续追问（最多 3 轮防死循环）。
- **真改目标仓库**：以官方 Conduit 仓库 [TonyMckes/conduit-realworld-example-app](https://github.com/TonyMckes/conduit-realworld-example-app) 为 sandbox-repo（**真实 Conduit，非 mock 仓库**），对「给文章加字段 / 加展示」类需求做参数化的确定性补丁，真改模型 + 控制器 + 迁移 + 前端详情/列表，产出真实 git diff。
- **动态测试准出**：对真实变更跑 vitest 回归 + ESLint，失败则 Gate 拦下不予准出。
- **真开 PR**：变更建分支、commit、push 到 fork 并经 GitHub API 开 PR，PR 链接回写到需求交付卡。

> 已实测「给文章加浏览量」从模糊需求一路跑到开出干净的真实 PR。

---

## 技术栈

| 层 | 技术 |
| --- | --- |
| 前端 | React 18 + Vite（JavaScript） |
| 后端 | Node.js + Express（ESM） |
| 持久化 | 本地 JSON（`data/`，零外部数据库依赖） |
| 包管理 | pnpm workspace 单仓 |
| 模型 | 火山方舟 Ark · 豆包 `doubao-seed-2.0-code`（未配置 key 时自动回退 Mock，可零配置启动） |
| Demo 目标仓库（sandbox-repo） | 官方 Conduit 仓库 [TonyMckes/conduit-realworld-example-app](https://github.com/TonyMckes/conduit-realworld-example-app) 的 fork，详见[「关联仓库」](#关联仓库) |

---

## 快速开始

前置：Node.js ≥ 18、[pnpm](https://pnpm.io/)。

```bash
pnpm install

# 同时起前后端
pnpm dev
#   后端 http://localhost:4000
#   前端 http://localhost:5173

# 或分开起
pnpm dev:backend
pnpm dev:frontend
```

打开 http://localhost:5173 ，在工作台输入任意需求并逐阶段推进；或点「重置并自动跑完」看默认 Demo 一键从录入跑到准出。

**无需任何密钥即可启动**：未配置模型 key 时，澄清/PRD/技术方案/Spec 由内置 Mock Agent 承接，链路与门控照常演示。

### 配置真实模型 / 真开 PR（可选）

复制 `backend/.env.example` 为 `backend/.env` 并按需填写：

```ini
# 火山方舟 Ark（豆包）——配置后 clarify/prd/technical_design/spec 走真实模型
ARK_API_KEY=你的_key
ARK_MODEL=你的_endpoint_id

# GitHub——配置后 release 阶段对目标仓库真开 PR（可留空，仅本地演示则无需）
# GITHUB_TOKEN / GITHUB_OWNER / GITHUB_REPO / GITHUB_BASE_BRANCH
```

> `.env` 已被 `.gitignore`，**永不入库**；仓库只提供占位模板 `.env.example`。

---

## 目录结构

```
pm-delivery-platform/
├── package.json                          pnpm workspace 根
├── pnpm-workspace.yaml
├── pnpm-lock.yaml
├── LICENSE                               MIT
├── README.md
├── .gitignore                            忽略 .env / sandbox-repo / node_modules / dist
│
├── backend/                              Express 服务（:4000，ESM）
│   ├── package.json
│   ├── .env.example                      密钥占位模板（真实 .env 不入库）
│   └── src/
│       ├── server.js                     入口：挂载路由 + /api/health
│       ├── routes/                       HTTP 路由
│       │   ├── runs.routes.js
│       │   ├── cards.routes.js           run / run-stage / process-stage / advance / clarify-answers / return
│       │   ├── gates.routes.js
│       │   ├── evidence.routes.js
│       │   └── skills.routes.js
│       ├── services/                     业务编排
│       │   ├── orchestrator.service.js   8 阶段状态机（produceStage / advance / runAll）
│       │   ├── gate.service.js           门控引擎（pass / warning / fail / blocked）
│       │   ├── skill-runner.service.js   动态扫描 skills/ 自动注册
│       │   ├── card.service.js
│       │   ├── run.service.js
│       │   └── evidence.service.js
│       ├── agents/                       阶段 Agent
│       │   ├── clarify.agent.js          澄清 + 反模式 + 多轮采访（真豆包）
│       │   ├── stage-agents.js           PRD / 技术方案 / Spec / 字段抽取（真豆包）
│       │   └── mock-agents.js            模型不可用时回退
│       ├── skills/                       可注册工程 Skill（*.skill.js）
│       │   ├── add-backend-field.skill.js
│       │   ├── add-form-input.skill.js
│       │   ├── add-frontend-display.skill.js
│       │   └── dynamic-test-scenario-generator.skill.js
│       ├── conduit/                      对 sandbox-repo 的真实变更器
│       │   ├── field-change.js           加字段（模型 + 控制器 + 迁移）
│       │   ├── frontend-display-change.js 前端详情 / 列表展示
│       │   ├── coverimage-change.js      封面图全栈确定性补丁
│       │   ├── test-runner.js            真跑 vitest
│       │   └── lint-runner.js            真跑 ESLint
│       ├── adapters/                     外部资源适配器
│       │   ├── model.adapter.js          火山方舟 Ark（豆包）
│       │   ├── git-pr.adapter.js         GitHub 建分支 / commit / push / 开 PR
│       │   ├── repo-adapter.js           sandbox-repo 读写 / git diff / restore
│       │   ├── shell.adapter.js          子进程执行（git / npx）
│       │   └── file-store.adapter.js     本地 JSON 原子读写
│       ├── models/
│       │   ├── card.model.js             需求交付卡
│       │   └── evidence.model.js         证据
│       ├── constants/
│       │   ├── enums.js
│       │   └── transitions.js            阶段状态转移表
│       └── utils/
│           └── id.js
│
├── frontend/                             React 18 + Vite 三栏工作台（:5173）
│   ├── package.json
│   ├── index.html
│   ├── vite.config.js                    /api 代理 → :4000
│   ├── scripts/
│   │   ├── run-smoke.mjs                 SSR 冒烟自检（渲染全组件）
│   │   └── smoke-entry.jsx
│   └── src/
│       ├── main.jsx
│       ├── App.jsx                       三栏工作台主组件
│       ├── styles.css
│       ├── api/client.js                 后端调用封装
│       └── components/                   面板组件
│           ├── StageStepper.jsx          左栏阶段进度
│           ├── IntakePanel.jsx           需求录入
│           ├── ClarifyInterview.jsx      多轮澄清采访
│           ├── RequirementCardPanel.jsx  需求交付卡
│           ├── GatePanel.jsx             门控判定
│           ├── ContextPackagePanel.jsx   上下文包
│           ├── TestReadinessPanel.jsx    动态测试准出
│           ├── ConduitLinkPanel.jsx      Conduit 联动（diff + PR）
│           ├── EvidenceTimeline.jsx      证据链时间线
│           ├── ConfirmBar.jsx            人工确认条
│           ├── GuideOverlay.jsx          引导浮层
│           ├── Value.jsx
│           └── constants.js
│
├── data/                                 本地 JSON 持久化（无数据库）
│   ├── cards/                            需求交付卡（Evidence 内嵌于卡）
│   ├── runs/                             运行记录
│   ├── mocks/coverImage.json             coverImage 精修样例
│   └── skill-registry/
│
└── docs/
    └── architecture.md                   系统架构图（2 张 Mermaid）

# sandbox-repo/  —— Conduit fork（被 .gitignore，不在主仓内，本地复现时单独 clone）
```

---

## 产品形态

三栏式 PM 需求交付工作台：

- **左栏**：主链路阶段进度，逐步打勾、停下点显示 ⏸ / !，走过的段落着色。
- **中栏**：需求交付卡全字段——各阶段 AI 产物（澄清结论、PRD、技术方案、Spec、变更摘要）。
- **右栏**：Gate 判定 / 上下文包 / 动态测试结果 / Evidence 证据时间线 / 目标仓库联动（真实 diff + PR 入口）。

可扩展的 Skill：`skills/` 下的 `*.skill.js` 被 Skill Runner 自动扫描注册，新增 Skill 无需改主干——这正是「不改主干即扩展能力」的体现。

---

## 架构

完整系统架构与主链路时序见 **[`docs/architecture.md`](docs/architecture.md)**，含两张 Mermaid 图（GitHub 原生渲染）：

- **系统总览图**：前端 / 后端 API / 编排层（Orchestrator + Gate）/ Agent 层（真豆包 + Mock 回退）/ Skill 注册表 / 适配器层（Ark 模型 + GitHub）/ 本地 JSON 持久化 / sandbox-repo（Conduit fork）的调用关系。
- **主链路时序图**：8 阶段从模糊需求到开 PR 的流转，标清各阶段真实/Mock 性质与门控拦截点。

---

## 自检（无需浏览器）

```bash
# 后端语法
node --check backend/src/server.js

# 前端组件 SSR 冒烟（渲染所有面板，捕捉运行时错误）
cd frontend && node scripts/run-smoke.mjs
```

---

## 路线图

- [x] MVP 骨架：交付卡 / Orchestrator + Gate / Skill Registry / Evidence / 三栏工作台 / 动态测试 / 提测摘要
- [x] 真实模型接入：clarify / prd / technical_design / spec 由豆包现场生成，失败回退 Mock
- [x] 真改真测：加字段类需求参数化真改目标仓库 + 真跑 vitest 回归 + ESLint
- [x] 真开 PR：建分支 / commit / push / GitHub API 开 PR，链接回写交付卡
- [ ] 扩展真实变更类型（如「新增 CRUD 接口」）
- [ ] 更多阶段接真模型 + 多模型抽象（LLMClient）

---

## 关联仓库

本作品由**两个公开仓库**组成，分别对应「AI 系统主仓」与「Conduit fork 子仓」：

| 角色 | 仓库 | 说明 |
| --- | --- | --- |
| AI 系统主仓 | **[Three-period/pm-delivery-platform](https://github.com/Three-period/pm-delivery-platform)** | 本仓库——前端工作台 + 后端编排 + Skill/Agent/Gate |
| Conduit fork 子仓（sandbox-repo） | **[Three-period/conduit-realworld-example-app](https://github.com/Three-period/conduit-realworld-example-app)** | fork 自官方 Conduit [TonyMckes/conduit-realworld-example-app](https://github.com/TonyMckes/conduit-realworld-example-app)，平台对其真实写入并开 PR |

> **sandbox-repo 基于官方 Conduit 仓库，非 mock 仓库。** 平台对 sandbox-repo 的真实变更以分支 + Pull Request 形式落在上述 fork 子仓，例如「给文章加浏览量」开出的真实 PR：[conduit-realworld-example-app#1](https://github.com/Three-period/conduit-realworld-example-app/pull/1)。

本主仓不内嵌 sandbox-repo 源码（Conduit 作为独立 fork 子仓存在，避免 git 仓库嵌套）。本地复现时按 `backend/.env` 的 `GITHUB_*` 指向你自己的 Conduit fork，并将其 clone 到 `pm-delivery-platform/sandbox-repo/`（该目录已被 `.gitignore`）。

## 模型声明

按官方要求显式声明本作品使用的模型清单与用途：

| 项 | 说明 |
| --- | --- |
| 主模型 | 火山方舟 Ark · 豆包 `doubao-seed-2.0-code` |
| 接入方式 | Ark Chat Completions API，自建按量付费接入点 |
| 使用阶段 | 需求澄清（反模式识别 / 多轮采访）、PRD 生成、技术方案生成、Spec 拆解、字段抽取 |
| 第三方模型 | 无 —— 未调用 OpenAI / Anthropic / 其他开源模型 |
| 未配置时 | 全部阶段自动回退内置 Mock Agent，链路与门控照常运行 |

> 官方下发的 `doubao-seed-2.0 lite` 接入点在开发期已失效（调用返回 401），故改用自建的 `doubao-seed-2.0-code` 按量付费接入点——同属火山方舟豆包，非第三方模型。接入点 ID 与 API key 仅置于 `backend/.env`（已 `.gitignore`，不入库、不外泄），占位模板见 `backend/.env.example`。

## 说明

本项目为 AI 全栈方向的参赛作品，聚焦**产品架构与需求交付方法论**，而非通用代码生成。

## 许可证

本项目以 [MIT License](LICENSE) 开源。sandbox-repo（Conduit fork）沿用其上游 [TonyMckes/conduit-realworld-example-app](https://github.com/TonyMckes/conduit-realworld-example-app) 的原始许可证，不受本许可证影响。
