<a id="win-crash-survival-e2e--packaged-crash-survival-proof-harness"></a>

# win-crash-survival-e2e — 验证打包版崩溃后的终端存活

**仅支持 Windows。** 针对**已安装的打包版** `Orca.exe` 执行机器可校验的断言，验证 **Orca 主进程崩溃**后，打开的终端 PTY 不会失去其宿主。这正是 [GitHub #7742](https://github.com/stablyai/orca/issues/7742) 记录的回归问题。

<a id="why-this-exists"></a>

## 背景

在 Windows 上，Orca 主进程或渲染进程崩溃时，打开的终端 PTY 曾因此失去宿主，PowerShell 随之触发 `0xE9` 快速失败（`FailFast`），报错 `No process is on the other end of the pipe`。根因是托管 ConPTY 的终端 **Daemon** 和主进程一起退出，导致控制台管道断开。

修复后，Daemon 运行在迁移到安装目录之外的独立宿主进程中（见 [`src/main/daemon/executable-host/windows/daemon-host-relocation.ts`](../../../src/main/daemon/executable-host/windows/daemon-host-relocation.ts)）。该进程以**脱离父进程**的方式启动，**主进程退出后仍可存活**。

[`tests/tools/win-update-e2e`](../win-update-e2e/README.md) 已验证 Daemon 在 Windows **更新**期间能保持存活。本工具验证主进程**崩溃**时也能保证这一点，以防问题再次出现。它**复用 win-update-e2e 的共享模块**，包括应用驱动、Daemon 查找、引导流程的初始数据、PowerShell 运行器、平台检查和表格渲染，仅增加崩溃步骤及对应断言。

<a id="what-it-does"></a>

## 测试流程

1. **启动**已安装的 `Orca.exe`，使用隔离的 `userData` 目录（`ORCA_E2E_USER_DATA_DIR`）。预置全新档案、关闭首次使用引导并添加一个临时 Git 仓库，再打开普通终端标签页。预置的工作区打开的是代理标签页，所以普通 shell 要另行打开。
2. **给交互式 shell 打标记。** 将命令直接输入当前 shell，无需再启动一层 `powershell`。设置此 shell 专有的环境变量标记 `ORCA_CRASH_SENTINEL=<canary>`，并记录 shell 自身的 `$PID`。命令很快结束，shell 随后闲置在仍然活跃的 PSReadLine 提示符上。出现缺陷的构建正是在这时因 `0xE9` 快速失败。
3. **记录** Daemon PID 和真实 Electron **主进程** PID。通过 `app.evaluate(() => process.pid)` 获取此次启动实例自身的主进程 PID，避免误用 `app.process()` 返回的启动器 PID，也无需扫描整台机器。
4. **模拟崩溃。** 执行 `taskkill /F /PID <real-main-pid>`，不传 `/T`，也不做正常关闭。命令只终止本工具启动实例的真实主进程，不通过扫描结果或映像名选进程，也不会结束整棵进程树。真实崩溃不会杀掉已脱离父进程的 Daemon。随后轮询主进程 PID，直到确认崩溃已发生。
5. **断言存活。** 崩溃后的观察窗口结束时，Daemon PID 和原交互式 shell PID 仍须存活。
6. **重新启动。** 使用同一个 `userData`，无需重新写入初始数据。断言 Daemon PID **不变**，即新主进程**接管**存活的 Daemon；断言重新挂接的 UI 绑定到**原来存活的 shell**。在准确恢复的标签页上等待就绪，并在限定时间内执行命令，读回 `ORCA_CRASH_SENTINEL` 和 shell 的 `$PID`。重新启动的 shell 不会保有这两项原值。
7. **扫描从崩溃到再次输入的完整时间窗口。** Windows **应用程序事件日志**中，pwsh 的 `FailFast` / `0xE9` 事件必须为 **0**。按崩溃报告程序的提供方和事件 ID 匹配，避免依赖易变的 Message 文本。重新挂接并按键后才扫描，也能抓到控制台直到下一次读取才失败的 shell。
8. **清理。** 关闭重新启动的应用，使用 `findDaemonProcesses(userData)` 重新查找本次运行的 Daemon，再终止它的**进程树**，包括仍然存活的 shell，最后删除临时档案。不会终止先前记录的 PID，以免 PID 被复用后误伤其他进程。整个过程不安装或卸载，也不会影响机器上的其他 Orca 实例。

所有非提示性断言均通过时，退出码为 `0`。断言失败时为 `1`，CLI 用法错误时为 `2`。

<a id="usage"></a>

## 用法

```powershell
pnpm win-crash-survival-e2e --expect survival
# or explicitly point at an installed exe:
node tests/tools/win-crash-survival-e2e/run.mjs --expect survival --exe-path "C:\Users\<you>\AppData\Local\Programs\orca\Orca.exe"
```

<a id="flags"></a>

### 参数

| 参数                 | 含义                                                                                  |
| -------------------- | ------------------------------------------------------------------------------------- |
| `--expect <profile>` | 必填，断言方案为 `survival` 或 `orphaned`，见下文                                     |
| `--exe-path <path>`  | 要驱动的已安装 `Orca.exe`。默认使用 `%LOCALAPPDATA%\Programs\Orca` 下的按用户安装版本 |
| `--soak-seconds <n>` | 崩溃后、重新启动前的观察窗口，默认 `8` 秒                                             |
| `--keep-profile`     | 跳过临时档案清理，供调试使用                                                          |

<a id="profiles"></a>

### 断言方案

- **`survival`** 描述修复后的行为，也是必须持续通过的 Baseline。主进程确实崩溃，同一个 Daemon 和同一个交互式 shell PID 均仍存活，pwsh 的 `FailFast` 事件为零。重新启动后接管同一 PID 的 Daemon，重新挂接的 UI 也能读回原 shell 的环境变量标记。
- **`orphaned`** 按相反预期验证 **#7742 修复前**的行为。Daemon 退出是**主要**且可稳定观测的信号。pwsh 的 `FailFast` / `0xE9` 是**次要**信号，只有 shell 闲置于活跃的 PSReadLine 提示符、仍会查询已断开的控制台时，才能忠实复现。在修复版构建上，此方案**预期会失败**，用于证明确实可以区分两种行为。该方案**不在 CI 执行**，因为非默认分支无法使用 `workflow_dispatch`，而且只有确实存在缺陷的构建才会复现 `0xE9`。

<a id="safety"></a>

## 安全事项

- **不会安装、更新或卸载任何内容**，只在隔离的 `userData` 目录下启动现有 exe。
- 模拟崩溃**只**终止本工具启动实例的真实 Electron 主进程。用 `app.evaluate(() => process.pid)` 获取 PID，避免用到 `app.process()` 返回的启动器 PID。调用 `taskkill` 时用 `/F`，省略 `/T`，也无需指定映像名或使用扫描得到的 PID。开发人员正在运行、使用其他 `userData` 的 Orca 实例不会受影响。
- **清理时从不终止本轮较早记录的 PID**，避免 PID 复用后误伤别的进程。通过以 `userData` 限定范围的 `findDaemonProcesses` 重新查找本轮 Daemon，仍存活的 shell 作为其进程树的后代一并清理。
- 查找 Daemon 的范围**仅限**本轮 `userData` 路径，避免匹配到开发机或 CI 运行器上并存的其他 Daemon。
- 仅支持 Windows（`assertWin32`）。在非 win32 平台明确报错，不执行操作。
