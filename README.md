# ADE Foundation（跨平台多端 Agent 研发与运行底座）

> 基于 [Orca](https://github.com/stablyai/orca)（基准提交 `7968e4bc`，MIT License）沿原生目录拓扑原地减法（Subtractive Fork）提炼并加固的 **Agentic Desktop / Cross-platform Environment (ADE) 工程与运行时底座**。

## 1. 为什么需要 ADE 底座？

纯 Web SaaS 架构难以同时满足现代重度 Agent 产品的三项物理刚需：

1. **贴近本机环境且跨重启存活**：Agent 需要安全访问本机文件系统、凭据、内网工具与子进程，且任务周期动辄数十分钟——关闭 UI 窗口或应用热更新时，底层会话与进程不能中断。
2. **人在移动、Agent 在桌面/云机异步执行**：当 Agent 遇到决策卡点（`Decision Gate` / `Needs you`）或高危权限审批时，用户可通过手机收到原生推送（APNs / FCM），经端到端加密（`X25519` + `Sealed Frame`）中继通道直连回桌面或云端宿主拍板。
3. **一核四端同构 + 位置透明调用**：桌面端（Electron）、无头服务端（Headless `orcad`）、独立 Web、手机伴侣端（Expo）与命令行（CLI）共享同一套 `Runtime RPC` 契约——同一条 CLI 命令不加参数走本机 Unix Socket / Named Pipe，加上 `--environment <host>` 即自动切换为跨机 E2EE WebSocket 远程执行。

---

## 2. 仓库原生拓扑（一核多端 + 全周期 Engineering Harness）

本底座完整保留上游多工作区同构目录，避免重排路径带来的构建断裂，并支持与上游演进直接 `git diff` 对照：

```text
ade-foundation/
├── AGENTS.md                        # ≤60 行全局 Agent 红线规范 + 按需加载局部规则指针
├── package.json                     # 统一开发、差量门禁 check:changed、类型检查、构建入口
├── pnpm-workspace.yaml              # 72 小时 npm 发布冷静期（minimumReleaseAge: 4320）与构建脚本白名单
├── electron.vite.config.ts          # 桌面 Main / Preload / Renderer 与独立 Web 构建配置
│
├── src/
│   ├── main/                        # 双宿主同核后端：runtime/rpc、backend/orcad、daemon(含 provider-relay)、
│   │                                # agent-launch(四态收据)、native-chat(结构化会话与 Journal)、
│   │                                # 三大协议样板(acp/antigravity + codex + claude)、orchestration(含 Decision Gate)、
│   │                                # bots(Home/Items/Look-around)、automations、connector-cloud(Outbox)、SQLite 持久化
│   ├── preload/                     # Electron contextBridge 安全隔离桥与内嵌视图/审批隔离桥
│   ├── renderer/                    # React 19 + Zustand 前端：assets/main.css(Design Tokens)、components/ui(含 SecuritySurface)、
│   │                                # native-chat(含内嵌 HTML Visuals 沙盒)、bots、orchestration、component-fixtures、web 客户端
│   ├── shared/                      # 跨桌面/Web/CLI/Mobile 共享契约：rpc-contract、remote-runtime(E2EE/配对/Relay)、color 等
│   ├── cli/                         # 位置透明统一 RPC 客户端（支持本机 Socket 与 --environment 跨机加密直连 + 内置防漂移 skills get）
│   └── packages/
│       └── process-host/            # 跨平台无 shell 安全子进程启动、超时限流与进程树终止基础包
│
├── mobile/                          # 独立锁文件的 Expo 伴侣端（Metro 直引 ../src/shared）：扫码配对、Relay RPC、APNs/FCM 审批流
├── cloud/                           # 自包含端到端加密中继与推送服务：apps/{relay,push,relay-ingress} + 5 个契约/数据库包（支持 SQLite / PostgreSQL）
├── native/                          # 平台安全边界与可选高性能守护组件（journal-file-lock、provider-exec、orca-terminal-host 等）
│
├── skill-stubs/ & skill-guides/     # 两层防漂移 Agent 技能源（编译进 CLI 二进制，按版本与宿主能力动态吐出中文指南）
├── skills/                          # 自动生成的极短技能发现入口
├── docs/                            # 中文架构规范、STYLEGUIDE、按需参考手册及 docs/ade-foundation/ 全仓 733 模块对账蓝图
├── config/                          # 全周期 AI-SDLC Engineering Harness（差量门禁、棘轮、Oxlint/ast-grep、LSP 休眠桥接、100ms 截图 MCP）
├── tests/                           # 隐藏无焦点 Electron E2E、组件沙盒与真旧 Tag 同进程双向协议混测（cross-version-wire）
└── .github/                         # 核心 CI 治理流水线（单一 PR checks passed 聚合器、LPT 分片与 Shadow 选测、防过期 AI Review、缓存回收）
```

---

## 3. 核心架构能力亮点

### 3.1 统一 RPC 客户端与位置透明（Location-Transparent CLI）

`src/cli/` 不直接读写业务数据库，所有业务命令统一通过 `src/cli/runtime/client.ts` 发送结构化 `Runtime RPC` 请求（由 `config/ast-grep/rules/cli-no-direct-sqlite-bypass.yml` 静态门禁强制守护）：

- **本机模式**：读取本地 `runtime-metadata.json`，校验 Socket 目录私有权后经 Unix Socket / Named Pipe 交由本机 `Runtime` 执行。
- **跨机直调（`--environment <server>` / `--pairing-code`）**：解析已配对主机的直连地址或 Cloud Relay 路由及 `X25519` 公钥，通过 `E2EE` 加密通道发送同一条请求，支持超大响应自动分块回传（`RUNTIME_RPC_STAGED_REPLY`）与写操作幂等重放（`--retry-request`）。
- **跨机编排回信（`--on <server>`）**：经持久联邦通道派发远端 `Worker`，任务结算后自动跨机回传唤醒本机 `Coordinator`。

### 3.2 Design Token 四重契约（Visual ABI + `SecuritySurface`）

- **静态防 Slop 锁**：`src/renderer/src/assets/main.css` 定义成对 `surface / foreground` 与 `color-mix()` 派生规则，配合 `@shadcn/lint` 拦截硬编码色值、组件样式魔改与动态类名拼接。
- **内嵌视图视觉协议**：向对话流内 AI 实时生成的 HTML 视图（Visuals）注入标准主题变量与 `--chart-1..5`，内置不动点对比度求解器（`safePluginThemeTokens`）自动剔除低对比度自定义配色。
- **防伪安全表面（`SecuritySurface`）**：高危权限审批弹窗强制挂载宿主独占的 `.plugin-security-chrome` 变量域，防止任何外部主题或注入样式伪装审批按钮。
- **跨端一致性门禁**：通过 `pnpm check:design-tokens` 持续校验桌面端 `main.css` 与移动端 `mobile/src/theme/mobile-theme.ts` 的语义色键对称性。

### 3.3 多 PR 拆单、堆叠式 Diff（Stacked PRs）与 `Decision Gate`

1. **任务 DAG 与决策门禁**：通过 `orchestration task-create --deps`、`worker-start --base-branch <parent-ref>` 拆解多层分支链；遇到关键架构分叉时通过 `orchestration gate-create / gate-resolve` 在 SQLite 事务中显式阻塞/放行下游任务。
2. **栈式 PR 注册与合并**：`src/main/source-control/stacked-hosted-review-creation.ts` 与 `src/main/github/pull-requests/stacks/` 校验父子 PR 基线并支持异步级联合并。
3. **差量门禁基线穿透**：本地 `pnpm check:changed --base=<parent-ref>` 自动向全套子门禁与双向棘轮注入 `ORCA_CODE_QUALITY_BASE`；云端由 `git-pull-request-diff-base.mjs` 从 PR Merge Commit 自动提取父分支 `HEAD^1`，确保每一层堆叠 PR 只校验本层增量。

### 3.4 全周期 AI-SDLC Engineering Harness

- **10 分钟空闲休眠 TS LSP + 内存装箱并行 Typecheck**：`agent-typescript-lsp.mjs` 支持 `tsrs` 加速并在闲置 10 分钟后自动释放内存（防止十余个并发 Agent 撑爆宿主机内存）；并行类型检查按实测峰值堆内存 × 宿主机 75% 预算自动分批防 OOM。
- **~100ms 无头组件截图 MCP**：`fixtures-mcp-server.mjs` 常驻 Vite + 无头 Chromium，支持 Agent 在不启动完整 Electron 应用、不抢占桌面窗口焦点的前提下秒级截图自验明暗双主题 UI。
- **双向棘轮（Two-Way Ratchets）与双宿主物理隔离**：不仅禁止新增违规，修复历史项后未执行 `--prune` 缩减基线同样报错；`check-runtime-electron-ratchet.mjs` 用 `esbuild` 可达图硬性阻断无头服务端和 CLI 传递引入任何 `electron` 依赖。
- **真旧 Tag 同进程双向协议混测**：`tests/e2e/cross-version-wire` 基于 APFS clone / Linux reflink 检出真实历史稳定 Tag，在同一测试进程内联调新旧版本的 E2EE 握手与协议降级。

---

## 4. 快速开始与常用工程命令

```bash
# 1. 安装依赖（要求 Node 24+ 与固定版本 pnpm）
pnpm install --frozen-lockfile

# 2. 日常改完代码后的唯一本地总门禁（含格式化、Lint、1-hop 直接单测、关联棘轮与内容哈希缓存）
pnpm check:changed

# 3. 堆叠式 PR 场景下仅针对父分支做差量门禁
pnpm check:changed --base=<parent-branch>

# 4. 校验跨端 Design Token 与 SecuritySurface 契约
pnpm check:design-tokens

# 5. 重新编译中文内置 Agent Skills（skill-stubs + skill-guides -> skills/ & CLI bundle）
pnpm generate:bundled-skill-guides

# 6. 组件级无头快速截图自验（支持亮/暗双主题）
pnpm fixtures:shot <fixture-id> --theme both
```

完整的 733 模块物理对账清单、64 个 CLI 规格裁决表与静态跨界解耦指南见仓内交互式蓝图：[docs/ade-foundation/ade-foundation-blueprint.html](./docs/ade-foundation/ade-foundation-blueprint.html)。下载或克隆后直接用浏览器打开，即可交互筛选全部 733 个模块与 64 个 CLI 规格。

---

## 5. 开源许可与致谢（License）

本项目遵循 [MIT License](./LICENSE)。底层架构与工程基础设施源自 [Lovecast Inc. / Orca](https://github.com/stablyai/orca)（原始版权声明完整保留于 `LICENSE` 文件中）。
