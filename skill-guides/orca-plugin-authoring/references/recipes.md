<a id="plugin-recipes-panels-workers-editors-and-data"></a>

# 插件开发示例：面板、Worker、编辑器与数据

本文是 `orca-plugin-authoring` 指南配套的手写示例。

<a id="a-panel-backed-by-its-own-worker"></a>

## 由专属 Worker 支持的面板

插件的各面板与其 Worker 同属一个程序。如果面板需要 Node、耗时操作、密钥或与 Worker 共用的状态，就采用此结构。独立面板不需要这些能力。此结构需要 `main`，因此插件属于 `trusted-worker`。`ORCA plugin create <dir> --template worker-panel` 可生成脚手架，包括协议、Worker、面板及两者的测试。示例 `hello-worker-panel` 还添加了设置和事件。

- 在双方都引入的文件（`src/protocol.ts`）中声明一次契约，写法为 `declare module 'orca' { interface PluginRequests { 'todos.list': { input: { done?: boolean }; output: Todo[] } } interface PluginPanelEvents { 'todos.changed': { count: number } } }`。已经声明的名称在两端都有类型，其他名称传输 JSON。
- Worker 用 `orca.panels.handle(name, async (input, { panel, signal }) => output)` 应答。`orca.panels.post(event, payload, { panel? })` 向该插件所有已打开的面板推送，或按请求里的 `panel.id` 推送给指定面板。应答为 JSON，最大 1 MiB。每条推送最大 256 KiB，每 10 秒最多 200 条。
- 面板通过 `plugin.request(name, input, { signal, timeoutMs })`（frame 用 `orca.plugin.request`）按需启动 Worker，通过 `plugin.on(event, handler)` 接收推送。拒绝原因可能是 `unknown_method`（无处理程序）、`timeout`（默认 30 秒，最多 120 秒。到时或面板关闭时终止处理程序的 `signal`）、`unavailable`（无 Worker），或处理程序抛出的 `code`。
- Worker 的 `main` 必须 `export default function activate(orca)`，不会调用具名的 `export function activate`。启动 Worker 时执行一次；如提供可选的 `export function deactivate()`，退出前会等待它完成。Worker 空闲时停止，下次收到命令、事件或面板请求时重新启动。
- `ORCA plugin dev request <dir|plugin-key> <name> --data '<json>'` 以与 `plugin.request` 相同的方式调用处理程序并打印应答，无需打开面板。

<a id="storage-settings-and-secrets"></a>

## 存储、设置和密钥

- 所有接口面共用插件的 `storage`（`storage:own`）、`settings`（`settings:own`）和 `secrets`（`secrets:own`）。每种接口的 `onDidChange(({ key }) => ...)` 都可由所有接口面接收。
- `atom('todos', [], { persist: 'storage' })` 按 atom 的键将其保存到存储中。Worker 读取 `orca.storage.get('todos')`，写入时会更新对应 atom。该数据不带版本。
- `contributes.settings`（配合 `settings:own`）声明用户可在 Orca 设置的该插件下编辑的设置，写法为`{ key, title, type: 'string'|'number'|'integer'|'boolean', default, enum,
  minimum, maximum, multiline, ... }`。`settings.get(key)` 读取用户设置的值，未设置则取默认值。

<a id="live-agent-status-in-a-panel"></a>

## 在面板中实时显示 Agent 状态

使用 `sandboxed-ui` 即可，所需能力为 `agent:read` 和 `workspace:read`。面板用 `on(...)` 接收工作区和 Agent 事件（frame 用 `orca.on`），无需 `contributes.events`。

1. 在 `setup(ctx)` 中执行一次 `host.call('agents.list')`，取得当前获得焦点的工作区中每个 Agent 的 `terminalId`、`title`、`agent`、`state` 和 `stateStartedAt`。
2. 将 `on('agent.status.changed', ({ terminalId, title, state }) => ...)` 传给 `ctx.subscriptions`，再用相应的 `terminalId` 更新表格行。这个 ID 由 `workspace.readContext` 列出，由 `terminal.sendText` 接收，Orca 自身的 ID 是 `paneKey`。
3. 也传入 `on('workspace.changed', ...)`，并再次运行 `agents.list`。它在订阅时立即触发一次，给出当前上下文。焦点转移、终端打开、关闭或重命名时也会触发，并在 `context` 中提供最新的 `readContext` 结果。
4. 把行数据保存在 atom 中，通过 `Table`（或 `List`、`ListItem`）渲染。用 `{ type: 'relative', at: stateStartedAt }` 单元格显示持续时间，Orca 会自动刷新，无需轮询。
5. 用 `mockHost({ results: { 'agents.list': { agents: [...] } } })` 和 `panel.emit('agent.status.changed', payload)` 测试。

<a id="reacting-to-events-in-a-worker"></a>

## 在 Worker 中响应事件

将每个事件列入 `contributes.events`（`{ "on": "<event>" }`），并声明 `references/events.md` 显示的能力，然后在 `activate(orca)` 中执行 `orca.events.on(event, handler)`。用 `ORCA plugin dev emit . <event> --data '<json>'` 向开发插件发送测试事件，或用 `mountWorker` 做单元测试（见 `references/workflow.md`）。

<a id="a-status-bar-item-a-worker-updates"></a>

## 由 Worker 更新的状态栏项

在 `contributes.statusBarItems` 中声明（`{ "id", "text"?, "icon"?, "tone"?, "tooltip"?,
"command"? }`、`engines.orca`、`>=1.4.248`）。静态项只需要 `declarative`。点击时会运行 `command`，它是该插件自己的 `contributes.commands` 之一。Worker 可用 `orca.host.call('statusBar.update', { id, text, tone, tooltip, visible })` 修改状态栏项。省略的字段保留原值，`visible: false` 会隐藏该项。用 `contributes.keybindings`（`{ "command", "key": "Mod+Shift+K" }`）为同一命令绑定快捷键。`ORCA plugin shot <plugin-key> --status-bar` 会保存绘有该项的状态栏 PNG。

<a id="changing-or-refusing-what-orca-does-hooks"></a>

## 通过钩子修改或拒绝 Orca 操作

为 `trusted-worker` 配置 `main`，在 `contributes.hooks` 中列出每个钩子（`{ "event": "terminal.send" }`），并把 `engines.orca` 设为至少 `>=1.4.248`。事件、结果及 `next` 允许修改的内容见 `references/host-api.md` 中的 Hooks。可从 `ORCA plugin create <dir> --template hook` 开始。

```ts
export default function activate(orca: OrcaWorkerApi) {
  orca.hooks.on('terminal.send', (event) => {
    if (event.text.includes('rm -rf /')) return { deny: 'blocked by my mod' }
    // Returning nothing passes the event on unchanged; `next({ ...event, text })` rewrites it.
  })
}
```

其他钩子包括 `workspace.create.before` 和 `.after`、`agent.launch.before`（修改命令行或添加 `env`，不会展示 Agent 自己的环境）、`agent.prompt.before`（改写 Orca 提交给 Agent 的提示词）、`agent.tool.before` 和 `.after`（Agent 发起工具调用时触发。Claude Code 会等待，因此 `{ deny }` 可以拒绝调用，`next` 可以修改其 `input`），以及 `editor.save.before`（保存时格式化，返回 `next({ ...event, text: formatted })`，或用 `{ deny }` 停止保存。自动保存不会触发钩子）。

Worker 在桌面端机器上运行。如果 `agent.launch.before` 钩子会把桌面端脚本路径或 Worker socket 加入命令，须保留 WSL、SSH 和 `runtime:` 上的启动参数。使用 `workspace.list`，仅当 `hostId` 为 `local` 或 null 且 `path` 不是 `\\wsl.localhost\`、`\\wsl$\` 或 `//wsl.localhost/` 路径时才改写，判断路径时忽略大小写。如果 `workspaceId` 为 null 或查不到对应项，也保留启动参数。当前还无法识别项目在 Windows 盘符上、Runtime 却在 WSL 中的情形。

返回 `{ deny }` 停止操作，不返回内容或返回 `next(event)` 表示放行。超过 2 秒或抛异常时，Orca 默认放行并记录日志（`ORCA plugin logs`）。如果守卫在异常时必须拒绝操作，把钩子声明为 `{ "event": "terminal.send", "onError": "deny" }`。先做决定，再等待其他调用。如果先执行 `await orca.host.call('notifications.show', …)` 再执行 `return { deny }`，前者可能抛异常或超时而放行。因此在作出决定后再统计拒绝次数（`void orca.host.call(...)`）。用 `(await mountWorker(worker)).hooks.fire('terminal.send', event)` 做单元测试，返回 `{ kind: 'continue', event }` 或 `{ kind: 'deny', reason }`；对已加载的开发插件运行 `ORCA plugin dev hook . terminal.send --data '<json>'` 会打印同样的决定。

<a id="a-rich-editor-with-a-library"></a>

## 用第三方库实现自定义编辑器

要基于 Canvas 或图表库开发 `sandboxed-ui` 自定义编辑器，可从 `ORCA plugin create <dir> --template editor` 开始。给编辑器设置 `"frame": "isolated"`（`engines.orca`、`>=1.4.248`），使浏览器客户端直接在 Source 中打开文件。插件没有打包器或网络访问能力。把第三方库的 ESM 构建产物复制到插件中，再映射它，见 `<script type="importmap">{ "imports": { "lib": "./vendor/lib.js" } }</script>`（每个脚本最多 16 MiB，每个 `.ts` 文件最多 1 MiB，不得使用 `eval`）。需要类型时，在复制的文件旁编写声明（`lib.js` 对应 `vendor/lib.d.ts`，`.mjs` 对应 `.d.mts`），只包含所用的导出项，并用相对路径导入。包拆分后的 `.d.ts` 文件被复制后通常无法解析。用 `references/host-api.md` 中的 `--orca-*` 变量设置样式，并在 `orca.on('theme', ...)` 时重新应用。Orca 不为编辑器维护撤销历史，Cmd/Ctrl+Z 由库自己的撤销功能处理。

```ts
// editor/sync.ts: the only code that talks to Orca; merge by id, never by array position.
export const start = () =>
  orca.document.session<Scene>({
    decode: (content) => (content.kind === 'text' ? JSON.parse(content.text) : { elements: [] }),
    encode: (scene) => ({ kind: 'text', text: JSON.stringify(scene) }),
    merge: (base, outside, mine) => mergeById(base, outside, mine)
  })
// editor/main.ts: `const doc = await start()`, then library.load(doc.value),
// library.onChange((scene) => doc.change(scene)), doc.onReplace((scene) => library.load(scene)).

// editor/sync.test.ts, run by `ORCA plugin test`:
import { assert, mockEditorHost, test } from 'orca/testing'
test('merges an agent write that lands while an edit waits', async () => {
  const host = mockEditorHost({ text: '{"elements":[]}' })
  const doc = await (await import('./sync.ts')).start()
  doc.change({ elements: [{ id: 'b' }] })
  host.replace('{"elements":[{"id":"a"}]}') // the agent writes first
  await host.flush() // as a save: conflict, merge, resend
  assert.deepEqual(JSON.parse(host.text ?? '').elements, [{ id: 'a' }, { id: 'b' }])
  doc.dispose()
  host.dispose()
})
```

`merge` 涵盖两种外部写入。第一种发生在编辑操作等待期间，合并基准为上一次被接受的值。第二种是标签页有未保存编辑时磁盘发生写入，基准为这些编辑开始时的磁盘文本。对单个编辑器视图中的本地文件，合并后标签页仍保持未保存状态，Orca 不显示提示条。没有 `merge` 时，外部写入会覆盖并丢弃草稿。有未保存编辑时发生磁盘写入，Orca 将显示 Reload/Overwrite 提示条。然后用 `ORCA plugin check <dir> --json` 检查入口加载的每个文件且不执行它，用 `ORCA plugin open <plugin-key> --editor <file>` 在真实文件上查看效果。`ORCA plugin shot <plugin-key> --editor <file> --theme dark` 会保存编辑器显示该文件时的 PNG，并保持文件内容。查看图片确认编辑器的表现。

<a id="driving-workspaces-terminals-and-agents-from-a-worker"></a>

## 从 Worker 操作工作区、终端和 Agent

`trusted-worker` 能像 `orca`CLI 一样在拥有工作区的主机上操作。`host.call('workspace.list')`（`workspace:read`）用于取得 ID、类型、路径和分支；先用 `terminal.create({ workspaceId, command })`（`terminal:send`），再用`terminal.read({ terminalId,
maxLines })`（`terminal:read`）读取输出；另有 `agent.launch({ workspaceId, agent: 'claude', prompt })`（`agent:launch`）。`workspace.open({ workspaceId })`、`editor.open({ workspaceId, path })`（工作区内的路径）和 `commands.run({ action })`（只能执行内置 `contributes.commands[].action`，不会执行插件替代命令）需要 `workspace:write` 及桌面应用。面板不具备这些接口。

<a id="replacing-one-of-orcas-own-actions"></a>

## 替换 Orca 的内置操作

为 Worker 命令指定 `"replaces": "view.tasks"`（声明式 `action` 可以引用的任意操作，见 `engines.orca`、`>=1.4.248`），并通过 `orca.commands.register` 注册。通过快捷键、命令面板或菜单触发该操作时，Orca 会运行 Worker 命令。如果 Worker 失败或耗时超过 2 秒，Orca 会运行内置操作。要在命令中包装原操作，调用 `orca.host.call('commands.run', { action: 'view.tasks' })`（`workspace:write`），它始终执行内置实现。用户可以在该插件的页面重新启用替代操作。
