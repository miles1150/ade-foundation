# 性能回归检查

`pnpm --silent audit:perf > performance-audit.json` 使用已有的应用 Store 和缓冲区拼接规则扫描生产代码 `src/`。全量清单中的警告仅供参考，工具或解析器出错则检查失败。若变更代码配置所启用的规则发现新问题，`pnpm check:code-quality:changed` 会失败。

`app-store-performance/no-whole-hot-map-selector` 检查返回整个按实体索引的 Map 的选择器，涉及主机 Runtime 状态、Agent 状态、面板及标签页 Map、Git 状态和 `HOT_STORE_FIELDS` 中的其他字段。任何一个条目变化都会使对应 Map 更换引用，因此别的主机、面板或 Worktree 更新时，选择器也会让所属组件重新渲染。这在全量清单中只发出警告。`pnpm check:whole-hot-map-selector-ratchet` 按文件和字段与 `config/whole-hot-map-selector-baseline.txt` 对比，新增加的调用点会报错。Baseline 只能缩减。在选择器内部返回引用稳定的派生结果（参见 `paired-runtime-parking-capabilities.ts`）。确需所有条目的调用方，添加 `// oxlint-disable-next-line app-store-performance/no-whole-hot-map-selector -- <why every entry is needed>`。

该规则能解析直接返回值、`??` / `||` 回退、`&&` 右侧、分支、`useShallow` 对象或数组内一层的值、模块作用域中的具名选择器，以及选择器内的 const 别名和解构。它不推断调用方的生命周期，也不追踪导入的辅助函数。其他路径上的渲染扩散仍依靠行为层的渲染隔离断言防范。

测试、生成文件、`mobile/` 和 `cloud/` 不在此源码审计范围内。

ast-grep 规则 `config/ast-grep/rules/no-repeated-collator.yml`（`pnpm lint:ast-grep`，在任何范围都视为错误）检测内联 `sort` / `toSorted` 回调中带选项的 `localeCompare`，以及在这类回调中构造 `Intl.Collator` 的做法。请在回调外只构造一次 collator，并保留语言环境、选项及相等时的排序规则。如果语言环境在运行时变化，下次排序时重新构造，或按语言环境设置缓存键。无选项比较和单独的相等性检查都允许。没有自动修复或跨过程分析，具名比较器、别名、自定义方法及延后执行的回调需人工检查。命中规则表示存在重复初始化，是否可感知卡顿仍需实测。

`pnpm test:perf:contracts` 运行所有 `*.performance.test.{ts,tsx,mjs}` 文件，以及 `vitest.performance.config.ts` 按名称列出的少量旧契约，包括 Codex rollout 的生命周期与增量扫描、固定的 JSONL 读取、启动菜单的主机偏好，以及两条 Lint 插件契约。只有 `*.performance.test.*` 文件可以统计工作量，旧契约不享有例外。参见[性能契约](../docs/agents-md-refs/test-antipatterns.md#perf-contracts)。这组测试以计数为限，几秒即可完成，不纳入实际耗时预算或长时间的磁盘测试。清单中的文件缺失会导致配置加载失败。文件在并行 Worker 进程中运行，按进程计数且不重试，沿用完整套件的初始化和强制 GC 支持。

`.github/workflows/performance-contracts.yml` 在 Linux、macOS 和 Windows 上每日运行，也可手动触发。修改契约或该工具链的每个 PR 也会触发。非草稿 PR 的 Linux 全量单元测试原本就运行所有契约，按依赖选取仅用于草稿。工作流上传各操作系统的 JSON 测试结果。由于源码扫描与操作系统无关，源码清单只从 Linux 上传一次。合并后才开始按计划运行。渲染后的打字和帧基准测试已退役，参见[历史指南](../docs/readme/terminal-perf.md)。单元测试不测 SSH RTT、WSL 调度或打包后的 Electron 渲染端。

扩大覆盖范围时，在生产路径上选取一个回归点，使用操作次数、对象标识、能否入队或保留内存作为判据。确认旧行为下测试会失败。计时时使用受控、平衡执行顺序的基准样本，避免在普通单元测试中加入依赖机器性能的毫秒级关卡。源码扫描和性能契约通过，只说明已覆盖的判据达标。

计数 Ratchet（每文件计数只能减少）涵盖一些审计只发出警告的类别。`pnpm check:main-sync-fs-ratchet` 统计生产 `src/main` 和 `src/shared` 中的同步 `node:fs` 调用（全部 `*Sync` 导出），参照 `config/main-sync-fs-baseline.txt`。`pnpm check:recurring-timer-ratchet` 统计生产 `src/main`、`src/renderer`、`src/shared` 和 `src/cli` 中的 `setInterval` 调用，参照 `config/recurring-timer-baseline.txt`。`pnpm check:main-blocking-helper-ratchet` 统计对执行同步 fs、child_process 或 SQLite 调用的函数，以及调用此类函数的函数的引用（`config/main-blocking-helper-baseline.txt`），所以在另一文件新增一个既有同步函数的调用方也会失败。主进程阻塞类 Ratchet 跳过仅由 Worker 或实用进程入口导入的模块（`config/main-blocking-worker-entries.json`）。所有对非草稿 PR 运行的静态分析，都会在 `check:ratchets` 中运行这些检查。新增用法要么移出热路径（使用异步 fs、文件状态指纹缓存、推送信号、仅可见时运行或带退避的计时器），要么经评审者批准后上调所在文件的计数。
