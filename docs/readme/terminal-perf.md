# 终端性能报告

渲染终端性能测试程序、规模测试运行器和按需工作流均已退役。过去的告警目前没有等效替代方案，也没有当前通过的基准测试。仍可用 `test:e2e:terminal-perf:summarize`、`test:e2e:terminal-perf:check-report` 和 `test:e2e:terminal-perf:html-report` 查看既有报告。这些工具只分析历史数据。

<a id="historical-runs"></a>

## 历史运行记录

夜间调度于 2026-10-28 移除。至少从 2026-10-18 起，它每晚都失败，因为工作流运行在 Blacksmith 上，而实际呈现帧的检查拒绝了该环境，JSON 报告又掩盖了错误。

此后首次触发托管运行（运行编号 40632739161）时，有五个场景通过。随后，“50 个受 ACK 背压的 OpenCode PTY 下仍保持交互响应”场景失败：打字延迟中位数为 104 ms，超出 75 ms 预算，其余场景被跳过。应先在本地复现，再判断它是回归还是 4 vCPU 运行器的限制。
