<a id="live-remote-freeze-repros"></a>

# 复现在线远程环境卡顿

用于复现大型配对远程环境中批量打开会话或重连时卡顿的两套工具：

| 工具                                   | 场景模拟方式                                                         | 用途                                 |
| -------------------------------------- | -------------------------------------------------------------------- | ------------------------------------ |
| **真实场景**（复现用户经历时优先选用） | 空闲时累积大量输出 → 模拟唤醒或重连后的刷新 → 以人工操作节奏打开会话 | 模拟隔夜闲置、返回操作和重启后的场景 |
| **批量并行**（放大压力）               | 并发执行 `terminal switch`                                           | 触发严重卡顿，测量负载上限           |

<a id="prerequisites"></a>

## 前置条件

1. **桌面端 Orca 正在运行**（`orca status --json`）。
2. 有一个**大型配对远程环境**，包含大量 Worktree 和代理终端。实验室环境通常有约 60 个 Worktree 和 100 个以上的终端。
3. 已检出包含这些脚本的仓库。

```bash
orca environment list --json
orca worktree list --environment <name> --json | head
orca terminal list --environment <name> --json | head
```

---

<a id="a-realistic-repro-preferred"></a>

## A. 真实场景复现（优先选用）

用户离开期间远程代理持续输出。用户回来后逐个打开会话，也可以先模拟唤醒或重连后的刷新。

```bash
# Idle + human-paced open
ORCA_FREEZE_ENV=paired-remote \
ORCA_FREEZE_SCENARIO=idle-backlog-open \
ORCA_FREEZE_CREATE=8 \
ORCA_FREEZE_IDLE_MS=45000 \
ORCA_FREEZE_OPEN_COUNT=24 \
pnpm run repro:live-remote-realistic-freeze

# Wake-like: idle + reconnect metadata storm + open  ← hard freeze in lab
ORCA_FREEZE_ENV=paired-remote \
ORCA_FREEZE_SCENARIO=idle-backlog-reconnect-open \
ORCA_FREEZE_CREATE=10 \
ORCA_FREEZE_IDLE_MS=60000 \
ORCA_FREEZE_OPEN_COUNT=40 \
pnpm run repro:live-remote-realistic-freeze

# Restart-proxy: idle + orca open + refresh storm + open (does not kill desktop)
ORCA_FREEZE_ENV=paired-remote \
ORCA_FREEZE_SCENARIO=restart-proxy \
ORCA_FREEZE_CREATE=0 \
ORCA_FREEZE_IDLE_MS=20000 \
ORCA_FREEZE_OPEN_COUNT=30 \
pnpm run repro:live-remote-realistic-freeze
```

也可以运行 `node config/scripts/diagnostics/remote-freeze/live-remote-realistic-freeze-repro.mjs`。

<a id="scenarios"></a>

### 场景

| `ORCA_FREEZE_SCENARIO`        | 模拟行为                                                                                |
| ----------------------------- | --------------------------------------------------------------------------------------- |
| `idle-backlog-open`           | 用户离开时代理继续输出，用户回来后打开会话                                              |
| `idle-backlog-reconnect-open` | 在上述场景中并行刷新状态、Worktree 和终端信息，模拟唤醒或重连时客户端请求集中到达       |
| `restart-proxy`               | `orca open`、集中刷新并打开会话，模拟重启后重新发现会话，无须终止进程                   |
| `lockup-storm`                | 空闲期间大量输出，随后重连并**并发**打开多个会话，同时持续用 **`orca status` 监测**响应 |

<a id="realistic-knobs"></a>

### 真实场景参数

| 变量                              | 默认值              | 含义                                                     |
| --------------------------------- | ------------------- | -------------------------------------------------------- |
| `ORCA_FREEZE_ENV`                 | `paired-remote`     | 配对远程环境的名称                                       |
| `ORCA_FREEZE_SCENARIO`            | `idle-backlog-open` | 见上表                                                   |
| `ORCA_FREEZE_CREATE`              | `0`                 | 新建持续产生大量输出的终端数。须显式传入正数才会改动环境 |
| `ORCA_FREEZE_IDLE_MS`             | `45000`             | 模拟用户离开、终端持续输出的时长                         |
| `ORCA_FREEZE_OPEN_COUNT`          | `20`                | 用户回来后打开的会话数                                   |
| `ORCA_FREEZE_PACE_MS`             | `250`               | 相邻两次打开之间的基础间隔，模拟手动操作                 |
| `ORCA_FREEZE_PACE_JITTER_MS`      | `150`               | 随机附加延迟                                             |
| `ORCA_FREEZE_SOFT_MS` / `HARD_MS` | 2000 / 5000         | 轻度与严重卡顿的阈值                                     |

<a id="lab-results-2026-07-31-client-14163--remote-14163-rc0"></a>

### 实验室结果（2026-07-31，客户端 1.4.163 / 远程端 1.4.163-rc.0）

| 场景                                           | 新建终端数 | 空闲时长 | 打开会话数          | 峰值                                                    | 检测结果                                                                  |
| ---------------------------------------------- | ---------- | -------- | ------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------- |
| idle-backlog-open                              | 6          | 45 秒    | 24                  | 单次最长 **1.7 秒**                                     | 未达轻度卡顿阈值                                                          |
| **idle-backlog-reconnect-open**                | 10         | 60 秒    | 40                  | 单次最长 **11.0 秒**，重连刷新 **3.6 秒**               | **严重卡顿，已恢复**                                                      |
| **restart-proxy**                              | 0          | 20 秒    | 30                  | 单次最长 **11.2 秒**                                    | **严重卡顿，已恢复**                                                      |
| **lockup-storm**（并行打开会话，刷新请求重叠） | 12–16      | 45–60 秒 | 64–80，并发度 20–32 | 各批次 **27–35 秒**，部分报 `Terminal reveal timed out` | **严重卡顿，部分终端显示超时；应用仍可在约 150 毫秒内响应 `orca status`** |

<a id="full-app-forever-freeze"></a>

### 整个应用会永久卡死吗？

CLI 驱动的逐级加压测试中，**未观察到**整个应用永久卡死。测试在集中请求期间也持续检查状态。

最近一次带状态监测的 lockup-storm（2026-07-31）：

| 字段                                  | 值                                            |
| ------------------------------------- | --------------------------------------------- |
| `foreverUiLockupObserved`             | **false**                                     |
| 集中请求期间的状态采样                | **95** 次，最长 **约 631 毫秒**，**0 次挂起** |
| 打开操作或批次峰值                    | **约 34 秒**（严重卡顿，已恢复）              |
| `Terminal reveal timed out`           | 有，发生在并发打开时                          |
| 请求集中到达之后的 `orca status` 响应 | **约 113 毫秒**                               |
| 是否需要强制退出                      | **否**                                        |

工具判定整个应用卡死的条件是：在连续 **至少 30 秒**的观察窗口中，`orca status` 挂起、失败，或一直慢到至少 15 秒才有响应（`evaluateFullAppFreeze` / `foreverUiLockupObserved`）。CLI 启动失败会报告为测试基础设施错误。

已复现持续数秒乃至数十秒的严重卡顿，以及终端偶发无法显示（Flaky）。尚未复现 UI 一直无响应，直到强制退出的情况。后者可能需要**真实的操作系统休眠与唤醒**、**渲染端 React #185**，或卡在一条与状态 RPC 不共用的路径上。

| 退出码 | 含义                                                                                  |
| ------ | ------------------------------------------------------------------------------------- |
| 0      | 无卡顿                                                                                |
| 1      | 轻度卡顿（≥2 秒，已恢复）                                                             |
| 2      | 严重卡顿（≥5 秒，**已恢复**）                                                         |
| 4      | 命中 `permanentLockup` 启发式判定（依据超时或失败率，另查 `foreverUiLockupObserved`） |
| 5      | **整个应用永久卡死**（状态异常持续达到判定窗口）                                      |
| 3      | 测试工具错误                                                                          |

```bash
# Full-app freeze attempt (watchdog on)
ORCA_FREEZE_ENV=paired-remote ORCA_FREEZE_SCENARIO=lockup-storm \
  ORCA_FREEZE_CREATE=12 ORCA_FREEZE_IDLE_MS=30000 ORCA_FREEZE_OPEN_COUNT=80 \
  ORCA_FREEZE_STORM_PARALLEL=28 ORCA_FREEZE_FOREVER_WINDOW_MS=30000 \
  pnpm run repro:live-remote-realistic-freeze
# Expect exit 2 (recovered hard) unless foreverUiLockupObserved becomes true
```

**结果解读。** 空闲后只按顺序打开会话，耗时保持在 2 秒以内。模拟唤醒或重连刷新后再打开，或并发打开多个会话时，会出现**可恢复的严重卡顿**。仅用 CLI 能施加的操作，尚未证实应用会永久卡死。

报告位于 `test-results/freeze-repro/live-realistic-freeze-<env>-<scenario>.json`。

---

<a id="b-stress-amp-bulk-parallel"></a>

## B. 压力放大（批量并行）

人为增加并发，适合测量负载上限或在 CI 中进行压力测试。

```bash
ORCA_FREEZE_ENV=paired-remote \
ORCA_FREEZE_CREATE=0 \
ORCA_FREEZE_SWITCH_PASSES=3 \
ORCA_FREEZE_PARALLEL=16 \
pnpm run repro:live-remote-bulk-open-freeze
```

实验室结果：顺序打开时出现约 3.3–3.9 秒的轻度卡顿，**并发度为 16 时出现约 20 秒的严重卡顿**。

---

<a id="exit-codes-both-harnesses"></a>

## 退出码（两套工具通用）

| 退出码 | 含义                        |
| ------ | --------------------------- |
| 0      | 未达到卡顿阈值              |
| 1      | 轻度卡顿（峰值 ≥ 2 秒）     |
| 2      | **严重卡顿（峰值 ≥ 5 秒）** |
| 3      | 测试工具失败                |

---

<a id="product-fix-concurrent-host-focus-storms"></a>

## 产品修复（集中并发切换宿主机焦点）

宿主机焦点操作必须独占执行。现在通过代次跟踪，合并并发请求，按最新请求决定导航：

| 层       | 模块                                                                             |
| -------- | -------------------------------------------------------------------------------- |
| Runtime  | `OrcaRuntimeService.focusTerminal` 调用 `TerminalFocusNavigationCoalescer`       |
| 接口约定 | `RuntimeTerminalFocus.navigated?: boolean`，被后续请求取代或跳过导航时为 `false` |

**覆盖范围**为并发 `terminal.focus` 或批量切换请求集中到达的场景。顺序操作时的轻度卡顿，以及重连或唤醒时涌入的大量元数据请求仍需处理。这类场景还需要降低激活成本并限制扫描范围。

<a id="files"></a>

## 文件

| 路径                                                                                | 用途                          |
| ----------------------------------------------------------------------------------- | ----------------------------- |
| `config/scripts/diagnostics/remote-freeze/live-remote-realistic-freeze-repro.mjs`   | 真实场景复现工具              |
| `config/scripts/diagnostics/remote-freeze/live-remote-bulk-open-freeze-repro.mjs`   | 并行压力测试工具              |
| `config/scripts/diagnostics/remote-freeze/live-remote-freeze-rpc.mjs`               | 有执行限制的跨平台 CLI 运行器 |
| `config/scripts/diagnostics/remote-freeze/live-remote-bulk-open-freeze-metrics.mjs` | 共用阈值和句柄提取            |
| `src/main/runtime/terminal/focus/terminal-focus-navigation-coalescer.ts`            | 宿主机焦点请求合并与单次执行  |
| `pnpm run repro:live-remote-realistic-freeze`                                       | 包脚本入口                    |
| `pnpm run repro:live-remote-bulk-open-freeze`                                       | 包脚本入口                    |

---

<a id="safety"></a>

## 安全事项

- 两套工具默认使用 `ORCA_FREEZE_CREATE=0`。设为正数会在远程环境创建持续存在且大量输出的终端，只能在可清理的隔离目标上使用。
- `restart-proxy` 仅执行 `orca open` 和刷新相关的 RPC，**不会**终止 Orca。
- 如果 UI 完全卡死，手动采集样本：`sample Orca 5 -file ~/Desktop/orca-freeze-sample.txt`。

脚本优先使用 `ORCA_CLI_COMMAND`。若未设置，开发 Runtime 用 `orca-dev`，Linux 用 `orca-ide`，其他环境用 `orca`。

第一个示例的 PowerShell 写法：

```powershell
$env:ORCA_FREEZE_ENV = 'paired-remote'
$env:ORCA_FREEZE_SCENARIO = 'idle-backlog-open'
$env:ORCA_FREEZE_CREATE = '8'
$env:ORCA_FREEZE_IDLE_MS = '45000'
$env:ORCA_FREEZE_OPEN_COUNT = '24'
pnpm run repro:live-remote-realistic-freeze
```
