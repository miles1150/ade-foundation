<a id="placement-and-remote-execution"></a>

# 运行位置与远程执行

支持 Folder Workspace。`new-child` 和 `new-top-level` 创建的是 Git Worktree，不能用于 Folder Workspace，也不得在用户的文件夹中执行 `git init`。从包含多个仓库的 Folder Workspace 执行 `new-child` 时，新 Worktree 会挂在该文件夹下，须用 `--repo` 指定用于创建 Worktree 的 Git 仓库。

本地 `current`、`new-child` 和 `new-top-level` 都使用调用方所属项目。`new-child` 还会以调用方的工作区为父级。在同一个 Git 项目内操作时，省略 `--repo`。从 Folder Workspace 使用 `new-child` 或 `new-top-level`、有意指定其他项目，或在配对服务器上创建时，才传入该参数。判断项目应以调用方所在项目为准，应用当前显示的项目可能不同。直接执行 `worktree create` 时同理，同一项目内省略 `--repo` 或 `--project`，在当前工作区下创建子工作区则使用 `--parent-worktree active`。

```text
# Child of the current worktree.
ORCA orchestration worker-start --environment local --task <task_id> --worktree new-child --agent <agent> --setup run

# On a connected server, nested under your workspace; the Run stays on yours.
ORCA orchestration worker-start --task <task_id> --on <server> --worktree new-child --repo id:<repoId> --name <name> --agent <agent> --setup run

# On a connected server, with no parent.
ORCA orchestration worker-start --task <task_id> --on <server> --worktree new-top-level --repo id:<repoId> --name <name> --agent <agent> --setup run
```

使用 `--on` 时，`new-child` 和 `new-top-level` 都需要通过 `--repo` 指定服务器上的项目。用该服务器 `project setups` 列表对应行里的 `id:<repoId>`（见下方“选择机器”）。`new-child` 会把服务器的 Worktree 挂在本机工作区下。旧版 Orca 服务器如不支持跨机器挂载，仍可在顶层启动 Worker，回执里的 `warning` 会说明这一点，该 Worker 可照常使用。`current` 不能与 `--on` 同时使用。

`--name` 为可选项。省略时 Orca 会按无名工作区的默认方式选名，并在启动输出中给出创建的工作区名称。

启动后，只用 Dispatch ID 联系远程 Worker。不要用终端句柄。如果服务器上的终端正在处理另一实例 Orca 的 Task，发给该终端的消息会被拒绝且不会发送，应联系该 Task 的 Coordinator。

<a id="which-machine"></a>

## 选择机器

以下情况按本节选择机器。用户本次或在这个 Run 中早些时候为项目指定了机器，工作涉及其他项目，或者当前工作区没有关联项目。其他情况下可跳过，`current` 和 `new-child` 会在当前位置运行。

第 1 至 4 步用于确定新 Worktree 的创建位置。在现有工作区内工作时跳过这几步，Folder Workspace 也一样。在自己的工作区使用 `--worktree current`，在用户指定的现有工作区使用其精确选择器。本机加 `--environment local`，服务器上加 `--on <server>`，两种情况都不传 `--repo`。如果该机器无法解析选择器，停止并告知用户。然后按第 5 步记录。

只有 Coordinator 可以把工作安排到另一台机器。如果你是被分派的 Worker，不要传 `--on`，由 Coordinator 决定运行位置。

1. 查看主机。执行 `ORCA host list --json`。`kind: local` 是 CLI 所在的机器，`kind: environment` 是配对服务器，用 `--on <name>` 定位。两台服务器同名时用 ID。如果用户给出的名称匹配多行，例如 SSH 目标和配对服务器同名，须请用户明确指的是哪一台。

2. 查找项目。每份列表仅覆盖响应查询的 Orca 实例，因此要逐台查询。可在一条 shell 命令中查询所有服务器。

   ```text
   ORCA project setups --environment local --json      # this machine
   ORCA project setups --environment <id> --json       # once per paired server
   ```

   `--environment local` 将命令固定在本机执行，即使 shell 中的 `ORCA_ENVIRONMENT` 或配对码选中了别处。否则查询可能由服务器响应，看起来却像本机结果。`<id>` 使用该服务器 `kind: environment` 行里的 `id`。不要加 `--host runtime:<id>`，它会过滤掉服务器上的 SSH 记录。如果当前 shell 设置了 `ORCA_PAIRING_CODE` 或 `ORCA_REMOTE_PAIRING`，先取消，再查询服务器。

   用 `projectId` 匹配项目，例如 `github:owner/repo`。用名称匹配时，所有机器的结果中必须只对应一个项目 ID，否则请用户明确。`repo:<…>`ID 仅存在于一台主机。一条记录能用于创建新 Worktree 的条件是 `setupState` 为 `ready`、`repoId` 非空、`kind` 不为 `folder`，且 `hostId` 为 `local`（即响应查询的机器）。其他 `local` 记录表示项目已登记但无法使用。`hostId` 为其他值时，该行描述 SSH 目标，不能在该目标上通过启动命令创建 Worktree。

   只有拿到完整、成功返回的列表，才能认定项目在该机器上不存在。服务器查询失败时，把它记为未核实并记录原因，如 `remote_runtime_unavailable`、`runtime_timeout`、`runtime_environment_asleep`、`incompatible_runtime`，或响应被拒绝、截断。如果 `invalid_argument` 是选择器有误，先修正命令再查。

3. 按顺序选择。以第一条适用的规则为准。规则如要求停止或询问，到此结束选择。重试曾在某台服务器上运行的任务，只能考虑那台服务器和本机，并且前一次尝试结案后才能考虑本机。仅将以下规则用于这两台机器。该次尝试视为本 Run 已在那台服务器上安排过此项目，在该服务器上仍用当时的仓库。
   - 用户本次或在这个 Run 中早些时候指定过项目的运行机器，则使用该机器及当时选择的仓库。如果仓库在该机器上已不可用，或无法核实机器，停止并告知用户。不得擅自更换机器或仓库。
   - 如果本 Run 已安排过项目、原机器和仓库仍可用，而且本机自那以后仍不可用，沿用原机器和仓库。
   - 本机可用时留在本机，传入 `--environment local`，省略 `--on`。
   - 如果本机已登记项目但无法使用，停止并告知用户，不要移到服务器。
   - 只有一台配对服务器可用时，用 `--on` 在该服务器启动，无需等待用户点名。
   - 多台配对服务器可用时，一次列出并询问用户，将选择沿用到本 Run。
   - 所有机器均不可用，但至少一台有登记（尚未就绪、没有检出，或只在 SSH 目标上），不要启动。告知用户项目登记在哪里以及不可用的原因。
   - 没有可用机器，且有服务器未核实时，不要假定项目在那里不存在。告诉用户哪些服务器无法核实，并询问是否要继续在本机操作。
   - 所有机器均返回了结果，且都没有登记项目时，按跳过本节时采用的方式安排，并在报告中说明没有机器已配置该项目。

4. 指定仓库。创建新 Worktree 时（`new-child` 或 `new-top-level`），从选定机器的记录取得 `repoId`，并传入 `--repo id:<repoId>`。不得复用其他机器记录中的 ID、路径或名称。如果用户或本 Run 先前的启动已在该机器上选过仓库，只要该条记录仍可用，就沿用原仓库，无需再次询问。如果尚未选过且当前有多条可用记录，按用户指定的 `path` 或 `displayName` 选择，否则询问用户。所有本机启动都要传 `--environment local`，无论哪条规则选中了本机。所有在服务器上的启动都要传 `--on`。

5. 记录选址。对于新 Task（`--spec`），先写任务内容，说明的首行会成为标题。最后单独加一行，可以在引号内换行，也可以作为 `--spec-file` 的最后一行。

   ```text
   --spec "<task>
   Placement: <machine name> (<kind> <id>), <reason>."
   ```

   本机对应的写法为 `this machine (local)`。

   `<reason>` 可取以下理由之一。用户指定了它，本机已配置项目，它是唯一就绪的候选机器，它是唯一已知就绪的候选机器（有服务器未核实），本 Run 已在那里运行，没有机器配置此项目，或用户选择在有服务器未核实的情况下继续在本机操作。其他机器的核查情况写在给用户的报告中。处理现有 Task（`--task`、`--retry-of`）时无需新说明，请在报告中注明机器、选址理由和新 Dispatch ID。

另一台机器上的 Worker 使用那台机器的仓库检出、凭证和 Agent。推送它需要的分支或注明提交，不要在说明里包含密钥或仅本机存在的文件路径。查询结果无法证明 Worker 一定能在该处启动。如果启动被拒绝或服务器无响应，要报告结果，勿改用另一台机器尝试。

<a id="agents-on-another-server"></a>

## 联系另一台服务器上的 Agent

向已在配对服务器上运行的 Agent 发送消息时，传入 `--on`，服务器名称与 `worker-start --on` 中的一致。

```bash
ORCA orchestration send --on <server> --to <term_…|orca_session_id:…|bot:<name>> --type status|handoff|question|dispatch|merge_ready --subject "<text>" --body "<text>"
```

`--on` 仅发送普通消息。`escalation`、`decision_gate`、`worker_done` 和 `heartbeat` 均归属于 Dispatch。按单机上的方式从该 Dispatch 发送，省略 `--on`。

远端机器人只接受 `status`、`handoff` 或 `question`，以及与在其本机相同的 `--chat <id|new>` 和 `--item <n>`，并视为来自其所有者的请求。

你的 Orca 负责转发消息并保存对话。回复进入你的收件箱，像本地消息一样唤醒你。对方直接用 `reply --id <msg_id> --body <text>` 回复即可，双方均无需加标志。来自另一台服务器的消息会把发送者标为 `<sender> on <server name>`。

`--environment <server>` 在远端执行一次命令，结果不会回传给你，因此 Agent 不用它发送消息。你的收件箱由你自己的 Orca 管理，`check` 不能传 `--environment`。给 `inbox` 或 `worker-list` 这类只读命令传 `--environment`，可查看该服务器的记录。服务器的 Orca 版本过旧时会返回 `server_mail_unsupported`，消息不会发送。可用 `orca pair` 或在设置中配对服务器。
