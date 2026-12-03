---
name: orca-cli
description: >-
  通过 Orca CLI 管理 Worktree、Folder Workspace、终端、仓库、自动化、Worktree 评论和内置浏览器。
  适用于 "$orca-cli"、"Orca worktree"、"child worktree"、"spawn codex/claude in a worktree"、
  "read/wait/send Orca terminal"、"handoff"、"handover"、"give this to another agent"、
  "ask/tell/message another agent"（含配对 Orca 服务器）以及 "Orca browser"。
  在 Orca 中打开、测试、截图或检查本地与外部网页时也使用此技能，用户或项目指定其他浏览器工具时遵从其选择。
  单纯发起 HTTP 或 API 请求（curl、fetch）无须使用。涉及 Orca 状态时优先使用 CLI，
  避免直接使用 git worktree、临时 PTY 或 Computer Use。只有必须操作可见窗口，且 CLI、文件系统或 API 均无法完成时，才用 Computer Use。
---

<a id="orca-cli"></a>

# Orca 命令行工具

此入口文档通过当前会话所用的 Orca 可执行文件加载与其版本匹配的指南。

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
ORCA skills get orca-cli
```

按示例运行 `skills get`，省略 `--json`，因为该参数会把指南压成一行转义文本。如果工具截掉了指南中间的内容，只读取缺失的行即可，无需重新加载全文。其他命令优先使用 `--json`。对于指南未覆盖的命令或参数，请查看所选可执行文件的 `--help`。Orca 忙碌或正在重启时，偶尔会短暂返回 `runtime_unavailable`。等几秒后重试即可。如果要重试会修改状态的命令，先检查它是否已经生效，并复用错误中给出的请求 ID。`ORCA open` 可能把 Orca 窗口置于前台，遮挡用户正在使用的窗口。切勿用它重试失败的命令。只有用户要求打开 Orca，或确认 Orca 已停止运行时才执行它。确认条件为 `ORCA status --json` 返回 `result.app.running: false` 且没有 `result.app.restarting`，或经过约 30 秒的重试后，所有命令（包括 `ORCA status`）仍无法连接。命令返回 `runtime_access_denied` 时，说明连接被沙盒拦截。请提升权限后重新执行该命令，切勿执行 `ORCA open` 或重启 Orca。如果 CLI 不识别 `skills get`，说明更新 Orca 即可恢复指南。此时用 `--help` 进行只读查询，切勿猜测未受支持的命令。
