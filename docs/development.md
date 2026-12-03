# Orca 开发环境

本文补充 [`CONTRIBUTING.md`](../.github/CONTRIBUTING.md) 中的环境搭建说明。

<a id="prerequisites"></a>

## 前置要求

安装 Node 24、[`package.json`](../package.json) 的 `packageManager` 指定的 pnpm 版本，以及 [`config/.bun-version`](../config/.bun-version) 指定的 Bun 版本。

服务端、其 Worker 和随包依赖以 Node 24 为目标。兼容启动器和 CLI 仍以 Node 18 为目标。启动器先切换到随包附带的 Node 24，再加载服务端代码。WSL 来宾程序和主机发现的最低版本仍为 Node 18。这些主机兼容路径不得使用 Node 24 API 或导入服务端代码。直接运行未打包的服务端需要 Node 24 或更高版本。

`corepack enable` 要求 Corepack 0.34.5 或更高版本（`npm install -g corepack@latest`）。在 Windows 上，Node 位于 `C:\Program Files\nodejs` 时，此命令在非提权 Shell 中会报 `EPERM`，可改用 `npm install -g pnpm@<that version>`。

`pnpm install` 会编译 `node-pty` 等原生模块，因此新机器还需要以下工具。

- **macOS**　Xcode 命令行工具（`xcode-select --install`）。
- **Windows**　Python 3 和安装了「使用 C++ 的桌面开发」工作负荷的 Visual Studio 生成工具。
- **Linux**　C++ 工具链、Python 3、Electron 所需的库及 `xvfb`（未设置 `DISPLAY` 时供 `*.electron.test.ts` 使用）。在 Ubuntu 24.04+ 和 Debian 13+ 上运行下列命令。较旧版本的最后一个包名是 `libasound2`。

  ```bash
  sudo apt-get update && sudo apt-get install -y build-essential python3 xvfb libgtk-3-0 libnss3 libgbm1 libasound2t64
  ```

`mobile/pnpm-lock.yaml` 每次变更后，都重新运行 `pnpm -C mobile install --frozen-lockfile`。

<a id="dev-profiles-and-parallel-instances"></a>

## 开发配置与并行实例

在链接的 Git Worktree 中运行 `pnpm dev` 时，各 Worktree 分别使用独立的开发配置、渲染端口（从 15200 起）和 CDP 端口（从 9333 起），可同时运行。主检出目录使用共用的 `orca-dev` 配置。所选配置和端口会打印在 `ORCA_DEV_INSTANCE` 行中，并写入 `out/dev-instance.json`。

| 选项                                                                    | 作用                                           |
| ----------------------------------------------------------------------- | ---------------------------------------------- |
| `pnpm dev --shared-profile` 或 `ORCA_DEV_PROFILE=shared`                | 使用共用的 `orca-dev` 配置                     |
| `pnpm dev --worktree-profile` 或 `ORCA_DEV_PROFILE=worktree`            | 每个 Worktree 使用单独的配置，主检出目录也如此 |
| `ORCA_DEV_USER_DATA_PATH=<dir>`                                         | 显式指定配置目录                               |
| `REMOTE_DEBUGGING_PORT=<port>`、`ORCA_DEV_RENDERER_PORT=<port>`         | 固定端口                                       |
| `pnpm dev --seed-profile[=<dir>]` 或 `ORCA_DEV_SEED_PROFILE=<dir or 1>` | 首次启动时初始化空配置                         |

移除 Worktree 且没有进程继续使用其配置后，下次运行 `pnpm dev` 可能自动删除该配置及其保存的状态。移除 Worktree 前，请备份所需状态。配置目录可从 `ORCA_DEV_INSTANCE` 或 `out/dev-instance.json` 的 `userData` 字段获取。

初始化会从另一份配置复制项目、工作区、设置、SSH 目标和 Orca 账号会话。默认复制 `orca-dev`，不存在时复制已安装应用的配置。若需维持登录状态，请从 `orca-dev` 初始化，因为开发版本无法解密已安装应用加密的机密数据。

```bash
pnpm dev:seed-profile [--from=<profile dir>] [--to=<profile dir>] [--reset]
pnpm dev:fresh [--keep] [--seed-from[=<profile dir>]]   # temporary profile, removed on exit
```

<a id="installs-and-builds"></a>

## 安装与构建

- 本地安装使用所有 Worktree 共用的 pnpm 全局虚拟存储（`~/pnpm/store`）。不要在用户主目录中保留 `node_modules`，否则会掩盖缺少依赖的问题。在 Shell 中设置 `ORCA_PNPM_GLOBAL_VIRTUAL_STORE=0` 可禁用该存储。
- 跨架构构建前先运行 `pnpm install:release`，包括同时构建 x64 和 arm64 的 `pnpm build:mac`。
- Linux 上的 `pnpm build`、`pnpm build:native` 和打包流程需要运行中的 Docker Daemon，以构建剪贴板辅助程序。原生 Wayland 开发时，先运行 `pnpm build:native`，再运行 `pnpm dev`。参见[剪贴板构建指南](../native/wayland-clipboard/README.md#building-and-testing)。

<a id="troubleshooting"></a>

## 故障排查

- 主进程重新构建缓慢。若无需主进程的 Source Map，在运行 `pnpm dev` 前设置 `ORCA_DEV_MAIN_SOURCEMAPS=0`。
- 开发环境渲染端异常。设置 `ORCA_DEV_BUNDLED=0` 关闭打包式开发模式，并报告问题。
- 测试单独通过，但在其他测试之后失败。在文件中添加 `// @orca-isolated-worker`。设置 `ORCA_VITEST_ISOLATE_EVERY_FILE=1` 可隔离每个文件，以确认是否有泄漏。Windows 始终逐文件隔离，因为跨文件保留的原生扩展会破坏堆内存。
- 类型检查缓慢。受支持的环境中，`pnpm tc` 将增量缓存放在 `.cache/typecheck/`。删除该目录可强制重新检查。
