# 为 Orca 贡献代码

感谢你为 Orca 作出贡献。

如果发现安全漏洞，请按 [`SECURITY.md`](./SECURITY.md) 的说明私下报告，避免提交公开的 Issue 或 PR。

<a id="local-setup"></a>

## 本地环境搭建

安装 Node 24、[`package.json`](../package.json) 的 `packageManager` 指定的 pnpm 版本，以及 [`config/.bun-version`](../config/.bun-version) 指定的 Bun 版本。`pnpm install` 会编译原生模块，因此还需要 C++ 工具链和 Python 3。macOS 使用 Xcode 命令行工具，Windows 使用 Visual Studio 生成工具，Linux 需要 `build-essential` 和 Electron 所需的库。

```bash
pnpm install
pnpm -C mobile install --frozen-lockfile   # mobile/ has its own lockfile; build and lint need it
pnpm dev
```

在链接的 Git Worktree 中运行 `pnpm dev` 时，会使用独立的配置和端口，各 Worktree 中的实例可同时运行。

各操作系统所需的软件包、Corepack 和 Windows 注意事项、开发配置与初始化、跨架构构建、Linux（Docker）构建和故障排查，请参见 [`docs/development.md`](../docs/development.md)。

<a id="branch-naming"></a>

## 分支命名

分支名应简明地体现改动内容，例如 `fix/ctrl-backspace-delete-word`、`feat/shift-enter-newline` 或 `chore/update-contributor-guide`。避免使用 `test`、`misc` 或 `changes` 等含糊的名称。

<a id="code-guidelines"></a>

## 代码规范

- 将改动限定在一项明确的用户体验改进、缺陷修复或重构内。
- Orca 支持 macOS、Linux 和 Windows。特定平台的代码须在运行时检查平台。Electron 菜单快捷键使用 `CmdOrCtrl`，在 macOS 上显示 `⌘` 和 `⇧`，在其他平台显示 `Ctrl+` 和 `Shift+`，并使用 `path.join` 拼接路径。参见[跨平台支持](../docs/agents-md-refs/cross-platform-support.md)。
- Orca 必须支持本地仓库、远程服务器和 SSH Worktree。进程、文件、凭据、Shell 或网络路径都可能位于远端。
- CLI Agent、集成和 Git 服务的通用行为应与供应商无关，集成专属逻辑须通过显式判断启用。
- 遵循现有架构，避免在热路径上做多余的工作，清理自身占用的资源，并给模块起具体的名称。
- UI 改动须遵循 [`docs/STYLEGUIDE.md`](../docs/STYLEGUIDE.md)，并验证各平台、浅色与深色模式以及 SSH 延迟下的表现。

<a id="type-declarations-prefer-ts-over-dts"></a>

### 类型声明优先使用 `.ts`

项目自有类型放入 `.ts` 文件。`.d.ts` 留给环境声明垫片，例如 `env.d.ts`。`skipLibCheck: true` 也适用于项目自己的 `.d.ts`，其中无法解析的类型引用会悄然变成 `any`。CI 会检查 `src/preload/` 和 `src/shared/` 是否遵守这条规则。

<a id="checks-before-opening-a-pr"></a>

## 提交 PR 前的检查

完成上面的 `mobile/` 依赖安装后，运行与 CI 相同的检查。

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

需要反复检查类型时，可用更快的 `pnpm tc`，或分别运行 `pnpm tc:node`、`pnpm tc:web`、`pnpm tc:cli`。修改共享测试后运行 `pnpm tc:node`。

仅在回归难以察觉且代价高时添加测试，例如解析器、安全边界、数据完整性和并发不变量。UI 行为或接线逻辑禁止加单元测试，参见[测试反模式](../docs/agents-md-refs/test-antipatterns.md)。涉及 UI 或交互行为的改动，应在所有可能受影响的平台上验证。

<a id="targeting-local-tests"></a>

### 在本地选择测试范围

使用 `pnpm test`。它会保留转换缓存，加快后续运行，直接调用 `vitest` 则不会。

```bash
pnpm test src/shared/automations/scheduling/automation-cron-input-validation.test.ts --maxWorkers=2
pnpm test:changed src/main/runtime --maxWorkers=2   # staged, unstaged, and untracked changes
pnpm test --changed=origin/main --maxWorkers=2      # also commits since the merge base
```

受影响测试按 Vitest 的静态导入关系选取。涉及动态导入、Fixture 或子进程输入时，请显式运行相应套件。CI 仍须运行。若某文件单独运行通过，却在其他文件之后失败，请为该文件添加 `// @orca-isolated-worker`。

<a id="pull-requests"></a>

## 提交 PR

填写 [`.github/pull_request_template.md`](./pull_request_template.md) 的每一节。用通俗语言概述改动，说明改了什么以及为什么改，关联对应的 Issue（外部贡献者必填）。涉及 UI 或行为变化时，附上改动前后的截图或视频。只有确实没有视觉或交互变化时，才原样填写 `N/A` 并简述原因。写明验证方法、风险及性能影响。如果没有增加耗时或开销，写一句类似 `None, because …` 的说明即可。在评审一节附上 AI 编码 Agent 的简短总结，涵盖跨平台、SSH 和远程环境、Agent 与集成兼容性、性能、UI 质量及安全性。每个 PR 只处理一项主题，保持改动精简。

维护者负责提升版本号、打标签和发布。只有维护者提出要求时，才在 PR 中修改发布版本。维护者使用 [Cut Release](https://github.com/stablyai/orca/actions/workflows/release-cut.yml) 工作流发布。

<a id="getting-help"></a>

## 获取帮助

可以在 [Discord](https://discord.gg/fzjDKHxv8Q) 提问。报告缺陷或提出功能需求，请创建 [Issue](https://github.com/stablyai/orca/issues/new/choose)。
