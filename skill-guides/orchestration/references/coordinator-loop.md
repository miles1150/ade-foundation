<a id="coordinator-loop"></a>

# Coordinator 工作循环

<a id="task-dags"></a>

## Task 依赖图

Task 必须归属一个 Run，因此先创建 Run。需要同时改动同一批文件的 Worker 应分配到不同工作区。

```text
ORCA orchestration run-create --environment local --objective "<goal>"
ORCA orchestration task-create --environment local --spec "<dependent work>" --deps <json_array>
ORCA orchestration task-list --environment local --ready --brief
ORCA orchestration worker-start --environment local --task <task_id> --worktree current --agent <agent>
```

每次被唤醒时，启动 `task-list --ready` 列出的 Task。

<a id="several-runs"></a>

## 同时处理多个 Run

再次执行 `run-create` 会保留此前的 Run，之前 Run 的消息仍能唤醒你。省略 `--run` 的命令默认使用最新的 Run，操作较早的 Run 时请传入 `--run <id>`。`run-use` 只保留指定的 Run。
