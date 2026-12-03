# 组件 Fixture

单独渲染一个渲染进程组件并进行无头截图，通常约一秒便可完成，无需启动 Electron。展示型 UI 改动可用它快速验证。依赖应用真实状态、IPC、终端或窗口外框的改动，请用 `$electron` 技能。

<a id="writing-a-fixture"></a>

## 编写 Fixture

在组件旁新建 `*.fixture.tsx`。每个通过 `defineFixture` 构建的具名导出对应一个 Fixture。

```tsx
import { defineFixture } from '../../component-fixtures/component-fixture'
import { DeleteWorktreeDirtyChangeHint } from './DeleteWorktreeDirtyChangeHint'

export const dirty = defineFixture({
  width: 360,
  render: () => <DeleteWorktreeDirtyChangeHint changeCount={3} checkState="checking" />
})
```

可选字段如下。

- `store` 为渲染前合入 Store 的部分 `AppState`。Store 初始值来自各 slice 的默认值和 `getDefaultSettings()`。
- `setup()` 在渲染前运行，例如可覆盖某个 `window.api` 方法。
- `interact(frame)` 在首次绘制后运行，例如可点击触发器，让截图包含已打开的浮层。通过 Portal 挂载到 `<body>` 的内容（浮层、菜单和对话框）也会出现在截图中。
- `width` 是框架宽度，单位为 CSS 像素。高度始终随内容调整。

Fixture ID 取 `src/renderer/src/` 下的相对路径，去掉 `components/` 前缀和 `.fixture.tsx` 后缀，再接上导出名称。例如 `sidebar/DeleteWorktreeDirtyChangeHint:dirty`。

每个 Fixture 都在 `I18nProvider`、`TooltipProvider` 和主题样式类中渲染。`window.api` 使用 Web 客户端的 Preload 桥接层（`installWebPreloadApi`），且没有配对任何 Runtime。需要 Runtime 的调用会被拒绝，没有 Web 实现的命名空间会返回 Web 回退默认值。Web 客户端标记被清除，因此组件渲染桌面端分支。

Fixture 仅供开发使用。Fixture 浏览工具通过 `import.meta.glob` 加载它们，生产构建不会引入该工具。Oxlint 会拒绝静态导入 `*.fixture` 模块。

<a id="screenshots"></a>

## 截图

```bash
pnpm fixtures:shot sidebar/DeleteWorktreeDirtyChangeHint:dirty   # one fixture
pnpm fixtures:shot sidebar/DeleteWorktreeDirtyChangeHint --theme both   # every fixture in a file, both themes
pnpm fixtures:shot 'ui/*' --scale 2   # glob, at 2x
pnpm fixtures:shot --list
pnpm fixtures:shot --stop
```

PNG 保存到 `.cache/fixtures/`（可用 `--out` 覆盖），命令会打印图片路径。用图片查看工具打开即可。每个 Fixture 的渲染错误和页面控制台错误都会输出，任何失败都会使命令以非零状态退出。

首次调用会启动一个独立的后台服务，包括 Vite（`config/vite.fixtures.config.ts` 继承 `vite.web.config.ts`）和一个无头 Chromium。首次调用耗时 10–20 秒，之后每张图约 100 毫秒。修改源码后第一次截图因页面重载需要 1–2 秒。Fixture 脚本变动时服务会自行重启，空闲 20 分钟后退出。

Chromium 按以下顺序查找。`ORCA_FIXTURES_BROWSER`（可执行文件路径）、Playwright 管理的 `chromium-headless-shell`、已安装的 Chrome 或 Edge。所有选项均在无头模式下运行，截图时不会打开窗口或抢占焦点。

<a id="browsing"></a>

## 浏览 Fixture

`pnpm dev:fixtures` 启动供人工浏览的界面。打开 `/fixtures` 查看索引，或用 `/fixtures?id=sidebar/DeleteWorktreeDirtyChangeHint:dirty&theme=light` 查看单个 Fixture。

## MCP

`.mcp.json` 注册了 `orca-component-fixtures`，即位于 `config/scripts/component-fixtures/fixtures-mcp-server.mjs` 的 stdio 服务。它提供两个工具。

- `list_fixtures({ filter? })`
- `screenshot_fixture({ id, theme?, scale? })`，在响应中附上 PNG（最多 6 张）及对应路径。
