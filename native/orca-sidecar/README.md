# `orca-sidecar`

独立的 Rust 原生文件系统监听进程（`orca-sidecar watch`）。它合并并过滤文件变更事件，再通过 `stdin` 和 `stdout` 以换行分隔的 JSON 与 Orca 通信。

<a id="what-it-does"></a>

## 功能

- **跨平台原生监听**
  - **macOS**：通过 `notify` 使用 FSEvents，以 O(1) 的 FIFO 环形缓存（`SeenCreatedCache`）滤除编辑时持续附带的 `kFSEventStreamEventFlagItemCreated` 标记，避免误触发重新扫描。
  - **Linux**：直接使用 `inotify`（`src/linux_inotify.rs`），以 `poll(2)` 和 `eventfd` 唤醒，递归注册目录，并在队列溢出后延迟恢复监听。
  - **Windows**：通过 `notify` 使用 `ReadDirectoryChangesW`，取消订阅时妥善释放目录句柄。
- **路径过滤与浅层 `.git` 模式（`src/filter.rs`）**：仅根据路径字符串匹配忽略的目录名、路径和正则表达式，对排除的目录树或受 macOS TCC 保护的目录不调用 `stat()`。支持 `mode: "shallow"` 和 `include` 允许列表，例如 `HEAD`、`index`、`logs/HEAD`、`refs/heads/main`。该模式会自动监听动态创建的祖先目录，并为 `mkdir` 到 `watch` 之间竞态窗口里写入的文件补发事件。
- **事件合并与有界背压（`src/watcher.rs`、`src/protocol.rs`）**：在 50 ms 窗口内合并连续编辑，强制按期限发送，避免因持续写入而无限延后。达到队列上限时，将突发事件合并为 `overflow` 信号并清除积压的过期事件。控制应答始终优先于批量事件。
- **投递健康探针（`src/canary.rs`）**：定期探测操作系统监听器是否投递事件，发送 `delivery-health`（`healthy`、`stalled` 或 `unknown`），便于 Orca 检测并恢复卡住的系统监听流。

<a id="build--test"></a>

## 构建与测试

```bash
# Clippy + unit, fuzz, and integration tests
cargo clippy --manifest-path native/orca-sidecar/Cargo.toml --all-targets --locked -- -D warnings
cargo test --manifest-path native/orca-sidecar/Cargo.toml --locked

# Build release binary for Orca
node config/scripts/native-build/build-orca-sidecar.mjs
```
