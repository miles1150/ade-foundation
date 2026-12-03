<a id="win-update-e2e--packaged-nsis-update-proof-harness"></a>

# win-update-e2e — 验证打包版的 NSIS 更新

**仅支持 Windows。** 提供两个 Orca Windows 安装包（版本 N 和 N+1）后，工具会执行一次真实的静默更新，用机器可校验的断言验证更新前后终端 **Daemon** 和其托管**会话**的状态，并检查是否有控制台或终端窗口闪现。

> **配套工具。** [`tests/tools/win-crash-survival-e2e`](../win-crash-survival-e2e/README.md) 验证主进程**崩溃**后 Daemon 是否存活（GitHub #7742）。它复用本目录的共享模块，包括应用驱动、Daemon 查找、PowerShell 运行器、平台检查和表格渲染。

仅检查源码无法确定 Windows 中已安装的应用更新时会如何影响运行中的终端。此测试工具对打包产物使用独立探针进行验证：

- **通过枚举窗口并核对归属和标记来判断窗口是否可见。** conhost 的命令行无法提供这一证据。原生枚举代码见 `window-enum.ps1`。
- **通过实际执行命令来验证交互。** 工具输入命令并写入标记**文件**，随后检查文件。即使命令运行成功并返回正确输出，只要发生窗口闪现，独立的窗口监测仍会发现。
- **按命令行标记识别 Daemon。** 通过 `ELECTRON_RUN_AS_NODE` 运行时，Daemon 的进程映像是 `Orca.exe`，迁移后的宿主可能是另一名称的二进制文件副本，因此不能按 exe 名称查找。见 `daemon-processes.mjs`。
- **每次运行都使用独立的 userData 目录**，确保其 Daemon 的套接字和令牌路径唯一，不与开发机或 CI 运行器上的其他 Daemon 冲突。

<a id="usage"></a>

## 用法

```
pnpm win-update-e2e --from <setup.exe> --to <setup.exe> --expect <profile>
# or download release assets via gh (one call each):
pnpm win-update-e2e --from-release v1.4.124-rc.9 --to-release v1.4.125-rc.1 --expect cold-restore
```

也可以直接运行 `node tests/tools/win-update-e2e/run.mjs --from ... --to ... --expect ...`。

<a id="flags"></a>

### 参数

| 参数                                          | 含义                                                          |
| --------------------------------------------- | ------------------------------------------------------------- |
| `--from <path>` / `--to <path>`               | 基础版本 N 和更新版本 N+1 对应的本地 `orca-windows-setup.exe` |
| `--from-release <tag>` / `--to-release <tag>` | 用 `gh` 从指定 GitHub 发行版标签下载安装包                    |
| `--expect cold-restore \| survival`           | 必填，选择断言方案                                            |
| `--install-dir <path>`                        | 隔离安装模式（见下文），安装到 `<path>`                       |
| `--asset-pattern <glob>`                      | gh 下载资源的通配模式，默认 `*windows-setup.exe`              |
| `--soak-seconds <n>`                          | 重启后继续监测窗口的时长，默认 `180` 秒                       |
| `--keep-install`                              | 调试时跳过清理或卸载，隔离安装模式忽略此参数                  |

<a id="profiles"></a>

### 断言方案

- **`cold-restore`**：安装器按路径清理进程时会终止安装目录内的 Daemon。预期旧 Daemon PID 已**退出**，有一个**新** Daemon 在运行，新建终端能够交互，且没有出现任何意外的控制台或终端窗口。
- **`survival`**：更新前后 Daemon PID **不变**，标记进程**仍存活**，更新前的会话仍可交互（能回显输入、能用 Ctrl+C 中断），且没有出现任何意外窗口。

根据被测的基础版本和更新版本组合选择对应方案，例如 `--expect survival`。

<a id="safety"></a>

## 安全事项

此工具会安装、覆盖并可能卸载实际应用。以下检查用于保护开发机，对没有既有安装的 CI 或虚拟机不产生影响：

- **已有应用进程运行时直接拒绝。** 如果已有 Orca 应用进程正在运行（Daemon 除外），工具会中止并输出相关 PID。工具绝不会终止由其他方式启动的进程。
- **已有安装且未传 `--allow-existing-install` 时拒绝执行。** 如果 `%LOCALAPPDATA%\Programs` 下已有 Orca，依次安装 N 和 N+1 会静默覆盖原有构建，最后留下 `--to` 版本，因此默认拒绝执行。明确接受覆盖时，可传入 `--allow-existing-install`。
- **已注册按用户安装时，直接拒绝 `--install-dir`。** 具体见[隔离安装模式](#isolated-install-mode)。

清理时由安装归属决定是否卸载：

- **此前没有安装**，则安装完全归此工具所有。除非指定 `--keep-install`，清理时会静默卸载。
- **使用了 `--allow-existing-install`**，说明安装在测试前就已存在。清理时保留测试留下的安装，并醒目提示机器上目前是 `--to` 版本，先前构建没有恢复。

<a id="isolated-install-mode"></a>

## 隔离安装模式

在空白的 CI 环境或虚拟机上，工具默认安装到该用户的常规路径（`%LOCALAPPDATA%\Programs\Orca`）。在**隔离模式**下（`--install-dir <path>`），则安装到独立目录。

**隔离模式不能保护实际安装。** 单击安装模式的安装器在安装到 `/D` 指定目录前，会先卸载 HKCU 中注册的按用户安装版本。在开发机上，这会删除实际使用的 Orca 并停止正在运行的应用。因此，预检发现已注册的卸载程序目标不在 `--install-dir` 中时会拒绝使用隔离模式。预检读取的注册表值与 `node_modules/app-builder-lib/templates/nsis/include/installUtil.nsh` 中的 `uninstallOldVersion` 使用的相同。注册表读取失败时也会拒绝。预检不检查卸载程序是否仍存在，所以残留的注册项也会导致拒绝，直到手动删除对应的 HKCU 键。请在 CI 运行器或虚拟机上执行。

**`/D` 的工作方式。** electron-builder 的 NSIS 支持用标准参数 `/D=<path>` 覆盖安装_目录_（见 `node_modules/app-builder-lib/templates/nsis/multiUser.nsh`）。`/D` 必须是**最后一个**参数且**不能加引号**，因此必须提供**不含空格**的绝对路径，由 `validateInstallDir` 验证。安装器的进程清理只匹配其自身 `$INSTDIR` 下的进程，但上述卸载已注册安装的逻辑仍会找到该安装。

**为何需要备份和还原注册表与快捷方式。** `/D` 只改变_文件_的安装位置。无论是否使用 `/D`，安装器都会像实际安装一样，在**同一组按用户写入的 HKCU 键**下写入 `InstallLocation` 和卸载项（`HKCU\Software\<APP_GUID>`、`HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\<key>`，实现见 `node_modules/app-builder-lib/templates/nsis/include/installer.nsh`），并重写开始菜单和桌面上的快捷方式。如果不还原，这些条目会继续指向测试目录。由于预检拒绝目标在 `--install-dir` 之外的注册项，备份实际覆盖的是前次运行留下的测试安装。隔离模式的流程如下：

1. 安装前**备份**共享状态（`registry-shortcut-backup.mjs`）。用 `reg export` 将每个现有键导出到 `.reg` 文件，复制 Orca 的 `*.lnk` 快捷方式，并记录清单，列明原有的键、快捷方式和运行前的 `InstallLocation`。
2. 在隔离目录中完整执行安装、更新及断言验证。
3. 清理时**始终还原**，备份完成后的操作均包在 `try/finally` 中。通过 `reg import` 还原原有键，通过 `reg delete` 删除测试新建的键，还原原有快捷方式并删除测试新建的快捷方式，再**重新读取 `InstallLocation` 并验证**与备份一致。不一致时会醒目输出可手动恢复的完整 `reg import` 命令。隔离模式清理时**始终**卸载工具自己安装的测试版本，若目录已为空则一并删除。`--keep-install` 会被忽略。

**剩余风险。** 备份与还原覆盖 `InstallLocation`、卸载项和 Orca 快捷方式，即影响后续更新和用户可见启动入口的状态。工具全程使用隔离的 `userData`，因此不会写入或备份实际安装 `userData` 内的自动更新状态文件。若清理中途断电，无法当场还原。可用有效的 `--install-dir` 重跑，使还原流程完成，或手动执行已输出的 `reg import`。`.reg` 备份会保留在本轮的临时目录中，直到清理成功后移除。

**示例**

```
pnpm win-update-e2e \
  --from-release v1.4.124-rc.9 --to-release v1.4.125-rc.1 \
  --expect cold-restore --install-dir C:\OrcaE2E
```

只读地列出隔离模式会在当前机器上备份的项目：

```
node tests/tools/win-update-e2e/registry-shortcut-backup.mjs
```

<a id="what-it-does"></a>

## 测试流程

1. **预检。** 确认平台为 win32，如以提升权限运行则警告。若发现不是由本工具启动的 Orca 应用进程（Daemon 除外），则打印该进程并中止，工具不会终止用户进程。指定 `--install-dir` 时，发现目录之外还有已注册的按用户安装也会拒绝。记录当前可见顶层窗口集合，作为 Baseline。
2. **静默安装 N**（`<setup.exe> /S`），并找到 `Orca.exe`。
3. **启动**已安装的应用（Playwright `_electron`，使用隔离的 userData），创建至少两个终端。其中一个运行用于**标记**会话的 `powershell` 循环，设置唯一的窗口标题标记、记录自身 PID，并定期更新心跳文件。
4. **记录** Daemon PID（依靠限定范围的 PID 文件和活跃进程扫描）、标记进程 PID 以及会话标签页 ID。
5. 正常**关闭**应用，验证已脱离父进程的 Daemon 仍然存活。
6. **开始监测窗口。** 在后台用 PowerShell 循环每 500 毫秒枚举可见顶层窗口，与 Baseline 比较，在更新和观察期间将每个新窗口及其标题变化记录到 JSONL 日志。
7. **静默安装 N+1**，完成更新。
8. **重新启动**应用。
9. 根据选定方案进行**断言**，打印标有 PASS、FAIL 或 INFO 的证据表格。
10. **清理**（除非设置 `--keep-install`）。关闭应用，只终止工具创建的进程，再静默卸载。

所有非提示性断言均通过时，退出码为 `0`。断言失败时为 `1`，CLI 用法错误时为 `2`。

<a id="standalone-instrument-self-tests-no-installers-needed"></a>

## 单独对探针运行自检（无需安装包）

每个探针模块都可独立运行，便于验证测试工具自身的测量逻辑：

```
# Opens a real transient console window and asserts the watch catches it:
node tests/tools/win-update-e2e/window-watch.mjs --selftest

# Read-only: list daemon processes + PID files on this machine:
node tests/tools/win-update-e2e/daemon-processes.mjs [--user-data <dir>] [--scope <substr>]

# Emit the current visible-window snapshot as JSON:
powershell -File tests/tools/win-update-e2e/window-enum.ps1
```

<a id="files"></a>

## 文件

| 文件                           | 职责                                                                   |
| ------------------------------ | ---------------------------------------------------------------------- |
| `run.mjs`                      | 启动编排流程，提供 CLI 入口                                            |
| `cli-args.mjs`                 | 参数解析和验证                                                         |
| `preflight.mjs`                | win32 和提权检查、拒绝已有应用进程、记录 Baseline                      |
| `installer-steps.mjs`          | 静默安装、更新和卸载，查找 exe，以及通过 gh 下载                       |
| `registry-shortcut-backup.mjs` | 在隔离模式中备份和还原共用的 HKCU 键及 Orca 快捷方式                   |
| `app-driver.mjs`               | 通过 Playwright 启动 Electron 并操作终端，DOM 选择器可用于生产构建     |
| `interactivity-probes.mjs`     | 用标记文件验证输入回显，并探测心跳和 Ctrl+C                            |
| `daemon-processes.mjs`         | 用命令行标记和 PID 文件在限定范围内查找 Daemon PID                     |
| `window-enum.ps1`              | 共用的可见顶层窗口枚举器，通过 P/Invoke 调用 `EnumWindows`             |
| `window-watch.ps1`             | 后台循环对比 Baseline，将差异输出为 JSONL                              |
| `window-watch.mjs`             | Node 包装器，负责启动和停止窗口监测、执行 `--selftest` 及采集 Baseline |
| `assertions.mjs`               | 窗口事件分类和各方案的 PASS/FAIL 表格                                  |
| `platform-guard.mjs`           | `assertWin32` 和提权检测                                               |
| `powershell-runner.mjs`        | 启动 Windows PowerShell 5.1 的辅助代码                                 |

<a id="known-limitations"></a>

## 已知限制

- 缺少 `<userData>/logs/daemon.log` 时，对 Daemon 日志的断言仅作提示。文件存在时，如发现 `uncaught-exception-fatal` 记录、原因为 `invalid-token` 的 `client-hello-rejected` 记录，或包含 `FATAL` 的非 JSON 行，则断言失败。被抑制的异常只计数。
- 工具假设打包版的主进程会遵从 `ORCA_E2E_USER_DATA_DIR` 并重定位 userData。请用实际打包产物验证。

<a id="update-scenario-matrix"></a>

## 更新场景矩阵

目前没有工作流运行此矩阵，因为先前运行它的分支构建流程已退役。如需执行，先构建本分支的安装包（N、N+1、N+2，其中一个采用 main 分支的进程检查逻辑，另一个记录检查轨迹），然后在一次性运行器上执行 `scenarios.mjs`，并运行两次 `run.mjs`。每次更新都按 electron-updater 的方式运行真正的 setup.exe（`--updated /S`）。省略 `--force-run`，避免应用使用运行器的实际档案自动启动，由各步骤自行启动已安装的应用。场景包括从正式发行版过渡更新、安装目录中残留一个进程（比较 main 与当前分支的检查）、回退到安装目录内运行的 Daemon（`--daemon-fallback`）、迁移后的 Daemon 在更新中存活（`--updated`）、安装器无法结束的进程、连续更新两次，以及 Orca 正在运行时手动安装（通过 `installer-dialog.ps1` 回应提示）。`scenarios.mjs` 将 `scenarios.md` 和 `scenarios.json` 写入 `--out` 指定的目录，默认为 `artifacts/scenarios`。
