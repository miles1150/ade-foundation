<a id="layout-wire-samples"></a>

# 布局传输协议样本

收录 `session.tabs` 记录、`layout.subscribe` 帧和 `layout.apply` 请求，每个协议版本独立存放。`layout-reads.json` 保存读取端处理每一帧后应持有的完整已发布布局，以及读取端据此得到的工作区。

- **当前实时样本**来自 `wire-sample-scenario.test-fixture.ts`。它通过真实的布局命令构建一个会话，再用当前代码发布布局并计算差异。帧覆盖标签页、窗格树、绑定关系、编辑器文件和浏览器标签页记录的设置与移除。
- **只追加。** 切勿编辑或删除已录制的目录。当前实时样本与 `RECORDING` 不同时，`wire-samples.test.ts` 会失败。如需修改协议，将 `RECORDING` 设为新名称（`after-<last shipped release>`），运行 `ORCA_RECORD_WIRE_SAMPLES=1 pnpm test src/shared/workspace-layout/wire-samples/wire-samples.test.ts`，然后对新目录运行 `pnpm exec oxfmt --write`。录制器会拒绝写入已有目录。
- **当前代码必须能读取全部录制。** `wire-sample-checks.ts` 解析每条 `layout.apply` 请求，逐帧归并数据，并在每帧后将读取端持有的布局及对应工作区与 `layout-reads.json` 逐字段对比。当前的 `session.tabs` 记录仍须携带所有录制过的字段。
- **上一发行版必须能读取全部录制及当前实时样本。** `layout-owner-v2` 分支的 `config/scripts/ci/layout-owner/check-wire-samples-with-release.mjs` 由该分支的功能启用流水线执行，用发行版的读取代码做同样的验证。每次发布后更新流水线里的标签。如果较新的录制增加了某个字段，而旧发行版按设计会丢弃它，检查会报出该字段，此时须显式允许。旧客户端通过绑定到 Store 的代码读取 `session.tabs`，因此这个方向由 `layout-owner-v2` 分支的 `tests/layout-owner-e2e/layout-compat-old-phone-on-new-server.spec.ts` 覆盖。
