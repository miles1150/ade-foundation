# `orca-terminal-host`

独立的 Rust 原生 PTY Daemon，在 Orca 进程之外托管持久终端会话，确保运行中的 shell 可跨应用重启、重新加载和升级继续运行。

<a id="what-it-does"></a>

## 功能

- **持久 PTY 托管**：在 macOS、Linux 和 Windows（ConPTY 和 WSL）上启动并管理交互式 shell，让它们独立于 Electron 应用继续运行。
- **无界面 VT 模拟**：为每个会话维护内存中的终端模拟器（`src/emulator.rs`），在重新连接、冷恢复和 `takePendingOutput` 检查点生成精确的 ANSI 和回滚缓冲区快照。
- **通信协议**：通过权限为 `0o600` 的 Unix 域套接字（macOS/Linux）或 Windows 命名管道（`src/endpoint.rs`）使用 Orca 的本地认证 IPC 协议（`src/protocol.rs`、`src/server.rs`）。流采用 `binary-v1` 帧格式（`src/framing.rs`），各客户端的背压队列设有上限。
- **运行中 PTY 的无中断交接（Unix）**：通过 `SCM_RIGHTS`（`src/handover.rs`）在 Daemon 之间转移运行中 PTY 的主端文件描述符和 VT 状态（`Node -> Rust` 或 `Rust -> Rust`）。使用原子暂存和端点重新绑定，使运行中的 shell 及其 PID 跨升级保持不变。
- **长期运行保障**：Unix PTY 采用非阻塞写入（`O_NONBLOCK`），`POLLOUT` 阻塞超时为 2 秒，避免 `Ctrl-S`/XOFF 或收到 `SIGSTOP` 的子进程卡住控制套接字。历史种子传输受 TTL 限制并会淘汰，macOS 在会话退出后调用 `malloc_zone_pressure_relief`。

<a id="rollout--controls"></a>

## 发布方式与开关

- 桌面 Orca 和基于 Node 的服务器在 macOS、Linux、Windows 上默认使用 Node 终端宿主。设置 `ORCA_USE_RUST_DAEMON=1` 可测试 Rust 宿主。独立的 Bun `orcad` 未随附 `node-pty`，因此默认使用 Rust。
- 提供方 Relay 与机器人工具前端的持久化由专用 Node Relay 宿主（`<runtimeDir>/relay`）负责。只在聊天轮次或工具前端需要时启动，纯终端会话无需任何 Node Daemon。
- macOS 打包版将签名二进制暂存到 `rust-daemon-host/<hash>`，由 `launchd` 启动（`AssociatedBundleIdentifiers`、`MaterializeDatalessFiles`、`--login-session-watch`）。Linux AppImage 同样暂存到 `rust-daemon-host/<hash>`，在可持续运行的 `systemd-run --user --scope` 中启动。Windows 暂存在 `$INSTDIR` 之外。
- 启动、交接和回退的结果会发出低基数遥测事件（`rust_native_daemon_launch`）。

<a id="build--test"></a>

## 构建与测试

```bash
# Clippy + unit, fuzz, and integration tests
cargo clippy --manifest-path native/orca-terminal-host/Cargo.toml --all-targets --locked -- -D warnings
cargo test --manifest-path native/orca-terminal-host/Cargo.toml --locked

# Build release binary for Orca
node config/scripts/native-build/build-orca-terminal-host.mjs
```
