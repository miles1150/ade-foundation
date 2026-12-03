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

此入口文档通过当前会话所用的 Orca 可执行文件加载与其版本匹配的指南。

用户要求使用 Orca 编排时，切勿用 Orca 以外的子代理工具替代。

<a id="resolve-the-cli-for-this-session"></a>

## 确定本会话使用的 CLI

选定可执行文件后，后续命令都用同一个：

- 如果设置了环境变量 `ORCA_CLI_COMMAND`，使用它的值。Orca 启动 WSL 终端或代理聊天等会话时，如果已知对应的可执行文件，就会导出该变量。
- 否则，如果在开发检出目录中，且会话设置了 `ORCA_DEV_REPO_ROOT`，用 `orca-dev`。
- 否则，如果在 Linux 上且当前终端不由 Orca 管理，用 `orca-ide`。在 Orca 管理范围之外，直接执行 `orca` 通常会调用 GNOME 的 Orca 屏幕阅读器（`/usr/bin/orca`），导致机器朗读，因此切勿直接执行。
- 其他情况用 `orca`。

下文以 `ORCA` 指代你选定的可执行文件。运行前直接替换这个占位符，无需创建 shell 变量，也不要原样运行 `ORCA`。POSIX shell、PowerShell 和 cmd.exe 均适用。

如果选定的可执行文件无法运行，报告原始错误并停止。切勿尝试其他可执行文件，以免在不知情的情况下操作不同版本的 Orca。Windows 上有一种例外：如果设置了 `ORCA_CLI_COMMAND` 或 `ORCA_TERMINAL_HANDLE`（表明 Orca 提供了可执行文件），且受沙盒限制的 shell 因无法读取 Orca 的安装目录而报找不到命令或访问被拒绝，请先在提升权限后重试该命令，后续 Orca 命令也使用提升后的权限。若仍无法运行，再报告错误并停止。

<a id="load-the-version-matched-guide-before-running-orca-commands"></a>

## 执行 Orca 命令前加载对应版本的指南

```text
ORCA skills get orchestration
```

此命令输出精简版指南，版本与后续命令实际使用的二进制文件一致。指南涵盖本机 Coordinator 的日常流程和受派 Worker 的职责。遇到需要按条件判断才能操作的场景，例如选择远程运行位置、释放结果不明时的恢复，或工作涉及更复杂的任务依赖图时，只加载对应章节指定的参考文档。执行 `ORCA skills get orchestration --reference references/<file>.md`，可用 `--references` 列出参考文档。如果二进制文件不接受 `--reference`，则运行 `ORCA skills get orchestration --full`，读完指定的内置参考文档后再操作。

对于指南未覆盖的命令或参数，请查看所选可执行文件的 `--help`。Orca 忙碌或正在重启时，偶尔会短暂返回 `runtime_unavailable`。等几秒后重试即可。如果要重试会修改状态的命令，先检查它是否已经生效，并复用错误中给出的请求 ID。`ORCA open` 可能把 Orca 窗口置于前台，遮挡用户正在使用的窗口。切勿用它重试失败的命令。只有用户要求打开 Orca，或确认 Orca 已停止运行时才执行它。确认条件为 `ORCA status --json` 返回 `result.app.running: false` 且没有 `result.app.restarting`，或经过约 30 秒的重试后，所有命令（包括 `ORCA status`）仍无法连接。命令返回 `runtime_access_denied` 时，说明连接被沙盒拦截。请提升权限后重新执行该命令，切勿执行 `ORCA open` 或重启 Orca。如果 CLI 不识别 `skills get`，说明更新 Orca 即可恢复指南。此时用 `--help` 进行只读查询，切勿猜测未受支持的命令。
