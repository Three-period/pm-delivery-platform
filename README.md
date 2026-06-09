# PM 需求交付台 MVP

需求交付卡 + Gate 门控 + Evidence 证据链。首条 Demo：coverImage。

## 技术栈

| 层 | 技术 |
| --- | --- |
| 前端 | React 18 + Vite（JavaScript） |
| 后端 | Node.js + Express（ESM） |
| 持久化 | 本地 JSON（`data/`） |
| 包管理 | pnpm workspace 单仓 |
| 模型 | 豆包 doubao-seed-2.0-code（火山方舟 Ark），clarify 阶段真实接入，key 在 `backend/.env`，失败回退 Mock |
| Demo 目标仓库 | `sandbox-repo`（Conduit，真实 React + Express + SQLite），coverImage 确定性补丁真改 |

## 目录

```
pm-delivery-platform/
├── backend/      Express 服务（API）
├── frontend/     React + Vite 工作台
└── data/         本地 JSON 持久化（cards/runs/mocks/skill-registry）
```

## 启动

前置：Node.js ≥ 18、pnpm。

```bash
# 在 pm-delivery-platform/ 下
pnpm install

# 同时起前后端
pnpm dev

# 或分开起
pnpm dev:backend   # http://localhost:4000
pnpm dev:frontend  # http://localhost:5173
```

## 验证（T0）

- 后端：`curl http://localhost:4000/api/health` 返回 `{"status":"ok",...}`
- 前端：打开 http://localhost:5173 ，页面"后端联通自检"区显示 health JSON。

## 进度

### MVP 骨架（T0–T8 已完成）

- [x] T0 工程初始化（前后端可启动 + health check）
- [x] T1 数据模型与本地 JSON 存储
- [x] T2 Orchestrator 与 Gate Engine
- [x] T3 Mock coverImage 链路
- [x] T4 Skill Registry 与 Skill Runner（动态扫描自动注册）
- [x] T5 Evidence Logger
- [x] T6 前端三栏工作台
- [x] T7 动态测试准出（Skill 动态生成场景）
- [x] T8 提测摘要（Reporter 聚合）

### 真实化增强（已完成）

- [x] A 真实接入 Conduit：`sandbox-repo` 真读写 + git diff，coverImage 确定性补丁真改 Article 模型/控制器/迁移，真跑 vitest 6/6 通过，`real_change`/`real_test` → final pass
- [x] B 全栈真实运行：SQLite 起 Conduit 后端（3001）持久化 coverImage，前端补丁（编辑器输入 + 详情/列表展示）编译通过，前端 3000 代理 3001 跑通
- [x] 真实模型接入：Model Adapter（Ark）+ Clarify Agent，clarify 阶段调真实 doubao-seed-2.0-code，澄清深度 + 反模式现场识别，token 记录，失败回退 Mock 兜底
- [x] 出彩点强化：旗舰反模式真实化（coverImage 澄清走真实模型）；人工确认点显性化（`waiting_user` → 确认通过 / 退回）

MVP 骨架与真实化增强均已完成。详见 `../3-spec/4-tasks/current.md` 与 `../task.md`。

## 演示

1. `pnpm dev` 起前后端，打开 http://localhost:5173
2. 点「重置并自动跑完」→ coverImage 从 intake 一键推进到 release_ready
3. 中栏看需求交付卡各阶段产物，右栏看 Gate / 上下文包 / 动态测试 / 证据链

## 自检（无需浏览器）

```bash
# 后端语法
node --check backend/src/server.js
# 前端组件 SSR 冒烟（渲染所有面板，捕捉运行时错误）
cd frontend && node scripts/run-smoke.mjs
```

## 待后补（用户另行处理）

- 扩大真实模型接入范围：当前仅 clarify 阶段走真实豆包，其余阶段仍由 Mock Agent 承接（替换点：`backend/src/agents/mock-agents.js` 的 `produce()`）
- 扩大真实代码变更范围：当前仅 coverImage 走确定性补丁真改 `sandbox-repo`，其他需求仍为 describe_only / pseudo_patch
- 接入除 coverImage 外更多 Demo 需求的真实 lint/test 命令
