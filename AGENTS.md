<a id="checks"></a>

# 检查

- **平台验签**　提交 PR 前运行 `pnpm harness:verify --base <base>`，在回执中保留未执行的原生宿主门禁。

- **提交关卡**　`pnpm check:changed` 检查格式、Lint、类型、导入所改代码的测试和改动路径对应的 Ratchet，仅输出失败项。编辑完毕后运行一次，变基或修复后再运行，然后推送。通过结果会缓存，无需为确认而重复运行，也无需再运行 `pnpm tc`、`pnpm lint` 或全量测试。严禁使用 `--no-verify`。
- **迭代期间**　只检查改动所涉范围，可用 `pnpm test <file.test.ts> --maxWorkers=2`、`pnpm tc:node|tc:web|tc:cli`、`pnpm exec oxlint <files>`、`pnpm exec oxfmt --write <files>`。间接受影响的测试和全量测试由 CI 运行。参见[详情](.github/CONTRIBUTING.md#targeting-local-tests)。
- 使用 `timeout 900` 在前台运行检查。禁止将检查放入后台后用 `sleep` 轮询。
- 对于堆叠 PR，使用 `ORCA_CODE_QUALITY_BASE=<ref>` 或 `--base=<ref>`。`--base=HEAD` 仅检查未提交的改动。
- 使用 `gh pr checks --watch` 或 `gh run watch <id> --compact --exit-status` 等待 CI，禁止轮询。用 `gh run view <id> --log-failed` 查看失败日志。日志太长时，用 `grep -nE "error|FAIL|✗"` 筛选关键行，避免只看日志末尾。

<a id="repo-rules"></a>

# 仓库规则

- 保证 `main` 随时可发布。
- 保持 CI 通过。CI 已失败时，合入修复。
- **仅在必要时添加测试。** 用实际运行结果证明改动有效，例如通过 CDP 截取应用画面、运行 CLI 或脚本。只有回归难以察觉且代价高的逻辑才提交测试，包括解析器、编解码与往返转换，安全边界（转义、路径遍历、认证、加密），持久化、迁移与数据丢失，并发或状态机不变量，以及跨平台路径。测试须调用真实代码，尽量少用 Mock，硬编码预期结果，且在撤销修复后失败。优先验证一条不变量，避免堆叠示例。禁止针对 UI 行为（「按钮执行 X」）、接线或 IPC 胶水代码、Mock 调用、文案、常量和时序编写单元测试。关键用户流程归入 Golden E2E 流程（`tests/e2e/golden-journeys`）。触及低价值测试时直接删除。性能契约仅放入 `*.performance.test.*`，参见[规则](./docs/agents-md-refs/test-antipatterns.md#perf-contracts)及[测试反模式](./docs/agents-md-refs/test-antipatterns.md)。

<a id="design-system"></a>

# 设计系统

所有 UI 工作，包括布局、色彩、排版、间距、组件选型及交互行为，均须遵循 [`docs/STYLEGUIDE.md`](./docs/STYLEGUIDE.md)。使用 `src/renderer/src/assets/main.css` 中定义的 Design Token（以该文件为准）和 `src/renderer/src/components/ui/` 中的 shadcn 基础组件。有合适的既有规范时，沿用对应颜色值、字号或阴影层级。

<a id="electron-ui-validation"></a>

# Electron UI 验证

- 始终使用 `ORCA_BACKGROUND_LAUNCH=1` 在后台启动测试及 Agent 启动的应用。
- 禁止抢占屏幕焦点或显露测试窗口。禁止调用 `show()`、`showInactive()`、`bringToFront()`、`app.focus()` 或进行操作系统级窗口激活。用 CDP 截取隐藏渲染进程的画面。
- 在用户桌面上暂停运行需要原生焦点或可见窗口的测试，将其放到隔离显示环境或 CI 中运行。
- 启动应用前重新构建修改过的启动策略代码。旧的构建封装不安全。
- 使用 `$electron` 技能和 Playwright CDP 检查渲染出的 Orca UI。禁止使用 Computer Use 验证 Orca UI。
- 渲染 UI 的 E2E 检查须明确记录可复现的视口和状态。
- 不启动 Electron 即可为展示组件截图，使用 `pnpm fixtures:shot <id>`。参见 [Fixture](docs/agents-md-refs/component-fixtures.md)。

<a id="code-style"></a>

# 代码风格

<a id="reuse-before-reimplementing"></a>

## 优先复用

无论改动大小，应先考虑扩展或泛化现有逻辑，避免另写一套实现。

<a id="avoid-comments"></a>

## 少写注释

- 只在代码本身不足以说明意图时添加注释。
- 尽量压缩到一行，说明为什么这样做。

<a id="file-and-module-naming"></a>

## 文件和模块命名

文件、文件夹和模块不得使用 `helpers`、`utils`、`common`、`misc` 或 `shared-stuff` 之类的泛称。这些名字没有提供有效信息，也容易让无关代码越积越多。用文件实际包含的领域概念命名，例如 `tab-group-state.ts` 或 `terminal-orphan-cleanup.ts`，避免 `tabs-helpers.ts` 或 `terminal-utils.ts` 这类泛称。如果想用 `helpers`，往往说明文件有多项职责，需要拆分，或可以直接用函数操作的对象命名。

<a id="first-class-citizens"></a>

# 必须兼顾的使用场景

- 新增应用路径、自定义协议和 Daemon 端点时，从 `product-config` 派生产品身份。
- 新增应用凭证能力时，使用统一 `SecretStore`。业务层禁止直接调用 Electron `safeStorage` 或创建 `ElectronSecretStore`。

每项改动都须考虑以下场景。

1. 跨平台支持（Mac、Linux、Windows）
   - 在运行时判断平台，并使用符合平台习惯的快捷键、路径和现有进程封装。修改平台专属代码、进程、Shell、快捷键、路径或原生模块前，先阅读 [`docs/agents-md-refs/cross-platform-support.md`](./docs/agents-md-refs/cross-platform-support.md)。
2. 远程主机
   - 功能应在本机和远程主机上都能运行。
3. 移动端
4. Folder Workspace
   - 工作区也可能是普通文件夹。

<a id="footguns"></a>

# 易踩的坑

<a id="git--github"></a>

## Git / GitHub

修改 `git`、`gh`、源代码管理或评审行为前，阅读 [`docs/agents-md-refs/git-workflow.md`](./docs/agents-md-refs/git-workflow.md)。
