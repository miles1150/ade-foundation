<a id="plugin-dev-loop-shots-tests-and-checks"></a>

# 插件开发、截图、测试与检查

本文是 `orca-plugin-authoring` 指南配套的手写参考。`ORCA` 代表已确认的 Orca 可执行文件。传入 `--json`，按 `error.code` 的值判断后续操作。

## dev watch

`ORCA plugin dev watch <dir> [--check] [--shot <out-dir> [--shot-panel <id>]] [--approve <fp>] --json` 会加载插件目录、刷新 `.orca/types`，并逐行输出 JSON 对象。

- `loaded`、`unloaded`、`disconnected`、`warning`。
- `log` 记录面板、编辑器和 Worker 的输出。控制台错误和未捕获异常以 `[frame] <file>:<line>:<col> <message>` 显示在你的源码位置，并去掉 `Array.forEach (<anonymous>)` 等引擎栈帧。同一次重载中的重复 `[frame]` 行只打印一次，同时到达的副本数记为 `count`，显示为 `×N`；后续副本在下一次重载或监听结束时合并为一条 `repeat: true`，带上 `count`。
- `reloaded` 出现在当次重载日志之前。另有 `status`，在 `errored` 或 `invalid` 中带有错误信息。
- `approval` 表示编辑请求新增访问权限，其中带有给用户看的 `dev reload … --approve` 命令。监听会继续运行，不会自动授权。
- 传入 `--check` 时用 `check` 输出检查结果。首次加载和每次重载后都会运行 `orca plugin check`，结果有 `panels` 和 `editors`（检查每个自定义编辑器，但不会执行编辑器）。除非 Orca 同时运行了插件，否则 `ok` 为 false。`checkOk` 只表示检查结果；`pluginStatus` 和 `pluginError` 来自 Orca 的运行报告。
- 传入 `--shot` 时用 `shot` 输出 `{ path, width, height, settled, errors }`，对象是启动时打开的面板（默认第一个，也可用 `--shot-panel <id>` 指定）。请查看 PNG。`shot_skipped` 表示用户切走了侧栏，保持现状，用户重新显示该面板后会恢复截图。

首次加载需要授权时，命令打印一行错误并以 `3` 退出。用 `--approve` 重新运行。按 Ctrl-C 仍会卸载该次被拒绝的尝试所添加的目录。Ctrl-C 只卸载当前监听加载的内容，再按一次会立即退出。

未运行监听时可用 `ORCA plugin logs <plugin-key> --json` 获取同样的输出行，用`ORCA plugin restart
<plugin-key>`重新运行 Worker 的启动代码，用 `ORCA plugin dev reload <dir>` 补处理漏掉的保存或重新检查改过的命令和快捷键，以及使用 `ORCA plugin dev unload <dir>`。

<a id="seeing-and-showing-the-panel"></a>

## 检查和展示面板

- `ORCA plugin shot <plugin-key> [--panel <id>] [--theme light|dark] [--width <px>] [--out <png>] --json` 会等待面板用当前代码绘制完毕。对组件面板，还会等待宿主调用（包括 `plugin.request`）返回并重绘，最多额外等待 3 秒。随后保存裁切到面板范围的 PNG 并返回`{ path, width, height, theme, themeApplied, themeReason?, settled,
  errors, pendingRequests?, actions?, restored? }`。在插件目录内运行时，默认保存到其中的 `.orca/shots/<plugin-key>-<panel>.png`，否则保存在 `<cwd>` 中。`pendingRequests` 大于 0 说明还有 Worker 未应答，PNG 可能显示加载状态。要检查较窄的 `--width` 及两种主题。`--theme` 只在 Orca 窗口隐藏或最小化时生效，否则 `themeApplied` 为 false 并附带 `themeReason`，用户屏幕上的内容不会重绘。
- `--act '<json>'` 在截图前用测试工具包的操作驱动组件面板。支持`[{"type":{"label":"New task"},"text":"Ship","submit":true},{"press":{"text":"Add"}},
  {"select":{"label":"View"},"value":"done"},{"toggle":{"label":"Hide done"}}]`（最多 20 项，查询接受 `text`、`label`、`testId`、`type`、`role`），也支持 `{"slide":Q,"value":7}`。Table 支持 `{"sort":Q,"column":"name"}`、`{"selectRows":Q,"keys":["a"]}`、`{"activateRow":Q,"key":"a"}`、`{"loadMore":Q}`，Tree 支持 `{"expand":Q,"key":"src"}`、`collapse`、`selectItem`、`activateItem`（同样使用 `key`）。每项操作都经过 Orca 自己的控件，并等待面板重绘和宿主调用返回。`actions` 为每项操作提供一个 `{ ok, error? }`。首次失败后跳过剩余操作并以 1 退出。截图后，面板 atom 会恢复，包括已持久化的值。若期间发生重载，`restored` 为 false。处理程序在其他位置产生的修改不会回滚，例如 `plugin.request` 写入 Worker 存储的内容会保留。此功能要求 Orca 窗口隐藏或最小化，避免在用户操作时点击界面，而且拒绝 HTML 面板。模拟操作不具备真人点击的权限，Link 的 href 不会打开，`shell.openExternal` 和 `files.saveAs` 会被拒绝。
- `ORCA plugin shot <dir> --scenario <name> [--panel <id>] [--theme] [--width] [--out]` 截取面板 `<entry>.check.ts` 中的一个场景。CLI 采用 `plugin check` 的渲染方式，让面板和 Worker 在替代宿主上运行，因此场景数据不会触及真实面板、存储、设置或 Worker。Orca 在独立于插件的预览中绘制该树并截图，不打开或切换侧栏。它与 `plugin check` 一样在本机的沙盒外执行插件代码。场景键只对开发版插件有效，且须在插件目录中执行。结果增加 `replay: true` 和 `scenario`，`errors` 包含渲染报告。未知的场景名会失败并列出有效场景。截图为静态画面，宿主控制的控件值以树的 props 为初始值，图片用占位符显示。不支持 `--act`，只能在本机运行（不能使用 `--environment`），Orca 窗口须隐藏或最小化。默认文件为 `.orca/shots/<plugin-key>-<panel>.<scenario>.png`。
- `ORCA plugin open <plugin-key> [--panel <id> | --editor <file>]` 会在右侧栏显示面板，或在插件的自定义编辑器中打开文件。二者都不会抬升窗口。`--editor` 在文件所属的工作区中打开文件，按真实路径判断，例如 `/tmp` 就是 `/private/tmp`。若没有所属工作区，则先把文件所在目录打开为 Folder Workspace。

<a id="seeing-and-driving-a-custom-editor"></a>

## 检查和操作自定义编辑器

编辑器开发循环如下。修改编辑器代码（`dev watch` 时重载），运行`ORCA plugin shot <dir> --editor <file> [--theme light|dark] [--width <px>] [--height <px>]
[--act '<json>'] --json`，然后查看 PNG。该命令按 `plugin open --editor` 的方式打开文件，重新加载编辑器，等待它通过 `orca.document.get` 或 `onDidChange` 请求文档、收到文档并绘制，再从隐藏窗口截取编辑器本身。`--act` 会按编辑器自身的 CSS 像素输入真实操作，支持`[{"click":[200,150]},{"drag":[[200,150],[400,300]]},
{"key":"r"}]`；`key` 接受 `Enter` 等键名和可选的 `"modifiers":["meta"]`。每项操作绘制完成后才处理下一项，且窗口必须隐藏或最小化。截图不会修改文件。`--act` 在之后会被清理的临时 Folder Workspace 中操作副本；`--in-place` 则操作原文件并保留其标签页。没有模拟操作的截图会关闭自己打开的标签页。编辑仅将标签页标为有未保存修改，如同日常键入。要写入磁盘，在 `--in-place` 的 `--act` 末尾用 `{"key":"s","modifiers":["meta"]}`（Linux 和 Windows 使用 `"control"`）。每次执行 `key` 前，Orca 会让编辑器的 guest 获得焦点，以便 Canvas 持续接收按键。编辑器抛异常、被内容策略拦截，或 5 秒内未请求文档时，命令以 1 退出并列出 `errors`，仍会写出 PNG。主题和尺寸会恢复。默认文件为 `.orca/shots/<plugin-key>-<editor>.png`。

`ORCA plugin shot <dir> --status-bar [--theme light|dark]` 截图 Orca 的状态栏，可查看插件的状态栏项；`--window` 截图整个窗口。二者都从隐藏窗口获取截图，默认文件分别为 `.orca/shots/<plugin-key>-status-bar.png` 和 `-window.png`。

- 两个命令都需要桌面应用和一个工作区。如果隐藏窗口中没有显示工作区，截图会在其中选中本机的一个工作区。截图不会切换当前视图。Orca 正在显示设置或其他全屏页面时，会以 `no_workspace` 失败。桌面应用或工作区不可用时，使用 `plugin check`。
- 在 Orca 源码检出目录中，执行 `pnpm run build:cli` 和 `pnpm run build:electron-vite` 后，`ORCA` 对应 `node config/scripts/orca-dev.mjs`。`ORCA open` 启动该检出目录的开发应用，`ORCA_BACKGROUND_LAUNCH=1` 使窗口保持隐藏。CLI 没有退出命令。要关闭隐藏的开发应用，结束命令行参数指向该检出目录的 Electron 进程。

<a id="events"></a>

## 事件

`ORCA plugin dev emit <dir|plugin-key> <event> --data '<json>'` 按真实规则触发测试事件。开发插件必须已获批准并具备事件所需的能力，事件载荷须通过 Schema 校验。Worker 在 `contributes.events` 中列出此事件后即可收到。已打开的各面板调用 `orca.on(event, …)` 后也能收到。没有监听者时会拒绝触发。处理程序的错误会以 `log` 行出现。

`ORCA plugin dev request <dir|plugin-key> <name> --data '<json>'` 按面板 `plugin.request` 的方式调用 Worker 的 `orca.panels.handle(name, …)` 处理程序，并打印 `{ pluginKey, name, result }`。开发插件必须已获批准且具备 `main`，Worker 会按需启动。失败时返回 `plugin_request_failed`，Worker 的错误码位于 `error.data.requestCode`（如 `unknown_method`、`timeout`）。`--panel <id>` 设置调用方面板的 ID，`--timeout-ms` 设置处理程序的截止时间。

<a id="test-and-check"></a>

## test 和 check

这两个命令都在本机 Orca 沙盒之外执行插件代码。只对可信代码运行。

- `ORCA plugin test [dir] --json` 用 `node:test` 或插件自己的 Vitest 运行所有 `*.test.ts(x)`，也运行 `.mts`、`.js(x)` 和 `.mjs`，跳过 `node_modules`、`.orca`、`dist` 及点号开头的目录。stdout 输出为 `{ ok, result: { runner, code, node: 'system' | 'orca', files } }`，退出码由测试运行器决定（`plugin_tests_failed`）。
- `ORCA plugin check [dir] --json` 先验证，再按 Manifest 赋予的能力，对每个组件面板在替代宿主中渲染一次。检查包括抛出的异常（`file:line:col`）、Orca 会拒绝的布局、会丢弃的 props，以及会拒绝的宿主调用（即使面板捕获了异常，仍会发出 `host refused …` 警告）。配置了 Worker（`main`）时，先将 Worker 挂载到同一宿主，使面板的 `plugin.request` 能到达其 `orca.panels.handle` 处理程序。Worker 启动失败会记为 `worker (<file>): …` 问题。每个结果都有 `summary`，记录标题、提示、空态、表格尺寸和所选标签页等绘制内容。传入 `--json` 可查看完整 `tree`。请阅读结果，确认每个场景显示正确。退出码为 `0`、`1``plugin_check_failed`、`2` 表示无效。

完整的测试工具包 API 由当前 Orca 生成，见 `references/testing.md`。

<a id="check-fixtures"></a>

### 检查 Fixture

如果面板没有场景，检查会用空宿主渲染，既没有 Agent，也没有存储。请把场景放在面板入口旁（`src/panel.tsx` 对应 `src/panel.check.ts`）。检查会为每个场景在带 Worker 的全新宿主中渲染一次，并以 `scenario` 标记结果。

```ts
import { defineCheck } from 'orca/testing'

export default defineCheck({
  empty: {},
  busy: {
    results: {
      'agents.list': {
        agents: [
          {
            terminalId: 't1',
            title: 'Claude',
            agent: 'claude',
            state: 'working',
            stateStartedAt: 0
          }
        ]
      }
    },
    settings: { notifyOnBlocked: true },
    events: [
      {
        event: 'agent.status.changed',
        payload: {
          workspaceId: null,
          paneKey: 'p',
          terminalId: 't1',
          state: 'blocked',
          receivedAt: 0
        }
      }
    ]
  }
})
```

- 场景接受 `mockHost()` 选项（`results`、`requests`、`storage`、`settings`、`secrets`、`capabilities`），还接受与 `mount()` 相同的 `persisted` 和 `theme`，以及首次绘制后依序发送的 `events`。`requests` 模拟指定的名称，其余名称交给 Worker。
- 为值得查看的状态各添加一个场景，例如空态、忙碌状态、错误应答（`results` 中的 `hostError(code)`）。
- Orca 本身不会加载 `*.check.ts`。它可以导入 `orca/testing`。

<a id="panels-with-orcatesting"></a>

### 用 orca/testing 测试面板

把测试放在面板旁（`src/panel.test.tsx`；组件模板会生成一个）。

```tsx
import { afterEach, assert, mount, test, type TestPanel } from 'orca/testing'
import * as panelModule from './panel'

let panel: TestPanel | undefined
afterEach(() => panel?.unmount())

test('adds a task', async () => {
  panel = await mount(panelModule, { persisted: { plugin: { todos: [] } } })
  await panel.type({ label: 'New task' }, 'Ship it', { submit: true })
  assert.ok(panel.find({ role: 'button', text: /Ship it/ }))
  assert.equal(panel.valueOf({ label: 'New task' }), '')
  assert.deepEqual(panel.errors, [])
})
```

- `mount(module, { host, theme, locale, visible, panelId, persisted })` 运行 `setup`，完成绘制后兑现 Promise。每次挂载都会重置所有 atom，且一次只挂载一个面板。`stored(value,
  version)`可以填充旧版本写入的数据，用来测试 `migrate`。
- `find`（返回最内层匹配项或 `null`）和 `findAll` 接受 `type`、`role`、`text`、`label` 或 `testId`（元素的 `key`）。`text` 和 `label` 要求精确匹配，部分匹配时使用 RegExp。
- `press`、`type(el, text, { replace?, submit? })`、`submit`、`toggle`、`select(el, value)` 会等渲染、宿主调用和持久化写入稳定后兑现 Promise。用 `await` 等待，切勿用 sleep。`valueOf`、`tree()`、`errors`、`warnings`、`persisted` 用于检查结果。
- `mockHost({ capabilities, results, requests, storage, settings, secrets })`（作为 `host` 传入）会像 Orca 一样拒绝未声明的能力、无效参数，以及缺少 `press` 的 `shell.openExternal` 或 `files.saveAs`。`results` 可能抛出 `hostError(code)`。`callsOf(method)` 和 `host.data()` 可读回调用和数据。`requests` 为 `plugin.request` 模拟 Worker，`panel.post(event, payload)` 是 Worker 推送，`panel.emit` 是 Orca 事件。
- `panel.refusals` 及 `host.refusals` 会列出 Orca 将拒绝的调用及对应的 `code`，包括代码已捕获的错误。断言它是 `[]`。
- 挂载模块。不得直接调用其默认导出。控件只有 `value` 而没有 `onChange` 时是只读的，因此对它执行 `type` 或 `toggle` 会抛异常。

<a id="workers-with-orcatesting"></a>

### 用 orca/testing 测试 Worker

`mountWorker(main, { host, events, commands })` 以 `mockHost` 作为后端，使用 Orca 的 Worker`orca` 调用模块默认导出的 `activate(orca)`，并按 Orca 的方式加载 `.ts` 主入口。

```ts
import { assert, mountWorker, test } from 'orca/testing'
import * as main from './worker'

test('answers the panel and notifies on blocked agents', async () => {
  const worker = await mountWorker(main)
  assert.deepEqual(await worker.request('todos.list'), [])
  await worker.emit('agent.status.changed', {
    workspaceId: null,
    paneKey: 'tab-1:pane-1',
    state: 'blocked',
    receivedAt: 1
  })
  assert.equal(worker.host.callsOf('notifications.show').length, 1)
  assert.deepEqual(worker.refusals, [])
  await worker.deactivate()
})
```

- `activate(orca)` 必须是模块的默认导出。事件、命令和能力默认取自 Manifest，可通过 `mountWorker(main, { host, events, commands })` 覆盖。
- `emit` 只分发 `contributes.events` 列出的事件，会校验载荷并等待每个处理程序完成。`request(name, input, { panel })` 相当于面板发出的 `plugin.request`，由 `orca.panels.handle` 应答。`posts` 记录 `orca.panels.post`，`command(id, args)` 运行已注册的命令，`logs` 保留 `orca.log` 行，`refusals` 记录 Orca 会拒绝的宿主调用（断言为 `[]`），`deactivate()` 运行模块的 `deactivate`。
- 用 `mockHost({ storage, settings, secrets })` 初始化存储、设置和密钥，用法与 `{ host }` 相同。同一宿主上挂载的面板会看到相同的数据。
