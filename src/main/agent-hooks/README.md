<a id="agent-status-integrations"></a>

# 代理状态集成

Orca 通过两个渠道了解各代理正在做什么。两个渠道都将数据写入钩子服务器的状态存储。

| 渠道                                                                                             | 接入方式                                                                                                                                                           | 上报内容                                                                                      |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| **托管集成**（本目录）                                                                           | 各代理的钩子、插件和扩展向本机回环地址上的钩子服务器发起 POST 请求。安装器见 `installation/managed-agent-hook-registry.ts`，各代理的代码位于 `src/main/<agent>/`。 | 状态、提示词、工具名称及输入、助手回复、提供方会话 ID（用于恢复会话和原生聊天）、模型、子代理 |
| **OSC 7501**（程序状态协议，[规范](https://www.superlogical.com/rex/docs/build/program-status)） | 代理把自身状态写入终端流。Orca 从 PTY 输出读取数据，并响应协议的 `?` 探测。                                                                                        | 状态、阻塞原因 `kind`、一行自由文本（`msg`）、子记录                                          |

**优先级。** 优先采用钩子事件，钩子没有上报时由 OSC 7501 补位，包括以下情况：

- 钩子已关闭。
- 钩子尚未安装，例如新建的 SSH 主机或手动启动的代理。
- 程序完全没有接入托管集成。
- 钩子在某一状态下已两分钟没有上报，而程序已离开该状态。回合结束后本来就不会再有钩子事件，因此只有开始新工作时 OSC 7501 才接管状态。回合结束后上报的审批请求作为附加信息显示。

下一条钩子事件会重新接管窗格状态。规则位于 `server/program-status/hook-precedence.ts`，解析器和映射位于 `src/shared/program-status/`。

**混合上报。** 无论哪个渠道决定该行的状态，程序的 OSC 7501 上报都会通过 `programStatus` 附带展示，包括进度、程序自己的一行消息，以及登录等阻塞原因。该信息只来自 OSC 7501，存放于 `server/program-status/facet-store.ts`，在发布时附加到对应行，不参与状态判定。各界面显示哪些内容，统一由 `src/shared/program-status/presentation.ts` 决定。

<a id="osc-7501-support-matrix"></a>

## OSC 7501 支持矩阵

_最后更新于 2026-11-17。_ 标有「✅ 实测」的条目均在 PTY 中运行过真实 CLI，测试终端按 Orca 的方式响应查询。

**列说明**

- **探测：** 代理是否等待终端响应 `OSC 7501 ; ?` 才发送数据（Orca 会响应）。
- **阻塞原因：** 代理上报哪些 `blocked` 原因，包括 `permission`、`question` 和 `auth`。
- **子记录：** 代理是否将子代理作为子记录上报。

<a id="agents-that-send-osc-7501"></a>

### 已发送 OSC 7501 的代理

| 代理                   | 验证情况                                   | 探测                                             | 状态          | 阻塞原因                 | `msg` 内容                                               | 子记录    | Orca 集成 | OSC 7501 的用途                                        |
| ---------------------- | ------------------------------------------ | ------------------------------------------------ | ------------- | ------------------------ | -------------------------------------------------------- | --------- | --------- | ------------------------------------------------------ |
| Claude Code (`claude`) | ✅ 实测，2.1.302（从 2.1.295 起支持）      | 必须等待响应                                     | 全部 5 种     | 全部 3 种                | 任务摘要、`approve Write: …`、`answer: Q? (A · B)`、错误 | ✅ 子代理 | 钩子      | 兜底。各代理框架中上报最丰富，但没有提示词和会话 ID。¹ |
| Grok (`grok`)          | ✅ 实测，1.0.60（`program_status = auto`） | 必须等待响应（`on` 可强制启用）                  | 全部 5 种     | 有                       | 当前阶段（`Writing command…`）、`Turn complete in 19s.`  | ✅        | 钩子      | 兜底                                                   |
| pi (`pi`)              | ✅ 实测，1.3.0                             | 必须等待响应（`PI_PROGRAM_STATUS=1` 可强制启用） | 全部 5 种     | 全部 3 种                | 会话名称、对话框标题、错误的首行                         | —         | 扩展      | 兜底                                                   |
| oh-my-pi (`omp`)       | ✅ 实测，18.10.3                           | 无需探测，直接发送                               | 全部 5 种     | `permission`、`question` | 仅在 `blocked` 或 `error` 时发送                         | —         | 扩展      | 兜底                                                   |
| Codex (`codex`)        | ✅ 实测，0.163.0                           | 无需探测，直接发送                               | 全部 5 种     | 未上报（0.163）          | 无                                                       | —         | 钩子      | 兜底，只上报状态                                       |
| Kimi Code (`kimi`)     | ✅ 实测，2.6.3（2.5.3 也支持）             | 必须等待响应（`PI_PROGRAM_STATUS=1` 可强制启用） | 5 种中的 3 种 | —                        | 当前回合的提示词                                         | —         | 钩子      | 兜底，以上报值 `app=kimi-code` 标识                    |
| Kiro (`kiro`)          | 据报告 3.1.0 支持（#40567），尚未实测      | —                                                | —             | —                        | —                                                        | —         | 钩子      | 兜底，以上报值 `app=kiro-cli` 标识                     |

<a id="agents-that-dont-send-osc-7501-yet"></a>

### 尚未发送 OSC 7501 的代理

| 代理                                                                     | 检查范围                          | Orca 集成              |
| ------------------------------------------------------------------------ | --------------------------------- | ---------------------- |
| OpenCode (`opencode`、`opencode2`)                                       | 已安装的 v2.0.16 二进制文件及源码 | 插件                   |
| Kilocode (`kilo`)                                                        | 已安装的包及源码                  | —                      |
| Cursor (`cursor`)                                                        | 已安装的 2026.06.02 二进制文件    | 钩子                   |
| Amp、Droid、Hermes、Muse、Devin                                          | 已安装的二进制文件                | 钩子                   |
| Qoder (`qoder`)                                                          | 已安装的 1.1.65 二进制文件        | 钩子                   |
| CodeBuddy (`codebuddy`)                                                  | 已安装的包                        | 钩子                   |
| Jcode (`jcode`)                                                          | 已安装的 0.95.0 二进制文件        | 钩子                   |
| Qwen Code、Freebuff、DeepSeek (`dsh`)                                    | 源码                              | 钩子（qwen-code、dsh） |
| Antigravity、Copilot、Command Code、ZCode、OpenClaude、Mimo、Prime Agent | 未检查                            | 钩子 / 插件 / 扩展     |

¹ Orca 响应探测后，Claude Code 不再在窗口标题中显示 `⠂` 或 `✳` 状态符号。因此，此前读取该符号的逻辑在程序上报期间改为读取程序活动状态，包括标题追踪器（`createAgentStatusTracker` 及主进程中的 `classifyPtyTitleStatus`）和 Escape 中断检查（`ClaudeTerminalInterruptTracker`）。Shell 提示符重新出现或终端重置时，程序活动结束，即使屏幕上还留有 `done` 或 `error` 记录。同一窗格中之后启动的代理会重新按自己的标题判定状态。由于响应探测会改变 Claude 的显示方式，只有远程 Orca 主机声明支持 `terminal.program-status.v1` 时，客户端才会代它响应。

<a id="could-an-agent-drop-its-hook-for-osc-7501"></a>

## 代理能否改用 OSC 7501 并移除钩子？

目前还不能。OSC 7501 没有字段可携带提示词、工具输入、助手回复、模型或提供方会话 ID，而原生聊天、会话恢复、侧栏预览和通知文案都需要这些信息。代理只有在 OSC 7501 输出或其他渠道能提供同等数据后，才能迁移。

<a id="keeping-this-table-current"></a>

## 维护此表

代理发布 OSC 7501 支持或改变上报内容时：

1. 在 PTY 中运行代理，让终端响应 `OSC 7501 ; ?`，并记录上报内容。
2. 如果其 `app` ID 与 Orca 的代理 ID 不同，在 `src/shared/program-status/agent-status-projector.ts` 的 `APP_TO_AGENT_TYPE` 中添加映射（如 `claude-code` → `claude`、`grok-build` → `grok`、`kimi-code` → `kimi`、`kiro-cli` → `kiro`）。否则，钩子优先级规则无法匹配对应行。
3. 更新对应行和上方日期。

<a id="plugin-tool-hooks-agenttoolbefore--after"></a>

## 插件工具钩子（`agent.tool.before` / `.after`）

钩子服务器每收到一条工具事件，会先记录状态，再执行插件的 `agent.tool.before` 和 `.after`（`tool-events/agent-tool-plugin-hooks.ts`）。只有 Claude Code 的 POSIX 脚本会等待响应。它在 PreToolUse 时发送 `X-Orca-Hook-Decision: claude-pre-tool-use-v1`，最多等待 8 秒（Orca 会在 6 秒内响应），并输出 Orca 的 `hookSpecificOutput`（`deny`，或无需审批的 `updatedInput`）或 `{}`。超时、发生错误或 Orca 停止运行时，脚本输出 `{}`，工具调用照常进行。其他脚本都会丢弃响应，因此这些代理的 `agent.tool.before` 只用于观察。

| 代理                                                                                  | Orca 收到的工具事件              | 能否阻止工具调用                             |
| ------------------------------------------------------------------------------------- | -------------------------------- | -------------------------------------------- |
| Claude Code（POSIX）                                                                  | PreToolUse、PostToolUse(Failure) | 能                                           |
| Claude Code（Windows `.cmd`）                                                         | 同上                             | 不能，先输出 `{}`，随后再发事件              |
| OpenClaude、Qoder、Qwen Code、CodeBuddy                                               | 同上，经由 Claude 的脚本         | 不能，尚未验证它们是否遵从 Claude 脚本的输出 |
| Codex、Droid、Devin、Kimi、Muse、ZCode、DSH、Command Code、Copilot、Grok、Antigravity | PreToolUse/PostToolUse           | 不能，响应会被丢弃                           |
| Cursor（preToolUse、beforeShellExecution、…）、Kiro、Jcode（pre_tool，在后台发送）    | 各自定义的事件名                 | 不能                                         |
| Amp、Hermes（插件）                                                                   | tool.call / pre_tool_call        | 不能，发送请求后不等待决策                   |

SSH 和 WSL 上的代理将事件 POST 到各自宿主机上的 Relay，由 Relay 在本地响应并只转发状态，因此暂未接入工具调用钩子。
