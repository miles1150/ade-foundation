<a id="e2e-tests"></a>

# E2E 测试

<a id="build-and-run"></a>

## 构建和运行

- `ORCA_BACKGROUND_LAUNCH=1 pnpm run test:e2e` 以 `--mode e2e` 构建，暴露 `window.__store`。
- 迭代时先用 `pnpm exec electron-vite build --mode e2e` 构建，再在产物仍对应当前代码时执行 `ORCA_BACKGROUND_LAUNCH=1 SKIP_BUILD=1 pnpm run test:e2e …`。普通构建不暴露 `window.__store`。如果测试等待该字段而超时，先用 E2E 模式重建，再考虑修改测试框架。

<a id="choose-the-test-boundary"></a>

## 选择测试范围

- 在 `src/renderer/src/store/slices/*.test.ts` 中用 `createTestAppStore()` 测试纯 Store 逻辑。实际 UI 事件、IPC、持久化或重启，以及 Electron 生命周期交互使用 E2E 测试。
- 用 `window.__store` 准备测试状态，通过 DOM（`getByRole`、`toBeVisible`、`toHaveText`）断言用户看得到的行为。只写入状态再读回，无法发现渲染问题。通过 CDP 操作的隐藏渲染进程也遵循这一规则。

<a id="layout-changes"></a>

## 布局变更

- 重构终端拓扑必须保留现有行为，或修复明确指出的缺陷。布局预言机和一致性校验程序已退役，目前无法用它们做自动化回归检查。
- 用 `node config/scripts/static-analysis/repository-layout/check-workspace-layout-rules.mjs <userDataDir>` 检查配置档案。
