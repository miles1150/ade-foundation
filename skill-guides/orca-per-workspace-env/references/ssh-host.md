<a id="ssh-connection-mode-including-provisioned-root"></a>

# SSH 连接模式与置备后根目录

置备方案通过 SSH 连接、不启动 `orca serve`，或用户明确要求 `checkoutMode: provisioned-root` 时，加载此参考。

SSH 模式使用独立的结果格式。`create` 不运行 `orca serve`，也不输出 `pairingCode`。Orca 通过自己的 SSH Relay 连接，启动 Git 和文件系统提供程序，再导入仓库。脚本只负责准备主机，并打印 Orca 建立 SSH 连接所需的信息。

<a id="the-result-shape"></a>

## 结果格式

Orca 仅接受以下格式。示例只列必填字段，按网络需要从下一节添加可选字段。

```json
{
  "schemaVersion": 1,
  "connection": {
    "type": "ssh",
    "projectRoot": "/abs/path/to/repo/on/host",
    "target": {
      "label": "my-box",
      "host": "192.0.2.10",
      "port": 22,
      "username": "ubuntu"
    }
  }
}
```

`label`、`host`、`port` 和 `username` 必填。`projectRoot` 是主机上的绝对路径。

<a id="which-optional-target-fields-to-set"></a>

## 如何选择 `target` 的可选字段

这些字段描述用户的桌面端如何连接目标主机。SSH 模式没有 `orca serve`URL。

- 公网 IP、DNS 名称、Tailscale 地址或 VPN 地址均可作为 `host`；`port` 是 SSH 端口，通常为 22。
- 使用密钥认证时设置 `identityFile`。SSH Agent 中备有多把密钥时，添加 `"identitiesOnly": true`。
- 经跳板机连接时，有两个字段可选。`jumpHost` 接受 `user@host` 格式的 ProxyJump 目标，`proxyCommand` 接受访问代理等完整命令。**只能设置其中一个字段。** Schema 同时接受两个字段，但两处使用方的处理不同。一处把 `-J` 和 `-o ProxyCommand=` 放进同一组 argv，另一处解析 `proxyCommand` 并完全忽略 `jumpHost`。
- 工作区需要的每个服务端口都应在 `portForwards` 中有一条记录。每条记录需要 `localPort`、`remoteHost` 和 `remotePort`，也可带 `label`。记录严格按 Schema 校验，添加 `local` 或 `remote` 等未定义字段会校验失败。
- `relayGracePeriodSeconds` 限制工作区脱离后 Orca 维持 SSH Relay 的时长。**`0` 表示无时限**，Relay 会持续运行，直到被显式终止，因此不适合用后即弃的 Runtime。其余值须在 60 至 604800 秒之间。1 到 59 之间的值（例如 `30`）会被拒绝，导致整份置备结果无效。除非用户指定重连宽限期，否则省略该字段。

<a id="toolchain-and-agent-auth-on-a-persistent-host"></a>

## 持久主机的工具链与 Agent 认证

持久主机自身就相当于基础镜像。接入置备方案前，先通过 SSH 手动安装工具，并完成一次 Agent 的设备认证登录。登录是交互式的，例如 `ssh -t user@host '<agent> login --device-auth'`，因此由用户操作。完成后，同一台主机可持续供多个工作区使用。

使用 SSH 主机上已配置的 Git 凭证。对于通过 HTTPS 访问的 GitHub 仓库，在主机上用`gh auth
status`验证。如果 Git 未配置凭证助手，再在主机上运行 `gh auth setup-git`。仅安装 `gh` 不会完成认证。SSH URL 使用该主机的 SSH 密钥，其他服务商也各有凭证配置方式。缺少凭证时，请用户在该主机上配置。不要通过 SSH 命令传递桌面端的令牌。

首次连接前，通过服务商控制台或其他可信渠道核实主机密钥，并写入桌面端的 `known_hosts`。未经验证的 `ssh-keyscan` 输出不能作为凭据。下面的非交互式脚本会拒绝未知的主机密钥以及发生变动的主机密钥。

<a id="the-create-script"></a>

## 创建脚本

```bash
#!/usr/bin/env bash
set -euo pipefail
# resolve from env→state→fallback (default unset optionals to ""): ssh_username, host,
#   ssh_port (default 22), identity_file, jump_host, proxy_command, project_root, repo_url, repo_ref
: "${identity_file:=}"; : "${jump_host:=}"; : "${proxy_command:=}"   # avoid set -u aborts on optionals
ssh_target="${ssh_username}@${host}"
if [ -n "$jump_host" ] && [ -n "$proxy_command" ]; then
  echo "set jump_host or proxy_command, not both" >&2; exit 1
fi
ssh_opts=(-p "$ssh_port" -o BatchMode=yes -o StrictHostKeyChecking=yes)
[ -n "$identity_file" ] && ssh_opts+=(-i "$identity_file")
[ -n "$jump_host" ] && ssh_opts+=(-J "$jump_host")
[ -n "$proxy_command" ] && ssh_opts+=(-o "ProxyCommand=$proxy_command")

# 1. ensure the repo is present and at the right commit on the host (NO orca serve here).
#    printf %q quotes every value for the remote shell, so a space or quote in a path or
#    ref cannot break out of the command.
remote_sync='set -euo pipefail
  export GIT_TERMINAL_PROMPT=0
  [ -d "$project_root/.git" ] || git clone "$repo_url" "$project_root"
  cd "$project_root" && git fetch origin "$repo_ref" && git checkout -B "$repo_ref" FETCH_HEAD'
ssh "${ssh_opts[@]}" "$ssh_target" "$(printf \
  'project_root=%q repo_url=%q repo_ref=%q bash -lc %q' \
  "$project_root" "$repo_url" "$repo_ref" "$remote_sync")" >&2

# 2. print the SSH connection block (NO pairingCode, NO orca serve). host/port/username tell Orca's
#    relay how to dial in; identityFile/jumpHost/proxyCommand/portForwards are emitted when set.
node -e 'const [host,port,user,idf,jh,pc,root]=process.argv.slice(1);
  const target={ label:"per-workspace-host", host, port:Number(port), username:user };
  if(idf) target.identityFile=idf; if(jh) target.jumpHost=jh; if(pc) target.proxyCommand=pc;
  // add target.portForwards=[{localPort,remoteHost,remotePort}] here if the workspace needs them
  console.log(JSON.stringify({ schemaVersion:1, connection:{ type:"ssh", projectRoot:root, target } }))' \
  "$host" "$ssh_port" "$ssh_username" "$identity_file" "$jump_host" "$proxy_command" "$project_root"
```

持久主机通常无需拆除资源，因此设置 `destroy: none` 并省略 suspend 和 resume。休眠、唤醒和删除时，Orca 仍会自行断开或重连 SSH Relay，该行为独立于这些脚本。

如果 SSH 主机是支持快照的临时虚拟机，例如用户虚拟化平台上的虚拟机或支持镜像的云虚拟机，仍可采用 `references/provider-vercel.md` 的基础镜像方式置备。只输出上方的 `connection.type:"ssh"` 块，无需启动 `orca serve`。

<a id="provisioned-root"></a>

## 置备后根目录

如果用户明确要求每个工作区使用一台 VM 并单独检出仓库，创建脚本会读取 `ORCA_RECIPE_RESULT_SCHEMA_VERSION`、`ORCA_REPO_URL`、`ORCA_REPO_REF`、`ORCA_REPO_REF_HEAD` 和 `ORCA_REPO_BRANCH`。通过 `ORCA_REPO_REF` 获取选定源，但要在 `ORCA_REPO_REF_HEAD` 指定的精确提交上创建 `ORCA_REPO_BRANCH`，因为重新解析符号引用可能与上游更新发生竞态。`ORCA_REPO_URL` 和 `ORCA_REPO_REF` 配对用于拉取；其中的 URL 是 Orca 解析基准引用时采用的远端，在桌面端它不一定名为 `origin`。请使用这对字段给出的 URL 拉取。

```bash
[ -n "${ORCA_REPO_REF_HEAD:-}" ] || { echo "missing pinned source commit" >&2; exit 1; }
git fetch "$ORCA_REPO_URL" "$ORCA_REPO_REF"
git cat-file -e "${ORCA_REPO_REF_HEAD}^{commit}"
git checkout -B "$ORCA_REPO_BRANCH" "$ORCA_REPO_REF_HEAD"
```

将该主检出目录作为 `projectRoot` 返回，并输出版本 2 的 Schema。

```json
{
  "schemaVersion": 2,
  "checkoutMode": "provisioned-root",
  "connection": {
    "type": "ssh",
    "projectRoot": "/abs/repo",
    "target": { "label": "my-box", "host": "192.0.2.10", "port": 22, "username": "ubuntu" }
  }
}
```

<a id="before-declaring-an-ssh-recipe-done"></a>

## 交付 SSH 置备方案前的验证

`--provision` 自检只能看到脚本打印的内容，因此还要对输出的具体目标做冒烟测试。用指定的密钥或代理设置连接相应主机和端口，执行 `pwd`，并核验仓库路径和 Agent 可执行文件。如果置备方案创建了服务商资源，还应确认 `destroy` 能将其删除。
