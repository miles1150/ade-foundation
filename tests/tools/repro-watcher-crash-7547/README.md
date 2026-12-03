<a id="repro-harness-watchernode-main-process-crash-issue-7547"></a>

# watcher.node 主进程崩溃复现工具（议题 #7547）

这是一套主要面向 Windows 的手动测试工具，用于复现 `@parcel/watcher` 原生崩溃（`watcher.node` 中的 `0xc0000409` 快速失败或 `0xc0000005` 访问冲突，与 macOS #5377 和 Linux #6635 同属一类）。它会刻意让进程崩溃，并对文件系统施加高负载，因此不在 CI 中运行。

所有监听目录和高频操作目录都置于 `os.tmpdir()` 下，仓库目录不参与测试。

<a id="reproduce-the-bug-in-process-watcher-pre-fix-architecture"></a>

## 复现缺陷（修复前在进程内运行监听器）

```
node tests/tools/repro-watcher-crash-7547/run.cjs delete-root 3 15000
```

启动 `child.cjs`，按 `filesystem-watcher.ts` 修复前的方式，在**同一进程**中使用 `@parcel/watcher`。首个参数用于选择场景：

- `delete-root`：订阅类似 Worktree 的目录，反复改动其中的文件，在操作仍进行时删除监听的根目录，再取消订阅。模拟代理写入期间删除 Worktree，在 Windows 上几秒内就会崩溃。
- `unsub-churn`：对仍在反复改动的目录快速循环订阅、取消订阅。也会崩溃，触发条件是 `unsubscribe()` 与正在投递的事件发生竞态（在错误线程上调用 `CancelIo` 后，仍有一个待完成的 `ReadDirectoryChangesW` 操作指向已释放的 `Subscription`）。
- `worker-mix`：多个 worker_threads 共享进程级全局原生 `Watcher`。
- `del-nounsub` / `del-nochurn` / `del-1lane`：用于缩小复现范围的几种变体。只删除目录而不取消订阅不会崩溃，触发点是取消订阅。
- `overflow`、`mixed`。

原生崩溃通过子进程的退出码体现（`0xC0000409` = 3221226505，`0xC0000005` = 3221225477），运行器随即停止。

<a id="verify-the-fix-out-of-process-watcher"></a>

## 验证修复（监听器运行于独立进程）

先构建，确保用于 fork 的入口文件存在，再从仓库根目录运行：

```
npx electron-vite build
node tests/tools/repro-watcher-crash-7547/fixed-child.cjs 15000
```

`fixed-child.cjs` 使用 esbuild 打包实际的 `src/main/ipc/filesystem/watcher-process/parcel-watcher-process.ts` 客户端，通过 fork 启动的 `out/main/parcel-watcher-process-entry.js` 施加同样的 `delete-root` 和 `unsub-churn` 负载。预期结果是崩溃只发生在监听进程，按次数记录，通过重启和重新订阅恢复，并经由 `onInterruption` 报告。最终的健康检查应收到实时事件，退出码应为 0。

退出码含义：0 通过，5 结束时监听器不可用，6 回退到进程内监听（未验证隔离），7 触发监测超时，8 提前退出。
