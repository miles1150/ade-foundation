<a id="orca-orchestration"></a>

# Orca 编排

此入口文档通过当前会话所用的 Orca 可执行文件加载与其版本匹配的指南。

用户要求使用 Orca 编排时，切勿用 Orca 以外的子代理工具替代。

<!-- shared: resolver -->

<a id="load-the-version-matched-guide-before-running-orca-commands"></a>

## 执行 Orca 命令前加载对应版本的指南

```text
ORCA skills get orchestration
```

此命令输出精简版指南，版本与后续命令实际使用的二进制文件一致。指南涵盖本机 Coordinator 的日常流程和受派 Worker 的职责。遇到需要按条件判断才能操作的场景，例如选择远程运行位置、释放结果不明时的恢复，或工作涉及更复杂的任务依赖图时，只加载对应章节指定的参考文档。执行 `ORCA skills get orchestration --reference references/<file>.md`，可用 `--references` 列出参考文档。如果二进制文件不接受 `--reference`，则运行 `ORCA skills get orchestration --full`，读完指定的内置参考文档后再操作。

<!-- shared-omit: no-guessing -->

对于指南未覆盖的命令或参数，请查看所选可执行文件的 `--help`。Orca 忙碌或正在重启时，偶尔会短暂返回 `runtime_unavailable`。等几秒后重试即可。如果要重试会修改状态的命令，先检查它是否已经生效，并复用错误中给出的请求 ID。`ORCA open` 可能把 Orca 窗口置于前台，遮挡用户正在使用的窗口。切勿用它重试失败的命令。只有用户要求打开 Orca，或确认 Orca 已停止运行时才执行它。确认条件为 `ORCA status --json` 返回 `result.app.running: false` 且没有 `result.app.restarting`，或经过约 30 秒的重试后，所有命令（包括 `ORCA status`）仍无法连接。命令返回 `runtime_access_denied` 时，说明连接被沙盒拦截。请提升权限后重新执行该命令，切勿执行 `ORCA open` 或重启 Orca。如果 CLI 不识别 `skills get`，说明更新 Orca 即可恢复指南。此时用 `--help` 进行只读查询，切勿猜测未受支持的命令。
