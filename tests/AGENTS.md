<a id="automated-app-launches"></a>

# 自动化启动应用

- 所有测试和代理启动的应用均须设置 `ORCA_BACKGROUND_LAUNCH=1`。使用 [`orca-app.ts`](e2e/desktop/electron-fixtures/orca-app.ts) 或 [`orca-restart.ts`](e2e/desktop/electron-fixtures/orca-restart.ts)。如果直接调用 `electron.launch()`，必须显式传入该环境变量。
- 保持窗口隐藏，通过 Playwright CDP 操作渲染进程。严禁在用户桌面显示窗口、抢占焦点或激活应用。`@headful` 用于需要实际屏幕像素的测试，含此标记也不能激活前台窗口。严禁在用户桌面设置 `ORCA_E2E_FOREGROUND=1`。
- 涉及系统原生焦点或可见窗口的测试，只在隔离显示环境或 CI 中运行。
- 修改启动策略代码后，先重建再启动。使用过期包装器无法保证启动行为。
