---
name: orchestration
description: >-
  在独立的 Orca Worker Agent 中执行工作并接收结果。用户调用 /orchestration，要求 Orca Worker
  或监督功能（monitor、Task DAG、ask/reply、Decision Gate），或要求把代码修改拆分给多个 Agent、
  Worktree 或分支并行处理时，使用 Orca Worker。需要其他 Agent（例如让 Claude 调用 Codex）或独立
  Orca 工作区时也适用。“Have Codex (or Claude) review this and report back” 表示启动相应的 Orca Worker。
  收到带 Task 和 Dispatch ID 的分派前言时也使用本技能，处理 ask 和 worker_done。除非用户要求 Orca Worker
  或明确指定 Agent，否则工作区内的搜索、阅读和研究由自己的子 Agent 完成，即使它们是并行的。
  移交工作且无需接收结果时（hand off、handover、give this to another agent、another worktree），
  以及控制终端、执行 shell 命令、管理 Worktree、读取或等待终端时，使用 `orca-cli`。
---

<a id="orca-orchestration"></a>

# Orca 编排

如果提示词前言含 Task 和 Dispatch ID，你就是 Worker，按前言执行。要向 Coordinator 提问，运行 `ask` 后结束本轮，Orca 会在收到回答时唤醒你。移交工作且无需接收结果时用 `orca-cli`。汇报推理强度时，从 Dispatch 的 `--effort` 或进程的 argv 获取，不要用数字 `reasoning_effort`。这个数字并非 0–100 的刻度（claude-opus-5-5: low=5, medium=10, high=15, xhigh=40）。

<a id="recipe"></a>

## 操作流程

`ORCA` 代表用于运行 `skills get` 的可执行文件。执行本页各条命令前都要替换。

多行文本用文件工具写入文件，再用 --body-file、--spec-file、git commit -F 或 gh ... --body-file 传入。
切勿使用 heredoc (<<) 或 here-string (<<<)，以免 shell 挂起。
send、reply 或 worker-start 失败时，只按 CLI 输出的步骤恢复，并保持原文件内容。不得擅自重试或改用新 ID。

```text
ORCA orchestration worker-start --environment local --spec "<task>" --worktree current --agent <agent>
```

无论 shell 中的 `ORCA_ENVIRONMENT` 或配对码选中哪里，`--environment local` 都使目标保持为本机的 Orca。在本机启动，以及创建或列出对应 Run 的 Task 和 Worker 时，都带上这个标志（`run-create`、`task-create`、`task-list`、`worker-list`），确保命令到达同一个 Orca 实例。在配对服务器上启动时改用 `--on <server>`。

`<agent>` 是 Orca Agent ID。用户已指定时用指定的 ID。同一执行主机上，如果用户没指定，就选你自己正在运行的 Agent。其他情况，例如不同的 SSH/WSL 主机或 `--on`，先询问用户。`worker-start` 不会检查 CLI 是否已安装，缺少 CLI 会导致 `agent_readiness` 超时。

- 并行启动互不依赖的 Worker，每次约 4 个。这组启动命令返回后，再启动剩余的 Worker。分开的工具调用通常串行执行，因此每组在同一条 shell 命令中启动。POSIX 和 PowerShell 写法见 `references/parallel-start.md`。然后**结束本轮**。即使用户说“完成后汇报”或“做完告诉我”，也先结束本轮，等 Orca 唤醒后再汇报。
- 回执有 `next` 时，按其指示执行。Orca 无待处理事项时，结束本轮。
- `--worktree current` 使用当前工作区。Folder Workspace 项目用 `current` 或已有工作区选择器；`new-child` 和 `new-top-level` 只创建 Git Worktree。如果用户指定或传入了其他现有工作区、工作应在已有进展的工作区继续（例如 `ORCA worktree ps` 中的分支、PR 或任务线，且没有仍在执行的 Worker 可以联系），或 `SOUL.md` 要求这样做，请传入 `--worktree <selector>` 并省略 `--repo`（配对服务器上加 `--on <server>`）。若已有 Worker 在那里运行，给它发消息即可，避免重复启动。不得碰无关的活跃工作区。仅在用户要求、共享工作区会产生冲突，或机器人接到独立的新 Git 代码任务时创建新 Worktree。`--worktree new-child --name <short-name>` 会把它挂在当前工作区下（机器人和多仓库 Folder Workspace 还要传 `--repo <git-repo>`）。没有父工作区时，使用 `--worktree new-top-level --repo id:<repoId> --name <short-name>`（`ORCA repo list --json` 可查到 ID）。如果无需接收结果、用户会在那些聊天中接着工作，则不启动 Worker，为每个工作区执行 `ORCA worktree create --name <name> --no-parent --agent <agent> --prompt "<brief>" --json`，然后结束本轮。
- 如果用户本次或在此 Run 中为项目指定了另一台机器、工作涉及其他项目，或当前工作区没有项目，启动前先选机器。加载 `references/placement-and-remote.md` 中的“选择机器”。否则项目就在当前工作区所属机器上运行，无需检查主机。
- 仅在用户指定模型时加 `--model`。
- `worker-start` 失败时不要重新运行。读取 `failedStage` 并加载 `references/recovery-and-cleanup.md`。
- 用 `ORCA orchestration send --to dispatch:<dispatch_id> --subject "<topic>" --body "<message>"` 联系处于任意状态的 Worker。工作中的 Worker 会在当前轮结束时收到消息。对受支持且忙碌的聊天 Worker（Claude 或 Codex），加 `--interrupt` 可中断当前轮，消息会作为下一轮到达，排在已入队的提示之后。空闲的 Worker 或服务方拒绝中断的情况会收到普通消息，不受支持的 Agent 和终端 Worker 会拒绝 `--interrupt`。已完成或关闭的 Worker 会把消息作为后续 Task 收到并通过 `worker_done` 汇报（Dispatch 后续 Task 不传 `--on`）。查看回执可确认采用了哪种方式。如果旧版配对服务器的挂接模式用 `dispatch_inactive` 拒绝 `send --to dispatch:<id>`，先加载 `references/placement-and-remote.md`，再用 `worker-start --on <server>` 在该服务器上启动新任务。
- 机器人的状态消息不会唤醒接收方。机器人向其他机器人或自己的另一个聊天发送 `--type status` 时，消息会附到 Item 上，供对方读取。要回复正在等你的机器人，使用 `ORCA orchestration reply --id <message_id>`；要让它采取行动，发送 `--type question` 或 `--type handoff`。在机器人等待你答复问题或移交期间（最长 24 小时，或到相应 Item 关闭为止），给它发状态消息会被拒绝。请用回复。先前已经接受的请求仍可继续回复，每次回复都会唤醒提问方。

禁止的操作

- 不要轮询或运行监视脚本。脚本用普通 `check` 会取走消息，你将看不到消息，Orca 也无法用它唤醒你。等待 Orca 唤醒即可。
- 不要通过 Worker 的终端发送指令或读输出。聊天 Worker 可能没有终端。用 `send` 发送指令，用 `ORCA orchestration worker-read --dispatch <dispatch_id>` 读取近期输出；两条命令适用于所有 Worker。
- 不要自行检出仓库，让 `worker-start` 创建 Worker 的工作区。

<a id="when-orca-wakes-you"></a>

## Orca 唤醒之后

- 在聊天中，每条消息会作为完整消息单独到达，按内容处理。唤醒消息如果给出 `check` 命令（终端中，或消息太长无法放进一条聊天消息），就执行该命令。如果能从 Task 或用户指示中确定答案，用 `ORCA orchestration reply --id <message_id> --body "<answer>"` 回复 `question`，否则先问用户。
- 带有 `stopReason` 的 `escalation` 表示 Worker 未发送 `worker_done` 就停止。收到 `lost` 时先检查 `worker-show`，原 Agent 可能仍在运行。如果存活状态是 `unverifiable`，不得发送消息或重试，应报告不确定性。收到 `exited` 时，进程已确认退出。按需执行停止，再重试或告知用户。其余停止原因可用 `send` 调整 Worker 的工作，或停止后重试，也可告知用户。
- `worker_done` 会结案对应的 Task。报告为失败的 Task 不可标记为已完成。
- 所有 Worker 结案后，按 Task 向用户报告结果、证据和仍未解决的阻塞项。
- 如果忘了处理到哪里，`ORCA orchestration inbox --terminal run:<run_id> --limit 50` 可以显示 `check` 已经处理过的消息。

已完成的 Worker 会自动关闭。如果 `worker-list` 给某个 Worker 指明了 `next`，按指示处理。配置为保持打开的 Worker（包括新工作区里的 Worker）会留给用户。Worker 关闭时，也会关闭启动过程打开的设置终端和初始标签页，以及它创建时未加 `--keep-open` 的终端。旧版本或旧配对主机启动的 Worker 没有这些启动终端和标签页。设置失败的会继续打开。需要再次联系已关闭的 Worker 时，`send` 会重新打开它。如果用户会在 Worker 汇报后继续用它的聊天，想查看进展或与之交谈，在当前工作区用 `--keep-open` 启动。要保留已经启动的 Worker，执行 `ORCA orchestration worker-keep-open --dispatch <dispatch_id>`。

<a id="task-spec"></a>

## Task 说明

每份说明都应自包含，写明目标、要做的修改、约束、Worker 可改的范围、证明完成所需的证据以及交付物。只要 Worker 能完成任务，运行命令或检查失败也应当作为结果汇报，并以 succeeded 结案。成功结案会解除对后续 Task 的阻塞，即使报告中列出问题。如果后续 Task 只有在结果良好时才能启动，读取报告后自行启动，不要把这项 Task 配成依赖。修正工作交回给 Worker，除非用户明确把它交给你。

如果用户指定了运行机器（包括“这里”），或按“选择机器”一节定了位置，新 Task 的说明以单独一行收尾，可以在引号中换行，也可以作为 `--spec-file` 的最后一行。

```text
--spec "<task>
Placement: <machine name> (<kind> <id>), <reason>."
```

本机的写法是 `this machine (local)`，理由可以写 `the user named it`。

获取本指南一次即可。汇总 Worker 提供的证据，只有证据缺失或相互矛盾时才重新检查。

<a id="safety"></a>

## 安全

无消息、超时或存活状态是 `unverifiable`，都不能单独证明 Worker 已退出，也不能作为自主恢复的依据。用户明确取消或任务分派被放弃时，加载 `references/recovery-and-cleanup.md`。请求带保护的停止操作或隔离该分派，仍不能证明 Agent 已停止。

<a id="references"></a>

## 参考

`ORCA skills get orchestration --reference references/<file>.md`

| 使用场景                                          | 参考                                 |
| ------------------------------------------------- | ------------------------------------ |
| Task 依赖图、多个 Run                             | `references/coordinator-loop.md`     |
| 其他项目或机器、子 Worktree、SSH、WSL、配对服务器 | `references/placement-and-remote.md` |
| 群组消息                                          | `references/messaging-and-gates.md`  |
| Worker 失败或状态未知；重试、停止、重置           | `references/recovery-and-cleanup.md` |
| Worker 的终止流程：结案、结束、销毁               | `references/worker-teardown.md`      |
| 同时启动多个互不依赖的 Worker                     | `references/parallel-start.md`       |
| 自定义 argv 或终端布局                            | `references/low-level-topology.md`   |
