<a id="recovery-and-cleanup"></a>

# 恢复与清理

仅在有证据时采取行动。`worker-list --run <run_id> --include-remote` 会列出每个 Worker 的存活状态和 `next`，按其指示操作。

某次尝试失败或停止后，在原 Task 上重试。传入 `--spec` 会新建 Task。重试时须重新指定运行位置：

```text
ORCA orchestration worker-start --task <task_id> --retry-of <dispatch_id> --worktree <placement> --agent <agent>
```

曾在配对服务器上运行的尝试只能在原服务器重试，或在该次 Dispatch 结案后改到本机重试。请参照 `references/placement-and-remote.md` 中的「选择运行机器」决定，也可用该节处理用户此前指定的机器。本机重试或重新启动时使用 `--environment local`，服务器上则使用 `--on <server>`。

`--retry-of` 指向最近一次失败的尝试。只有失败原因发生变化后才重试。若条件未变（例如主机仍不可达），再次启动只会遇到相同错误，直接报告即可。

`worker-stop` 无法证实代理已停止时，退出码为 1，并返回 `stop_unknown`。下一步操作前先查看 `worker-show`。

`orchestration reset` 会删除编排状态。只有用户明确放弃这些状态时才执行。

<a id="user-directed-recovery-after-the-breaker"></a>

## 熔断后按用户指示恢复

同一条 `--retry-of` 链上连续三次启动失败后，Dispatch 熔断，Task 判为失败。Worker 主动报告失败不计入该次数。请报告失败并停止自动重试。即使重启，也严禁新建 Run 或 Task 绕过熔断，或重置计数。

只有用户明确要求重试或重新分配时，所属 Run 的当前 Coordinator 才能重新打开**同一个 Task**。用上面的 `worker-list` 找出所有留存的尝试，再逐个检查：

```text
ORCA orchestration worker-show --dispatch <dispatch_id>
ORCA orchestration worker-read --dispatch <dispatch_id>
```

仅凭没有响应、启动超时或存活状态为 `unverifiable`，无法证实进程已退出，也不能自行停止、放弃、重试或释放资源。

用户明确要求取消尚未结案的尝试（包括启动结果未知的尝试）时，调用 `ORCA orchestration worker-stop --dispatch <dispatch_id>`。受保护的停止操作可以尝试取消归属明确、确认存活的代理，也可以尝试取消身份明确但存活状态不可验证的代理，无需事先确认退出。若操作因身份、控制权或 Keep open 设置遭拒，须按拒绝结果处理。切勿关闭或复用身份不明或由用户持有的进程。仅在确认停止后报告取消成功。遇到 `stop_unknown` 时，查看 `worker-show` 和回执，再报告尚未解决的阻塞。切勿盲目再次停止、重试或重新启动。

用户明确要求放弃时，调用 `ORCA orchestration worker-abandon --dispatch <dispatch_id>`，封存本次分派并结案，同时保留可能仍在使用的资源。该操作不会取消实际运行的工作，也不能证实进程退出，切勿擅自用它代替取消。同一 Runtime 中若已有停止操作在进行，必须等其结束。等 Dispatch 结案后才能重开 Task，切勿复用仍在工作或状态未经证实的上一代理。

启动失败的尝试仍可能持有活跃终端，停止或放弃操作都不会关闭该终端。若要替换启动失败的尝试且其终端允许回收，使用 `ORCA orchestration worker-release --dispatch <dispatch_id>`。遇到 `release_pending` 或 `release_unknown` 时，严格按回执指定的方式恢复，切勿使用 `terminal close`。如已确认某个代理可复用并决定保留它，按其 Dispatch ID 调用 `worker-keep-open`。用户已接管的终端以及状态未经证实的终端均应保留。不带 `--retry-of` 重新启动时，不会清理上一次尝试的终端。

在所属 Run 中重新打开并启动同一个 Task：

```text
ORCA orchestration task-update --id <task_id> --status ready --run <owning_run_id>
ORCA orchestration worker-start --task <task_id> --run <owning_run_id> --worktree <placement> --agent <agent>
```

新一轮尝试从零开始计数。已熔断的 Dispatch 及其失败次数仍保留在历史记录中。即使 Task 已重开，针对该 Dispatch 使用 `--retry-of` 仍会被拒绝。

如果已有代理经确认可复用，且前一项工作已结案，将启动命令换成：

```text
ORCA orchestration worker-start --task <task_id> --run <owning_run_id> --terminal <agent_terminal_handle>
```

工作会在该终端的工作区启动。省略 `--agent`、`--model`、`--effort`，也无需创建 Worktree。有关如何选择执行主机、按 Dispatch 发起后续工作，请参阅[运行位置与远程执行](placement-and-remote.md)。启动独立工作后结束本轮，由 Orca 在需要时唤醒你。按回执中的 `next` 执行。
