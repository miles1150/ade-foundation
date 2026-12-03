# daemon-relocation-spike

这是为 Windows 更新期间保持终端存活的第一阶段编写的一次性探针，用于实测以下问题：

> 打包好的 `win-unpacked` 中，至少要复制哪些文件，才能让**复制出的 `Orca.exe`** 在安装目录**之外**以 `ELECTRON_RUN_AS_NODE=1` 运行并满足以下要求？
>
> 1. 启动终端 Daemon，通过 IPC 发出就绪信号。
> 2. 用 `node-pty` 启动真实的 ConPTY 会话，写入输入并读回输出。
> 3. 完成上述操作的同时，**不持有应用安装目录内任何打开的文件句柄**，以便 NSIS 更新删除旧安装。

<a id="why-this-matters"></a>

## 为什么需要验证

原本由应用从**安装目录**调用 `fork()`，以 `ELECTRON_RUN_AS_NODE=1` 使用自带的 Electron 二进制文件（`Orca.exe`）启动 Daemon。Windows 更新时，electron-builder 的 NSIS 安装器会运行 `uninstallOldVersion`，删除已注册安装的文件，并由 `CHECK_APP_RUNNING` 强制关闭映像路径位于 `$INSTDIR` 下的所有进程。因此 Daemon 会被终止，它持有的文件锁也可能导致更新失败。

第一阶段的修复会将 Daemon 及其全部文件依赖复制**到安装目录之外**（`%LOCALAPPDATA%`/userData），再用**副本**启动 Daemon，使其进程映像和所有加载的模块都位于 `$INSTDIR` 之外。本探针用于测量能正常工作的最小文件集合。

继续**将 Electron 二进制文件当作 Node 运行**。此前 #7473 曾改用标准 `node.exe`，导致 Windows 控制台闪现（标准 Node 缺少 Electron 的 `kHideConsoleWindows`）以及 asar 失效，因此已回退。本探针继续使用 Electron。

<a id="usage"></a>

## 用法

```
# Real run (Windows, needs a packaged win-unpacked build):
node tests/tools/daemon-relocation-spike/spike.mjs \
  --app-dir <path-to-win-unpacked> \
  --work-dir <scratch-dir> \
  [--tier full|no-gpu|minimal] \
  [--keep-work-dir]
```

只有测试**通过**时，退出码才为 `0`。通过条件包括 Daemon 已就绪、PTY 回显能往返传递随机标记、Daemon 主模块是复制出的 `Orca.exe`，且没有任何加载的模块解析到 `--app-dir` 下。

<a id="tiers-defined-as-data-in-tier-file-setmjs"></a>

## 复制级别（数据定义见 `tier-file-set.mjs`）

各级别均包含必需文件：`Orca.exe`、`icudtl.dat`、两个 V8 快照文件（`snapshot_blob.bin`、`v8_context_snapshot.bin`）、Daemon 包（`out/main/daemon-entry.js`、`chunks/`、`out/package.json`），以及整个 `node-pty` 包（原生模块 `conpty.node`，以及与它同级的 Runtime 目录 `conpty/`，内含 `conpty.dll` 和 `OpenConsole.exe`）。

各级别仅在携带的顶层 `*.dll` 文件上有所不同：

| 级别      | 顶层 DLL                                                                                                            |
| --------- | ------------------------------------------------------------------------------------------------------------------- |
| `full`    | **全部**顶层 `*.dll`                                                                                                |
| `no-gpu`  | 排除 GPU 和渲染 DLL（`libEGL`、`libGLESv2`、`vk_swiftshader`、`vulkan-1`、`d3dcompiler_47`），**保留** `ffmpeg.dll` |
| `minimal` | **无**，只保留 exe、数据文件、Daemon 包和 node-pty                                                                  |

如需进一步缩减，修改配置 `TIER_DEFINITIONS` 或 `GPU_DLLS` 即可。

<a id="how-node-ptys-native--conpty-runtime-is-handled"></a>

## node-pty 原生模块和 ConPTY Runtime 的处理

复制整个 `node-pty` 包目录树，并**完整保留 win-unpacked 的相对布局**。所有目标路径均相对于 win-unpacked 根目录。这里必须以这一层为准，因为 node-pty 打包到了 `resources/node_modules/node-pty`，与 `app.asar.unpacked` 同级（见 `config/packaged-runtime-node-modules.cjs`）。保留完整布局后，从迁移后的路径仍能完成两种解析：

1. **Daemon 的 require 依赖链。** `require('node-pty')` 从镜像中的 `resources/app.asar.unpacked/out/main/daemon-entry.js` 沿父目录向上查找，经过 `resources/`，找到 `resources/node_modules/node-pty`，与已打包应用中的解析路径一致。
2. **node-pty 自带的原生模块加载器。** 它从相对于自身 `__dirname` 的 `build/Release`（或 `prebuilds/win32-<arch>`）解析 `conpty.node`。node-pty 的 Windows 扩展从 `<dir-of-conpty.node>/conpty/` 加载 `conpty.dll`，再从同一位置启动 `OpenConsole.exe`。按原样复制目录树即可保留这三者的相对位置。

<a id="orca_node_pty_native_dir"></a>

### `ORCA_NODE_PTY_NATIVE_DIR`

已回退的 #7421 曾为 `node-pty` 添加补丁，通过读取 `ORCA_NODE_PTY_NATIVE_DIR` 来覆盖原生模块目录。**当前分支的 `config/patches/node-pty@1.1.0.patch` 不包含这一覆盖逻辑**，因为该改动已经回退。因此，探针靠**保留布局**（按默认相对路径复制 node-pty 目录树）让加载器找到文件。探针仍会将 `ORCA_NODE_PTY_NATIVE_DIR` 设为迁移后的原生模块目录，以便对带该补丁的构建也能运行。此变量在当前分支上不生效。

**对第一阶段正式实现的影响。** 如果正式实现未把 node-pty 保留在加载器默认解析的路径上，例如迁移 daemon-entry 时没有复制同级的 `node_modules/node-pty`，就要**重新引入 #7421 的 `ORCA_NODE_PTY_NATIVE_DIR` 补丁**。如果采用探针的方式镜像目录布局，可以不加补丁，但补回后对布局变化更稳健。

<a id="the-handshake--client"></a>

## 握手与客户端

`ndjson-client.mjs` 是独立的小型 NDJSON 客户端，无需导入 Electron 或 src 模块，握手行为与 `src/main/daemon/server/daemon-server.ts` 一致：

1. 读取服务器开始监听后写入令牌文件的令牌。
2. 打开 **control** 套接字，发送 `hello {role:'control'}`，等待 `{type:'hello', ok:true}`。
3. 用**同一个** `clientId` 打开 **stream** 套接字，发送 `hello {role:'stream'}`。
4. 在 control 连接上调用 `createOrAttach`，再用 `write` 写入 `echo SPIKE-OK-<nonce>\r\n`。持续读取 stream 套接字的 `data` 事件，直到该随机标记**单独出现在行首**，以此识别命令实际执行的输出，而非终端回显的输入行。

`PROTOCOL_VERSION` 在 Runtime 从 `src/main/daemon/protocol/daemon-rpc-contract.ts` 读取，确保客户端与 Daemon 使用同一版本。

<a id="the-handle-probe"></a>

## 文件句柄探测

`loaded-modules.ps1` 由 `loaded-module-probe.mjs` 调用，运行 `Get-Process -Id <pid>` 并枚举 `.Modules[].FileName`。位于 `--app-dir` 下的任何模块路径都有**文件被锁定的风险**，因为安装器无法替换仍被活跃进程映射的文件。迁移通过时，此类路径必须为 **0**。探针还断言进程的**主模块**是复制出的 `Orca.exe`。

已加载的 DLL 是需要重点检查锁定情况的文件。数据文件（`icudtl.dat`、asar）不会作为模块映射到内存，因此探针不枚举它们。复制方案已覆盖这些文件，进程只会打开副本。

<a id="what-remains-unverified-until-ci-runs-it"></a>

## 有待 CI 验证的问题

本次会话**没有构建产物**，尚未验证实际启动流程。已对每个 `.mjs` 运行 `node --check`，且 `pnpm exec oxlint` 无报错。CI 实测需回答以下问题：

- `TIER_MINIMAL` 不带顶层 DLL 时，能否以 Node 模式启动 `Orca.exe`，还是这种模式仍依赖 `ffmpeg.dll` 等文件。这是本次实测的核心。
- 除 `node-pty` 外，Daemon 包的 require 依赖链是否还需要其他从 asar 解包的 `node_modules`。如果缺失，会表现为等待就绪超时。
- 是否仍有加载的模块解析到 `--app-dir` 下。若有，句柄探针会列出具体模块。

<a id="recommendation-for-the-likely-minimal-tier"></a>

## 预计可用的最小发布级别

`no-gpu` 是较稳妥的最小发布目标。以 Node 模式运行时，Electron 不会初始化 GPU 或渲染栈，因此极少会加载 `libEGL`、`libGLESv2`、`vk_swiftshader`、`vulkan-1` 和 `d3dcompiler_47`。Electron 的初始化流程无论是否以 Node 模式运行，都会引用 `ffmpeg.dll` 以及 ICU 和快照数据，因此保留这些文件。先在 CI 上运行 `--tier minimal`，通过就发布 minimal；如果 `Orca.exe` 缺少非 GPU DLL 时无法启动，就退回 `no-gpu`。`full` 是始终可用的对照上限。
