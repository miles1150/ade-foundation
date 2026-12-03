<a id="messaging-and-gates"></a>

# 消息与决策门

每次先处理完 `check` 返回的整批消息，再执行下一次 `check`。

群组（`@all`、`@idle`、`@codex` 等）会触达当前 Run 中仍在运行的 Worker。`@worktree:<id>` 还会触达该工作区中的 Coordinator。只有确实要同时通知多个接收方时，才使用群组。

要联系已配对服务器上的 Agent，使用 `send --on <server>`。回复从另一台服务器发来的消息无需额外传标志。参见[运行位置与远程执行](placement-and-remote.md)。
