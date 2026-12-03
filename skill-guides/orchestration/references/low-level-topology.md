<a id="low-level-topology"></a>

# 底层编排拓扑

```text
ORCA terminal create --worktree active --title <task_name> --command "<agent_command>" --json
ORCA terminal wait --terminal <handle> --for tui-idle --timeout-ms 60000 --json
ORCA orchestration dispatch --task <task_id> --to <handle> --inject
```

要把 Task 分派给并非由 Orca 启动的终端或聊天会话，执行以下命令。

```text
ORCA orchestration worker-start --task <task_id> --terminal <handle> --json
```
