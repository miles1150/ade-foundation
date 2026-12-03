---
name: orca-plugin-authoring
description: >-
  端到端构建、调试、测试和发布 Orca 插件（Orca plugin），涵盖应用主题、终端主题、图标主题、语法、语言包、
  自定义编辑器、HTML 或 TSX 组件侧栏面板、命令面板命令和快捷键，以及响应工作区和 Agent 事件的 Node Worker 命令。
  用户要求创建、修改、修复或发布 Orca 插件，向 Orca 添加面板、命令、主题、编辑器或语言，
  或在含 orca-plugin.json 的目录中工作时，使用本技能。仅列出、启用或禁用已安装插件时，使用 `orca-cli`。
---

<a id="orca-plugin-authoring"></a>

# 开发 Orca 插件

`ORCA` 代表通过技能入口确认的可执行文件，运行命令前先替换。每条 `ORCA plugin` 命令都传入 `--json`，按 `error.code` 的值判断下一步。

<a id="where-things-live"></a>

## 文件与参考资料的位置

- **插件文件。** 通过 `ORCA plugin create` 创建新目录，最好单独用一个 Git 仓库。根目录应有 `orca-plugin.json`。该命令不会覆盖现有文件。路径以运行 Orca 的机器为准。使用 `--environment` 时，传服务器上的绝对路径。
- **类型。** `ORCA plugin types <dir>` 会生成各接口面的 `.orca/types/`，`dev watch` 也会执行这个步骤。插件的 `tsconfig.json` 继承 `./.orca/types/tsconfig.json`。不要修改 `.orca/`。
- **权威参考。** 下文的参考资料与当前 Orca 版本匹配，以其内容为准。

<a id="pick-the-shape"></a>

## 选择插件类型

选择能满足请求的最低 `execution` 配置。它决定哪些权限需要用户批准。

| 用户需要的功能                                     | Manifest 中的配置                                                     | 起点                                          |
| -------------------------------------------------- | --------------------------------------------------------------------- | --------------------------------------------- |
| 应用配色主题                                       | `data`、`contributes.themes`                                          | `--template theme`                            |
| 终端配色                                           | `data`、`contributes.terminalThemes`                                  | `--template terminal-theme`                   |
| 文件图标                                           | `data`、`contributes.iconThemes`                                      | `--template icon-theme`                       |
| 某种语言的语法高亮                                 | `data`、`contributes.syntaxes`（TextMate 语法）                       | `--template syntax`，示例 `orca-gleam-syntax` |
| Orca 界面的其他语言                                | `data`、`contributes.languagePacks`                                   | `--template language-pack`                    |
| 某种文件类型的自定义视图或编辑器                   | `sandboxed-ui`、`contributes.customEditors`，可选 `newFiles`          | `--template editor`                           |
| 包含列表、表单、按钮、状态的侧栏面板               | `sandboxed-ui`；`panels` 条目 `.tsx` 配合 `"ui": "components"`        | `--template components`，示例 `hello-tsx`     |
| 需要自己的 HTML、Canvas 或第三方库的侧栏面板       | `sandboxed-ui`；`panels` 条目 `.html`（或 `.ts`、`.tsx`）             | `--template panel`                            |
| 触发 Orca 内置操作的命令面板命令或快捷键           | `declarative`、`commands[].action`、`keybindings`                     | 手写，字段见 `references/manifest.md`         |
| 运行代码或操作存储、密钥、终端文本的命令           | `trusted-worker`、`main`、`commands`（省略 `action`）、`capabilities` | 示例 `hello-orca`                             |
| 由自己的 Node 代码、存储或设置支持的面板           | `trusted-worker`、`main`、一个面板、`capabilities`、`settings`        | `--template worker-panel`                     |
| 用户在 Orca 设置中编辑的选项                       | `contributes.settings` 和 `settings:own`                              | `references/manifest.md`                      |
| 响应工作区或 Agent 状态变化                        | `trusted-worker`、`main`、`contributes.events` 和 `*:read` 能力       | 示例 `hello-orca`                             |
| 修改或拒绝终端文本、工作区创建、Agent 启动和提示词 | `trusted-worker`、`main`、`contributes.hooks`                         | `--template hook`、`references/recipes.md`    |
| 虚拟机环境置备方案                                 | `declarative`、`contributes.vmRecipes`                                | 手写，字段见 `references/manifest.md`         |
| 状态栏项（可由 Worker 更新）                       | `declarative`、`contributes.statusBarItems`                           | `references/recipes.md`                       |

示例位于 github.com/stablyai/orca 的 `examples/plugins/`。侧栏卡片、Task 来源、连接、MCP 服务器和技能仍是预留功能，尚不能开发。遇到相关请求，请如实说明。面板不能向终端输入文本，这需要拥有 `terminal:send` 权限的 Worker。

<a id="no-build-step"></a>

## 无需额外构建

- `.ts`、`.tsx`、`.mts` 和 `.jsx` 可直接加载。转译不做类型检查，因此要运行 `npx tsc -p .`。
- 面板和 frame 脚本只能导入 `orca`、`orca/*` 和相对路径文件。`./todos` 按顺序查找 `todos.tsx`、`todos.ts` 和 `todos/index.*`。直接导入 `react` 之类的包名会失败，可将其 ESM 文件复制进插件，或用 `--external:orca --external:'orca/*'` 打包（示例见 `hello-components`）。
- Worker 的 `main` 可以是 `.js`、`.mjs`、`.ts` 或 `.mts`。裸导入按 Node 的规则解析。不要提交 `node_modules/`，请打包 npm 依赖。`orca/worker` 只用于类型，按 `import type` 使用。

<a id="the-loop"></a>

## 开发循环

1. 运行 `ORCA plugin create ./my-plugin --template components --json`，省略 `--publisher`。
2. 在后台终端执行`ORCA plugin dev watch ./my-plugin --check --shot
   ./my-plugin/.orca/shots --json`，持续查看输出，事件见 `references/workflow.md`。需要授权时会以 `3` 退出，参见[授权](#approval)。
3. 编辑并保存。每次保存会打印 `reloaded`、说明各面板渲染结果或异常的 `check`，以及一条 `shot`，其中的 `path` 指向 Orca 实际绘制的面板 PNG。查看图像并修正显示问题。修复所有 `log` 错误（`[frame] <file>:<line>`）和 `check` 问题。要查看某种输入之后的状态，用 `ORCA plugin shot <plugin-key> --act '<json>'` 先输入并触发控件。
4. 修改后执行 `ORCA plugin test <dir> --json`，完成前执行 `ORCA plugin check <dir> --json`。后者会运行 Worker，可在 `src/panel.check.ts` 中添加所需状态，参见 `references/workflow.md`。测试 Worker 时，`ORCA plugin dev emit . <event> --data '{...}'` 发送测试事件，`ORCA plugin dev request . <name> --data '{...}'` 调用 `orca.panels.handle` 处理程序。
5. 要展示给用户，执行 `ORCA plugin open <plugin-key> --panel <id>`。按 Ctrl-C 停止监听。

<a id="ship"></a>

## 发布

1. 执行 `ORCA plugin validate <dir> --json`，修正问题直到它以 `0` 退出，并向用户展示 `ORCA plugin inspect <dir> --json`，说明插件提供的功能和请求的访问权限。
2. 仅在用户要求发布时操作。发布结果公开，并使用用户的 GitHub 身份。将变更提交并推送到插件归属的仓库，设置 `version`，打上 `v<version>` 标签，添加 `orca-plugin` 主题。如果要收录到目录，粘贴 `ORCA plugin release-entry <dir> --json` 输出的内容。Git 和 `gh` 步骤见 `ORCA skills get orca-cli --reference references/plugins.md`。

<a id="approval"></a>

## 授权

纯内容插件（主题、图标、语法和语言包）无需批准即可加载。执行代码或在 Orca 中采取操作的插件会返回 `approval_required` 并以 `3` 退出。`error.data` 会列出将授予的权限，以及带 `--approve <fingerprint>` 的命令。批准会授予用户机器上的实际访问权限。先把权限列表展示给用户，只有用户要求的插件和访问权限与列表完全相符时，才带 `--approve` 重新运行。其他情况下不得代用户批准，也不得传入并非由 Orca 提供的指纹。能力新增或命令变化会生成新的待批准项。如果收到 `plugin_system_disabled`，请用户在 Settings → Plugins 中点击 “Turn on plugins”。

<a id="gotchas"></a>

## 常见问题

- `engines.orca` 必须覆盖所用最新 `Since` 要求的版本（`references/manifest.md`）。组件面板、无需构建的入口及省略 `publisher` 都需要 `>=1.4.246`。以 `orca-` 开头的 ID 已保留。
- `plugin validate` 还会检查每个字面量 `orca.host.call('name')`。遇到未知或提案阶段的方法会失败；插件用 `orca.host.has` 检测功能时改为警告。方法比 `engines.orca` 更新或用于不支持的接口面时也会警告。插件目录使用最新发布版 Orca 运行此检查。
- `update(atom, fn)` 只接受更新函数，`set(atom, value)` 直接保存值。两者在渲染期间调用都会抛异常。组件面板没有 Hook 或 DOM，状态放在 atom 中。
- 带键的 atom（`atom('draft', '')`）在热重载时保留，未设键的 atom 和模块变量会重置。`persist` 的值必须是纯 JSON。结构变化时通过 `migrate` 提高 `version`。
- 不要轮询时间，`<RelativeTime at={ms} />` 和 `{ type: 'relative', at }` 单元格会自动刷新。
- 保存后加载失败时，会保留上一次成功的渲染，并显示内联 `file:line:col` 错误。
- 无网络访问权限。对插件文件之外的请求会失败。将资源随插件一同发布，并使用相对路径加载。
- `shell.openExternal` 和 `files.saveAs` 只能由已稳定渲染的控件按压触发，不得在加载时调用。
- Worker 的 `main` 必须 `export default function activate(orca)`。
- 保存 Worker 文件会重启 Worker 并清空内存状态。需要跨保存保留的计数和缓存应放在 `orca.storage`。
- 每个插件最多包含 2,000 个文件，总大小上限为 50 MiB。每个转译文件上限为 1 MiB。
- 自定义编辑器通过 `orca.document.session()` 同步。`plugin check` 会在不运行编辑器的情况下检查语法错误、缺失文件和禁用导入，命中即失败，并对 `eval` 发出警告。可在 Node 中用来自 `orca/testing` 的 `mockEditorHost({ text })` 测试同步（`replace`、`conflictNext`、`flush`、`edits`）。

<a id="conditional-references"></a>

## 按需查阅的参考

执行 `ORCA skills get orca-plugin-authoring --reference references/<file>.md`，只读当前需要的参考。`--references` 会列出所有参考。如果 `--reference` 被拒绝，改用 `--full`。

| 何时查阅                                                                | 参考                       |
| ----------------------------------------------------------------------- | -------------------------- |
| 读取 `dev watch` 事件、截图、`open`、`dev emit` 或测试示例              | `references/workflow.md`   |
| 完整测试工具包，包括 `mount`、`mountWorker`、`mockHost` 及所有操作      | `references/testing.md`    |
| Worker 面板、存储、设置、Agent 状态、事件、钩子或功能丰富的自定义编辑器 | `references/recipes.md`    |
| 编写组件面板，了解组件、props、atom 和 `host`                           | `references/components.md` |
| 从 Worker、frame 或面板调用宿主，以及能力权限                           | `references/host-api.md`   |
| 订阅 Worker、frame 或面板事件及理解其载荷                               | `references/events.md`     |
| 编写或修复 `orca-plugin.json`、选择 `engines.orca`                      | `references/manifest.md`   |
| 运行本 Task 尚未使用的任何 `ORCA plugin` 命令                           | `references/cli.md`        |
