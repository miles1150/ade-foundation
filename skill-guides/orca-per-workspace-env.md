---
name: orca-per-workspace-env
description: >-
  配置、审查、排查或验证 Orca 的独立工作区环境置备方案（per-workspace environment recipe）。Orca 会按需为每个工作区新建用后即弃的 Runtime
  （云沙箱、虚拟机、SSH 主机或本地容器）。需要从头搭建方案、修复 `orca.yaml` 中的 `environmentRecipes` 条目、
  编写服务商的生命周期脚本或排查 `orca vm recipe doctor` 失败时使用。不涉及置备方案的常规 Worktree 和工作区创建，请使用 `orca-cli`。
---

<a id="per-workspace-environments"></a>

# 为每个工作区配置独立环境

`ORCA` 代表通过技能入口确认的可执行文件，运行前先替换。占位符不适用于生命周期脚本，脚本中写的 `orca serve` 调用远端机器自己的二进制文件。

<a id="autonomy-envelope"></a>

## 可自主执行的范围

无需再次询问即可读取仓库及其 `orca.yaml`、检查服务商 CLI 是否存在及其登录状态、在 `scripts/orca-vm/` 下创建或编辑文件，以及在不加 `--provision` 的情况下运行 `ORCA vm recipe doctor`。每项付费操作都必须先获得明确同意，包括创建基础快照、认证快照和 `--provision`。一次同意覆盖 `--provision` 的整个修复与重跑循环。到交互式 Agent 登录时暂停，由用户亲自完成并告知你。除非用户要求第 10 步的测试，否则不得创建 Orca 工作区。没有明确要求时不要创建 Git 提交。不得代选套餐或区域、编造范围、项目或账单 ID，也不得把凭证写进脚本、`userData`、状态文件或提交。

保留能用于排查的服务商错误信息和失败命令，对秘密做脱敏，并清理失败步骤创建的资源。

<a id="the-branch-that-shapes-everything"></a>

## 先确定连接模式

**Orca 服务器**模式中，`create` 在环境内运行 `orca serve` 并输出 `pairingCode`。**SSH** 模式中，`create` 不运行服务器，而是输出 Orca 用于连接的 `connection.type:"ssh"` 块。先确定模式，它影响 `create` 的输出及约一半模板。

默认沿用 Orca 的检出流程，省略 `checkoutMode`，输出 Schema 版本 1，由 Orca 创建关联的 Worktree。只有用户明确要求一台临时机器自行克隆工作区最终检出的内容时，才用 `checkoutMode: provisioned-root`。该模式要求直接 SSH、`projectRoot` 处的普通主检出（须为非裸仓库且未启用稀疏检出），以及 Schema 版本 2。

<a id="1-setup-workflow"></a>

## 1. 配置流程

与用户按固定顺序推进。第 6 步的认证快照从第 5 步的基础快照启动，`create` 再从完成的认证快照启动。标有 **[CHECKPOINT]** 的步骤须按自主范围规则暂停。

1. **查看仓库。** 查找已有的 `environmentRecipes` 条目、`scripts/orca-vm/`、状态文件或配置笔记。如果已有可用的置备方案，直接执行下文的 doctor 检查循环，无需重建。
2. **先向用户收集选项。** 搭建之前收集并复述确认以下选择，不得替用户决定或猜测。
   - **连接模式。** 先在上述 Orca 服务器和 SSH 两种模式中选定一种。
   - **由谁检出仓库。** 默认无需询问。只有用户要求环境自己创建精确的最终检出时，才确认 `provisioned-root` 和直接 SSH；否则省略该选项。
   - **服务商。** 例如 Vercel Sandbox、Fly、Modal 或已有 SSH 主机。选用其他不熟悉的服务商时，还要问范围、项目、区域和套餐上限。开始搭建前先读服务商的 CLI 或 SDK 文档，也可读 `<cli> --help`，查准创建、执行、快照和移除命令。如果服务商宣称支持 `ssh`，核实它提供的是可直接连接的 SSH 目标（主机、端口、用户、密钥或代理命令），还是仅提供服务商中转的交互 shell。Orca 的 SSH 模式需要可直接连接的目标。
   - **编码 Agent CLI 和账号。** 确认环境中运行的 Agent（如 `codex`、`claude`）和用户已有的对应账号。第 6 步会登录。
   - **Git 认证。** 确定克隆私有仓库所需令牌的来源（`GH_TOKEN`、`GITHUB_TOKEN` 或 `gh auth token`）。
3. **核对前置条件。** 按第 2 节检查，确认以上各项均已具备，再进行付费操作。
4. **搭建脚本和状态文件。** 填入服务商真实命令，并为脚本赋予执行权限。下文的按需参考提供具体服务商的完整示例。
5. **[CHECKPOINT] 构建基础快照**（第 3 节）。该步骤付费且耗时较长。
6. **[CHECKPOINT] 认证 Agent**（第 4 节）。这是交互步骤，用户需要打开 URL 并输入代码。
7. **接入置备方案。** 让 `orca.yaml` 中的 create、suspend、resume、destroy 指向相应脚本。先告知用户，编辑器会从主检出读取 `environmentRecipes`。只存在于分支中的置备方案不会出现在 “Run on” 选项中。doctor 可在任何分支工作，选择器需要在主分支中有 `orca.yaml`。
8. **运行 doctor 静态检查。** 该步骤免费，不会实际置备。
9. **[CHECKPOINT] 实际置备自检。** 执行 `--provision` 循环，直到通过。
10. **[CHECKPOINT] 可选工作区测试。** 仅当用户要求时，通过选择器创建工作区，再验证休眠、唤醒与删除。

<a id="2-prerequisites"></a>

## 2. 前置条件

以下条件由用户提供。能核实的先核实，其余向用户询问，不得编造。说明哪些已经验证、哪些由用户告知。

- **允许创建沙箱或 VM 的云账号和套餐。** 向用户确认。
- **服务商 CLI 已安装并登录。** 用 `command -v <cli>` 检测，并检查认证状态，例如 `vercel whoami`。若没有安装，提供服务商文档。不要代用户登录。
- **部署环境的范围、项目和区域。** 向用户确认，值经状态文件传到各个脚本。
- **套餐、时限和 RAM 上限。** 记录这些限制。例如 Vercel Hobby 的沙箱时限是 45 分钟，既限制基础镜像构建，也限制每个工作区的 Runtime。
- **访问私有仓库的 Git 令牌。** 来源为 `GH_TOKEN`、`GITHUB_TOKEN` 或服务商的 Git 认证，最后可用 `gh auth token`。
- **编码 Agent CLI 和对应账号。**

<a id="3-base-snapshot"></a>

## 3. 基础快照

构建一次并创建快照，之后各工作区都能从该镜像在数秒内启动，无需每次重建。置备和构建常需 20 到 30 分钟。

- **只构建无头 Electron 主进程**，跳过渲染进程，以满足套餐的内存限制。
- 用环境镜像自己的包管理器（`apt`、`dnf`、`apk`，按基础发行版选择）。
- 克隆时通过 `GIT_ASKPASS` 传 Git 令牌，见第 5 节。
- 捕获错误并移除未构建完成的环境，避免中途崩溃后付费资源仍在运行。
- **不得直接给已经运行过 Orca Runtime 的机器创建快照。** 首次 `orca serve` 会生成 Runtime 的用户数据目录。目录中所有内容都会进入镜像，在从该镜像启动的每个环境中共享，其中包括配对密钥对与设备令牌注册表（`orca-devices.json`、`orca-e2ee-keypair.json`）、`agent-session-authority.key`，以及构建机器的日志、终端历史和编排数据库。曾有两台从此类快照启动的 VM 输出相同的 `deviceToken` 和 `pairedDeviceId`。须在首次启动 Runtime 前创建快照，或者先按 `orca_user_data_path="${ORCA_USER_DATA_PATH:-${XDG_CONFIG_HOME:-$HOME/.config}/orca}"` 确定并删除用户数据目录。删除前解析符号链接并检查路径。它必须是 Orca Runtime 数据专用的绝对目录，不能是 `/`、主目录或主目录的上级目录。拒绝空路径和相对路径。只删除经过核实的目录，不能直接使用未经检查的环境变量值。此方式符合 Orca 在 Linux 上对自定义路径和默认路径的优先顺序，且不会因 Orca 新增状态文件而漏删。
- 给停止后的环境创建快照，解析快照 ID，然后将其与范围、项目、端口及仓库一同写入状态文件。

<a id="4-agent-auth-snapshot"></a>

## 4. Agent 认证快照

基础快照已安装 Agent CLI，但没有登录。每个工作区的环境都是临时的，因此先认证一次，再将认证状态保存到第二层快照。

1. 从状态文件的基础 `snapshotId` 启动环境。
2. 以交互方式登录 Agent。**无头机器必须使用设备认证流程**，例如 `codex login --device-auth`。不要直接使用 `codex login`，默认 OAuth 登录会启动回环回调服务器，宿主机的浏览器无法访问该端口，登录会挂起。设备认证会打印 URL 和代码，用户可在宿主机打开并输入。
3. 验证登录，拒绝给未认证的机器创建快照。**优先用状态命令的退出码**，多数 Agent CLI 未认证时会以非零值退出。若改用文本匹配，Agent 状态往往写入 stderr，先合并 stderr（`... 2>&1 | grep …`），再匹配 Agent 的完整成功提示行。不得用 `grep -qi 'logged in'`，它也会匹配 “not logged in”，最终可能保存未认证的镜像。
4. 再次创建快照并解析新 ID。用已认证镜像覆盖状态文件中的 `snapshotId`，并记录 `authSourceSnapshotId`。移除认证环境。

在 Runtime 中认证，并为这一层创建快照。不要绑定挂载或复制宿主机上的 Agent 主目录（如 `~/.codex`），其 SQLite 状态、钩子批准记录、缓存和宿主机专用配置在目标 Runtime 中可能失效。若 Agent 凭证有效期较短，告知用户快照需要定期重新认证。

第 2 步须由用户亲自执行。你没有供 `docker exec -it` 或 `ssh -t` 使用的 TTY，用户应在自己的终端登录，并在完成后告知你。随后再验证并创建快照。

> Agent 宿主的适配方式：在 Claude Code 中，用户可在当前会话里用感叹号前缀运行登录，例如 `! <cmd>`。要保留 `!` 后必需的空格。其他宿主没有此入口。可通用的做法是让用户在自己能交互操作的终端执行。

第 3 节的规则仍适用。如果已在该机器用 `orca serve` 做过冒烟测试，在重新创建快照前先删除 Runtime 的用户数据目录，否则使用此镜像的工作区会共享配对身份。

<a id="5-credentials"></a>

## 5. 凭证

- 不得提交秘密，也不得将其放进 `userData`、置备方案 JSON、注释、文档或状态文件。
- **Git 令牌。** 从 `GH_TOKEN` 或 `GITHUB_TOKEN` 读取，最后可用 `gh auth token`。仅通过服务商的临时 `--env` 传到环境。在环境中使用带 `x-access-token` 的 `GIT_ASKPASS` 辅助程序，避免把令牌放进克隆 URL，并配合 `GIT_TERMINAL_PROMPT=0`，缺少令牌时快速失败而不挂起。在启用 `set -u` 的 `bash -lc` 中写入辅助程序时，将位置参数和令牌分别转义为 `\$1` 和 `\$GH_TOKEN`，让文件保留字面量，由 Git 实际执行时再解析。未转义的 `$1` 会报 “unbound variable” 并中止，而写入字面 `$GH_TOKEN` 可以防止把真实令牌写进文件。克隆或拉取后，用 `rm -f` 删除辅助程序。
- **服务商认证。** 沿用服务商 CLI 已登录的会话，不用提交到仓库的密钥。
- **Agent 认证。** 保存在第 4 节的已认证快照中，不写进其他文件。
- 状态文件只保存非秘密的接入信息，包括快照 ID、范围、项目、端口、仓库 URL 和引用。

<a id="6-state-file"></a>

## 6. 状态文件

使用 `scripts/orca-vm/<provider>-state.json` 等仓库本地 JSON 文件，在各阶段间传递非秘密值。脚本按环境变量、状态文件、内置默认值的顺序取值，并将输出合并回状态文件。基础快照写入 `snapshotId`。认证快照用已认证镜像覆盖该值。各工作区的 `create` 从 `snapshotId` 启动。

```json
{
  "baseName": "orca-base",
  "snapshotId": "snap_authenticated_image_id",
  "authSourceSnapshotId": "snap_base_image_id",
  "scope": "<provider-scope>",
  "project": "<provider-project>",
  "port": 7331,
  "repoUrl": "https://host/org/repo.git",
  "repoRef": "main",
  "projectRoot": "/abs/path/on/remote/repo"
}
```

<a id="7-script-shapes"></a>

## 7. 脚本结构

在 `scripts/orca-vm/` 下搭建脚本。以下只给结构，须填入服务商的真实命令。**每份脚本都只将最终 JSON 对象打印到 stdout，进度和错误写入 stderr。** 多余的 `echo` 输出到 stdout 会破坏结果。每个脚本都应提供 `json_value <key>` 和 `env_value <NAME>` 读取函数，按环境变量、状态文件、默认值取值。

本地脚本（`create`、`suspend`、`resume`、`destroy` 及手工运行的快照和认证脚本）在用户的桌面系统运行，须与该系统兼容。macOS 和 Linux 上用 `#!/usr/bin/env bash`、`set -euo pipefail`，并给路径加引号。在 Linux 环境中通过 `exec` 执行的命令一律用 Bash。

<a id="7a-base-snapshot--base-snapshotsh"></a>

### 7a. 基础快照（`<provider>-base-snapshot.sh`）

```bash
#!/usr/bin/env bash
set -euo pipefail
# resolve base_name/repo_url/repo_ref/project_root/port/scope/project/timeout (env→state→fallback)
# resolve gh token: GH_TOKEN | GITHUB_TOKEN | `gh auth token`
# 1. provision an environment (timeout/vcpus/published port/snapshot retention); trap: remove on error
# 2. remote exec (long timeout): install pkgs + gh + corepack/pnpm + agent CLI;
#    clone with GIT_ASKPASS(token); write headless main-only build config;
#    dev setup; pnpm install; build CLI; build headless electron main; smoke-check tools
# 3. snapshot stopped environment; parse snapshot id (fail if unparseable)
# 4. merge { baseName, snapshotId, projectRoot, repoUrl, repoRef, port, scope, project } into state
# print only the state JSON to stdout
```

先导出首次运行时状态文件尚无的参数，包括服务商范围与项目、仓库 URL 与引用，以及 Git 令牌，然后手动运行该脚本，不通过 `orca.yaml`。后续运行会从状态文件读回配置值。

<a id="7b-auth--base-authsh"></a>

### 7b. 认证（`<provider>-base-auth.sh`）

```bash
#!/usr/bin/env bash
set -euo pipefail
# read source snapshot from state.snapshotId (fail if absent); auth_name="${base_name}-auth"
# 1. boot an environment from the source snapshot; trap: remove on error
# 2. INTERACTIVE/TTY remote exec: agent login with the device-auth flow. The user runs this and
#    reports back when it finishes.
# 3. verify login by exit code, then refuse to snapshot if not logged in
# 4. snapshot; parse new id
# 5. merge { snapshotId:<new>, authSourceSnapshotId:<source> } into state; remove auth environment
# print only the state JSON to stdout
```

<a id="7c-create--createsh"></a>

### 7c. 创建环境（`<provider>-create.sh`）

```bash
#!/usr/bin/env bash
set -euo pipefail
# read authenticated snapshotId/scope/project/port/repo*/project_root (env→state→fallback)
# fail clearly if snapshotId is missing (point back to the snapshot phases)
# name = orca-${ORCA_RECIPE_ID}-${ORCA_VM_INSTANCE_ID} (sanitized, length-capped)
# 1. boot from snapshotId with a published port; capture the public URL → pairing address
#    (an externally reachable wss:// URL); trap: remove the environment on error
# 2. remote exec: ensure repo at desired commit; rebuild only if commit changed (cache marker)
# 3. Orca-server mode only: remote exec starting orca serve and reading the recipe JSON it writes
# 4. print one recipe-result JSON object to stdout
```

<a id="7d-suspend-resume-destroy"></a>

### 7d. 挂起、恢复与销毁

```bash
#!/usr/bin/env bash
set -euo pipefail
payload="$(cat)"                       # Orca passes lifecycle JSON on stdin
resource_id="$(node -e 'const d=JSON.parse(process.argv[1]); process.stdout.write(d.recipeResult?.userData?.resourceId ?? "")' "$payload")"
[ -n "$resource_id" ] || { echo "No resource id in lifecycle payload" >&2; exit 1; }
# suspend: provider suspend "$resource_id"
# resume:  provider resume "$resource_id"; then RE-EMIT fresh recipe JSON (pairing may change)
# destroy: provider remove "$resource_id"   (or set destroy: none in orca.yaml)
```

<a id="7e-state-file"></a>

### 7e. 状态文件

创建时填入范围、项目和仓库，快照 ID 先留空。

<a id="8-recipe-result-contract"></a>

## 8. 置备结果契约

在 `orca.yaml` 中定义置备方案。

```yaml
environmentRecipes:
  - id: cloud-sandbox
    name: Cloud Sandbox
    create: ./scripts/orca-vm/cloud-sandbox-create.sh
    suspend: ./scripts/orca-vm/cloud-sandbox-suspend.sh
    resume: ./scripts/orca-vm/cloud-sandbox-resume.sh
    destroy: ./scripts/orca-vm/cloud-sandbox-destroy.sh
```

`create` 必填，在本机从仓库根目录运行，并在 stdout 只打印一个 JSON 对象。`suspend` 和 `resume` 可选，从 stdin 读取生命周期载荷。`resume` 须打印最新的置备方案 JSON，因为配对信息可能已变。只有使用 `destroy: none` 时才可省略 `destroy`。旧键 `command` 和 `cleanup` 仍分别映射到 `create` 和 `destroy`。

各步骤默认没有时限。可在置备方案上设置 `timeoutSeconds`，填单个数值为所有步骤设置统一时限，或填映射，为 `create`、`suspend`、`resume`、`destroy` 中的任意项单独指定。值为 1 至 86400 的整数秒。步骤超时后，Orca 会停止整个进程树并报告超时。遇到无效值时会报告错误，并维持无时限。

```yaml
timeoutSeconds:
  create: 1800 # slow image builds
  destroy: 120
```

置备脚本默认继承 Orca 的完整环境，包括其中的 API 密钥和令牌。设置 `passEnv` 只传入脚本所需的变量，可写精确变量名，或以 `*` 结尾的前缀。`PATH`、`HOME`、`USER`、`SHELL`、`LANG`、`TMPDIR` 等基础变量总会保留，`ORCA_*` 置备变量始终会设置。使用 SSH Agent 的方案也需要 `SSH_AUTH_SOCK`；服务商 CLI 需要自己的凭证或配置变量。`passEnv` 格式无效时，Orca 会报告错误，并只向脚本传递基础变量，直到配置修正。

```yaml
passEnv: [GH_TOKEN, GITHUB_TOKEN, 'CLOUDSDK_*']
```

`create` 超时后仍可能已经启动 VM。请让 `create` 按 `ORCA_VM_INSTANCE_ID` 保持幂等，或在耗时操作前记录所创建的资源。

Orca 会在 `create` 运行前登记每台 VM。如果 `create` 已开始但未返回结果（失败、超时，或 Orca 退出），设置页仍会列出 VM，以便用户清理。如果在启动前就取消或拒绝，则不会保留记录。这时销毁载荷有 `instanceId` 但没有 `recipeResult`，因此 `destroy` 应按实例 ID 找到资源，例如根据 `ORCA_VM_INSTANCE_ID` 生成的名称。查不到时以非零值退出。

以下是基础结果，也是 Orca 服务器模式打印的内容。

```json
{
  "schemaVersion": 1,
  "pairingCode": "orca-pairing-code-or-url",
  "projectRoot": "/absolute/path/to/repo/on/remote",
  "userData": { "provider": "example", "resourceId": "provider-resource-id" }
}
```

`pairingCode` 和 `projectRoot` 为必填项，`schemaVersion`（`1`）和 `userData` 为选填项。以下三种情况会调整结构。

- **`orca serve --recipe-json` 的输出**沿用该对象，但去掉 `userData`。将自己的 `userData` 合并进去，无需重新构造整个对象。
- **SSH 模式**用 `connection` 块代替 `pairingCode` 和 `projectRoot`。块中的 `type` 为 `"ssh"`，不运行 `orca serve`。确切的目标格式见 `references/ssh-host.md`。
- **置备后根目录**只支持直接 SSH，且须由用户明确要求。为置备方案添加 `checkoutMode: provisioned-root`，要求 `ORCA_RECIPE_RESULT_SCHEMA_VERSION=2`，并同时输出 `"schemaVersion": 2` 和 `"checkoutMode": "provisioned-root"`。请求的 Schema 不是 `2` 时直接失败，不回退到普通格式。详见 `references/ssh-host.md`。

<a id="the-orca-serve-invocation"></a>

### 调用 `orca serve`

在 Orca 服务器模式的环境中原样运行以下命令。标志已经验证，不要凭猜测改动。

```bash
orca serve \
  --port "$PORT" \
  --project-root "$ABS_REPO_PATH_ON_REMOTE" \
  --pairing-address "$EXTERNAL_WSS_URL" \
  --recipe-json
```

在从源码构建的环境中，进入仓库根目录后以 `pnpm exec orca-dev serve …` 运行，`orca-dev` 是仓库内入口。如果构建后的 CLI 已在远端机器的 PATH 中，直接运行 `orca serve …` 等效，标志和输出完全相同。没有 `--host` 标志。`--project-root` 必须是远端的绝对目录。

`pairingCode` 会嵌入传给 `--pairing-address` 的值。请传外部能够访问的地址，不要手动修改配对码。隧道和端口映射由置备脚本负责。使用 `--recipe-json` 后，服务器会继续运行。把 stdout 重定向到文件，轮询到文件可以解析为 JSON。如果进程先退出，则输出 stderr 日志并报错。

<a id="9-doctor-and-the---provision-loop"></a>

## 9. Doctor 检查和 `--provision` 循环

`ORCA vm recipe doctor <recipe-id> --repo-path <repo> --json` 只做静态检查，不启动实际资源。它检查命令是否在本地主机执行、仓库路径是否正确、置备方案 ID 是否存在、create、destroy、suspend 和 resume 的命令路径能否解析、suspend 和 resume 是否成对提供，以及脚本是否可执行（按 POSIX 执行位检查，Windows 跳过）。

**只有同时没有 `fail` 和 `warn`，才通过免费检查。** 出现 `warn` 时仍会保持 `ok: true`，仅看 `ok` 无法证明通过。付费运行 `--provision` 前，要解决每个 `warn`，或说明为何可以接受。

`--provision`（或同义选项 `--connect`）会从头到尾跑一次方案，依次执行 `create`、校验返回的 JSON，再执行 `destroy`。只要 `destroy` 有效，就不会留下仍在运行的资源。

循环执行自检。先读失败结果中的 `provisionTranscript`，修复脚本后再运行，直到 `ok` 为 `true`。无需等用户粘贴错误。如何读取各阶段记录见 `references/failure-modes.md`。

工作区在该环境中运行后，再从环境内的终端检查环境本身。`ORCA vm env doctor --json` 会报告必需的 CLI（Git 及仓库 Manifest 表明需要的工具）、Agent CLI 及其登录状态、Git fetch 与推送的试运行、`orca.yaml` 初始化脚本和可用磁盘。加 `--run-setup` 重新运行 `scripts.setup`，用其退出码判定是否通过。按同样方式循环，修复 `orca.yaml` 或镜像后重跑，直到所有检查通过、每项 `warn` 均已解决或说明。

自检只能看到脚本打印的内容，因此要另行确认状态文件保存的是**已认证**的 `snapshotId`，并确认 `destroy` 已实现且测试过。带 `destroy: none` 时，自检不销毁任何资源，须手动清理。

<a id="conditional-references"></a>

## 按需查阅的参考

本指南已覆盖需求确认、阶段顺序及 doctor 检查循环。进入下表相应步骤时，运行 `ORCA skills get orca-per-workspace-env --reference references/<file>.md` 并只读对应文档。`--references` 列出参考名称。到该步骤再查阅，无需预读。如果 CLI 拒绝 `--reference`，改为运行一次 `ORCA skills get orca-per-workspace-env --full`，它会返回本指南和同一 CLI 构建中的全部参考，只读指定的一份即可。如果也拒绝 `--full`，仍按本指南操作，查看命令的 `--help`，不要猜标志。

| 使用场景                                                        | 随附参考                        |
| --------------------------------------------------------------- | ------------------------------- |
| 为支持快照的云服务商编写基础快照、认证或创建脚本                | `references/provider-vercel.md` |
| 通过 SSH 连接而不启动 `orca serve` 的置备方案，包括置备后根目录 | `references/ssh-host.md`        |
| 通过 SSH 访问本地 Docker 容器                                   | `references/docker-ssh.md`      |
| 用户桌面是 Windows，需要搭建本地脚本                            | `references/windows-scripts.md` |
| doctor 检查、置备、克隆、登录或快照步骤失败                     | `references/failure-modes.md`   |
