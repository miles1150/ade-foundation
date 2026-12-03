<a id="worker-teardown"></a>

# Worker 的结束与清理

Worker 结束工作时有三种不同的状态：**已结案**（本次尝试和 Task 已有结果）、**已结束**（会话进入休眠）和**已销毁**（已确认进程消失）。查看状态时，区分 Task 结果、Dispatch 尝试，以及进程或资源是否仍在使用。没有响应、超时或存活状态为 `unverifiable` 都不足以证明进程退出。Task 结案后，资源仍可能活跃或无法验证。

<a id="settled-attempt-and-task-outcome"></a>

## 已结案：尝试和 Task 已有结果

- `worker_done` 为 Dispatch 和所属 Task 结案。`succeeded` 将两者标为完成，`failed` 将两者标为失败。收到失败报告后，以该结果结案，切勿标为完成。
- 终端 Worker 未报告就退出时，Orca 会将 Dispatch 标为失败并通知 Coordinator。Task 通常回到 `ready`，达到熔断条件时则进入 `failed`。远程 Worker 的停止 Relay 会把报告送回本机。停止操作尚在进行或结果未知时，走单独的处理流程，可能不再发送退出异常通知。
- `exited` 和 `lost` 是 `stopReason` 的取值，`unverifiable` 是对存活状态的判定。`exited` 确认进程已退出。`lost` 可能出现在主动关闭窗格、重启恢复时无法确认进程是退出还是仍在运行（包括没有终端的聊天会话）、启动失败或应用服务器断连等情况下。原代理可能仍在运行，发消息或重试前先查看 `worker-show`。如果存活状态仍是 `unverifiable`，停止自动恢复并报告不确定性，避免启动第二个代理。
- 同一条 `--retry-of` 链上连续三次 Dispatch 失败会触发 `circuit_broken`，Task 判为失败。Worker 主动发出的 `worker_done --outcome failed` 报告不计入该次数。参阅[恢复与清理](recovery-and-cleanup.md)。

<a id="ended-the-session-is-dormant-not-destroyed"></a>

## 已结束：会话进入休眠

- 在支持自动释放的环境中，报告获接收后可安排自动释放。只有代理空闲时才会自动关闭终端，仍在工作或等待输入的代理会保留终端。`--keep-open` 或 `worker-keep-open` 可阻止自动关闭。自动关闭和设置为保留均不影响 Task 的结果。
- 会话关闭后仍保留记录。在本机 Orca 或声明支持 `orchestration.remote-owned-workers.v1` 的配对服务器上，直接调用 `send --to dispatch:<id>`（不加 `--on`），可复用符合条件的活跃代理、重开可恢复的会话，或带着原上下文重新启动。缺少工作区或可重启的代理时，命令会被拒绝。具体结果见回执。
- 旧版配对服务器连接会以 `dispatch_inactive` 拒绝 `send --to dispatch:<id>`。遇到这种拒绝时，用 `worker-start --on <server>` 在该服务器发起新工作。本机已经结案的 Dispatch 也可能返回同一个错误码，此时按拒绝结果指定的下一步操作。

<a id="destroyed-the-process-is-proven-gone"></a>

## 已销毁：已确认进程消失

- `worker-stop` 在确认停止或观察到退出时，为尚未结案的 Worker 结案（仅提供上下文的 `dispatch` 通过 `processAction: none` 封存）。否则，命令退出码为 1，并返回 `stop_unknown`（可能同时返回 `closed_agent_terminal`）。之后观察到进程退出或在重启恢复时，待定的停止操作仍可得到确认。再次操作前先读回执并查看 `worker-show`。
- `worker-release` 清理已结案 Worker 的资源，也可回收启动失败后遗留的、符合条件的活跃终端。`worker-stop` 和 `worker-abandon` 均不会关闭这类终端。释放操作会尊重终端控制权，未关闭时返回 `retained` 或 `already_released`。`release_pending` 的退出码为 0，恢复流程会在盘点资源或重新连接后再试。`release_unknown` 的退出码为 1。此时先查看 `worker-show`，然后在不带 `--retry-request` 的情况下重试，让系统分配新的请求 ID（复用 ID 只会重放原回执）。切勿改用会扩大操作范围的 `terminal close`。
- `worker-abandon` 封存本次分派并结案，同时保留可能仍在使用的资源。它不会对进程或文件系统执行任何操作。同一 Runtime 中已有停止操作在进行时，它会拒绝执行。执行后 Task 可能仍处于阻塞状态。
- 扫描已结案 Worker 时，只有确认进程退出才释放资源。进程仍存活或状态不可验证时，保留其终端。

`ORCA orchestration worker-list --run <run_id> --include-remote` 会分页列出各 Worker 的存活状态（`live`、`exited`、`unverifiable`），以及视情况提供的 `next` 操作。远程覆盖范围取决于能力支持，按输出的下一步操作执行。
