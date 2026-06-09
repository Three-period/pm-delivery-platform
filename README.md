# PM 需求交付台 MVP

需求交付卡 + Gate 门控 + Evidence 证据链。首条 Demo：coverImage。

## 技术栈

| 层 | 技术 |
| --- | --- |
| 前端 | React 18 + Vite（JavaScript） |
| 后端 | Node.js + Express（ESM） |
| 持久化 | 本地 JSON（`data/`） |
| 包管理 | pnpm workspace 单仓 |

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

- [x] T0 工程初始化（前后端可启动 + health check）
- [x] T1 数据模型与本地 JSON 存储
- [x] T2 Orchestrator 与 Gate Engine
- [x] T3 Mock coverImage 链路
- [x] T4 Skill Registry 与 Skill Runner（动态扫描自动注册）
- [x] T5 Evidence Logger
- [x] T6 前端三栏工作台
- [x] T7 动态测试准出（Skill 动态生成场景）
- [x] T8 提测摘要（Reporter 聚合）

MVP 骨架已完成。详见 `../3-spec/4-tasks/current.md`。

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

- 真实接入 Conduit 仓库路径、真实 lint/test 命令（当前 describe_only + warning）
- 真实模型接入（当前 Mock Agent，替换点：`backend/src/agents/mock-agents.js` 的 `produce()`）
