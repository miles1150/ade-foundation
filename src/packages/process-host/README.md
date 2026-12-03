<a id="orca-process-host"></a>

# Orca 进程宿主

这个 Node 包负责启动子进程（含 fork）、限制输出、处理取消和 Windows 参数，以及终止进程树。桌面应用、无头服务器、CLI、SSH Relay 和 Daemon 共用同一套实现。该包没有 Runtime npm 依赖、Electron 导入或原生扩展。

从 `@orca/process-host` 导入 `runProcess`、`runProcessSync` 和 `spawnProcess`。从 `@orca/process-host/process-spec` 导入类型约定和默认限制。另有独立的导出子路径提供 fork、终止、Windows 参数处理和输出上限功能。应用代码必须使用公开导出。

省略 `stdio`、将其设为 `'pipe'`，或以 `['pipe', 'pipe', 'pipe']` 开头时，`spawnProcess` 保证三个标准流均为管道。使用其他配置时，子进程的流字段可能为 null。如果接口必须持有管道，从 `@orca/process-host/process-spec` 使用 `PipedProcessSpec`，并从 `node:child_process` 使用 `ChildProcessWithoutNullStreams`。

应用通过 `process-tree-kill-gate` 提供策略，通过 `spawn-observer` 提供诊断。启动受管子进程前先完成注册。每个进程只加载一个包实例，确保注册和执行共享同一份状态。生产导出的 import 与 require 调用方共用同一份 CommonJS 产物。`orca-source` 条件用于测试、依赖分析，以及通过 `tsx` 执行 TypeScript 的 Node 工具。源码工具在单独进程中运行，导入此包时必须始终使用该条件。混用源码和编译产物会造成注册状态分裂。

从仓库根目录运行：

```sh
pnpm build:packages
pnpm --filter @orca/process-host typecheck
ORCA_BACKGROUND_LAUNCH=1 pnpm --filter @orca/process-host test
```

不同调用方加载的版本：

- 根目录的应用构建、测试、类型检查和启动脚本会先构建 `dist`。编辑器的类型提示和根目录的类型检查会读取其中的声明文件。
- `pnpm dev` 会在启动时刷新一次 `dist`。修改此包后需重启该命令。也可以运行 `pnpm dev --watch`，在包源码或主进程源码变化后重建此包并重启应用。
- 修改此包后，在直接运行配置脚本或 Vitest 前先运行 `pnpm build:packages`，因为它们的初始化代码可能读取 `dist`。
- Vitest 和 `tsx --conditions=orca-source` 通过 `orca-source` 条件加载 `src`。
- 打包时分发的是 `dist`，受支持的构建脚本和 CI 都会先重建它。打包检查会发现缺失的导出、模块，以及源码删除后留下的产物，但不会验证产物是否基于最新源码。直接调用 electron-builder 前先构建此包。

首次构建不依赖现有 `dist`。`tsx --conditions=orca-source` 从源码启动编译器。构建过程以锁串行化，先编译到暂存目录，发布时先添加新文件，再替换现有文件，最后移除过时产物。编译失败时保留先前的产物，未发生变化的文件不会重写。发布对单个文件是原子的，因此并发读取仍可能看到混合版本。一旦检测到失去锁，构建就停止后续写入，保留新持有者的锁，已发布的文件也会保留。`tsx` 和 `proper-lockfile` 仅用于构建。

包内测试覆盖进程执行、输出上限、取消、终止和 Windows 命令构造。Windows shim 集成测试仍放在 `src/shared/__tests__/process-host` 下，因为它们依赖宿主的文件系统清理策略。根目录 CI 会运行两套测试，根目录的 `pnpm typecheck` 通过 `tsconfig.test.json` 检查包内测试的类型，Windows 集成测试仍须在 Windows 运行器上执行。构建产物测试从暂存输出验证公开导出及共享注册状态。`engines` 规定最低版本为 Node 18，因为 Relay 会将本包打包到远程主机。编译器使用 Node 18 的模块语义和类型定义，以拒绝更新版本才提供的内置 API。CI 的 Node 18 作业运行 `config/scripts/desktop-distribution/runtime-verification/smoke-process-host-node18.mjs`，验证暂存目录中的公开产物。仓库的构建和测试工具使用根清单中要求的更高 Node 版本。
