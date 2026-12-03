<a id="plugin-commands"></a>

# 插件命令

用这些命令创建、检查、加载、安装和管理 Orca 插件，包括应用主题、终端主题、图标主题、语法、语言包、自定义编辑器、面板和 TSX 组件面板。所有命令都支持 `--json`，请按 `error.code` 的值判断后续操作。

```text
ORCA plugin create <dir> --template <theme|terminal-theme|icon-theme|syntax|language-pack|editor|panel|components|worker-panel> [--id <id>] [--name <name>] --json
ORCA plugin types <dir> --json
ORCA plugin validate <dir|orca-plugin.json|orca-catalog.json> --json
ORCA plugin inspect <dir> --json
ORCA plugin release-entry <dir> --json
ORCA plugin test [dir] --json
ORCA plugin check [dir] --json
ORCA plugin dev watch <dir> [--check] [--shot <out-dir> [--shot-panel <id>]] [--approve <fingerprint>] --json
ORCA plugin dev load <dir> [--approve <fingerprint>] --json
ORCA plugin dev reload [<dir>] [--approve <fingerprint>] --json
ORCA plugin dev emit <dir|plugin-key> <event> [--data <json>] --json
ORCA plugin dev request <dir|plugin-key> <name> [--data <json>] [--panel <id>] [--timeout-ms <ms>] --json
ORCA plugin dev unload <dir|plugin-key> --json
ORCA plugin list --json
ORCA plugin logs <plugin-key> --json
ORCA plugin enable <plugin-key> [--approve <fingerprint>] --json
ORCA plugin disable <plugin-key> --json
ORCA plugin system on|off --json
ORCA plugin restart <plugin-key> --json
ORCA plugin open <plugin-key> [--panel <id> | --editor <file>] --json
ORCA plugin shot <plugin-key> [--panel <id>] [--theme light|dark] [--width <px>] [--act '<json>'] [--out <file.png>] --json
ORCA plugin shot <dir> --scenario <name> [--panel <id>] [--theme light|dark] [--width <px>] [--out <file.png>] --json
ORCA plugin install <publisher.id|owner/repo[@ref]|git-url|page-url|dir> [--ref <ref>] [--catalog <name>] [--approve <fingerprint>] --json
ORCA plugin update <plugin-key|--all> [--approve <fingerprint>] --json
ORCA plugin uninstall <plugin-key> --json
ORCA plugin catalog list --json
ORCA plugin catalog add <owner/repo|git-url> [--ref <branch>] [--approve <fingerprint>] --json
ORCA plugin catalog rm <id|name|url> --json   # alias: catalog remove
```

退出码含义如下：`0` 成功，`1` 错误，`2` 对应 `plugin_invalid`，`3` 对应 `approval_required` 或 `approval_stale`。

<a id="make-and-load-a-plugin"></a>

## 创建并加载插件

1. 用 `plugin create` 在新目录中创建插件。省略 `--publisher`，Orca 会用仓库所有者作为发布者（普通文件夹使用 `local`）。ID 前缀 `orca-` 已保留。`components` 是无需构建的 TSX 面板。`.ts` 和 `.tsx` 文件直接加载，只能导入 `orca` 和相对路径文件。`plugin types <dir>`（也由 `plugin dev load` 运行）把类型声明写入 `.orca/types/`，插件的 `tsconfig.json` 继承该文件。
2. 编辑文件。字段规则见 Orca 仓库的 `docs/reference/plugin-manifest.md`、`plugin-themes.md`、`plugin-theme-tokens.md`、`plugin-syntax.md` 和 `plugin-authoring.md`。
3. 运行 `plugin validate`，修正问题直到通过。该命令离线运行，不执行插件代码。对组件面板，`plugin check` 还会在 Node 中逐个渲染面板，用“文件:行号”报告 Runtime 错误。`plugin test` 使用 `orca/testing` 运行插件的 `*.test.ts(x)` 文件（见 `docs/reference/plugin-declarative-ui.md` 的 “Testing”）。这两个命令都在本机的沙盒外运行插件代码，只对可信代码使用。
4. `plugin dev load <dir>` 将目录添加至 Orca 主机的 Settings → Plugins → Development folders 并加载。文件变化时 Orca 会重载插件并重启 Worker；如漏掉变化，执行 `plugin dev reload <dir>`。`plugin restart <plugin-key>` 停止 Worker，使它收到下一项命令或事件时重新运行启动代码。`plugin logs` 以 `[frame] <file>:<line> <message>` 显示 Worker 日志，以及面板或编辑器的控制台错误、警告和未捕获异常。`plugin dev inspect <plugin-key>` 为打开的 frame 启动 DevTools，只有用户要求时才运行。`plugin dev watch <dir> --json` 加载后持续运行，随日志到达和保存触发重载，逐行打印 JSON 对象（`type` 有 `loaded`、`log`、`reloaded`、`status`、`approval`、`check`、`shot`、`shot_skipped`、`warning`、`disconnected`、`unloaded`）。在后台终端运行并读取输出。按 Ctrl-C 卸载其加载的目录。`plugin dev emit <dir|plugin-key> <event> --data '<json>'` 向开发插件的 Worker 及已订阅的打开面板触发测试事件。Worker 须在 `contributes.events` 中列出事件，面板用 `orca.on` 订阅。事件载荷按其 Schema 核验，处理程序错误出现在 `plugin logs` 和监听输出中。`plugin dev request <dir|plugin-key> <name> --data '<json>'` 按面板 `plugin.request` 的方式调用 Worker 的 `orca.panels.handle(name)` 处理程序，并打印 `{ pluginKey, name, result }`。处理失败时返回 `plugin_request_failed`，Worker 错误码位于 `error.data.requestCode`。
5. 用 `plugin shot <plugin-key> --json` 查看实际效果。它会按 Orca 的实际绘制输出面板 PNG，列出面板显示或记录的错误，并让你查看图像文件。默认文件是 `.orca/shots/<plugin-key>-<panel>.png`，在插件目录内运行时写到该目录。`--width` 仅影响本次截图。`--theme` 也仅影响本次截图，且仅在 Orca 窗口隐藏或最小化时生效，否则返回 `themeApplied: false` 并附带 `themeReason`。组件面板截图还会等宿主调用（`plugin.request`）应答，最多 3 秒。`pendingRequests` 表示仍未应答的调用数。`--act '[{"type":{"label":"New task"},"text":"Ship"},{"press":{"text":"Add"}}]'` 先用测试工具包操作驱动组件面板，再报告 `actions: [{ ok, error? }]`。支持 `press`、`type`、`select`、`toggle`、`slide`，Table 的 `sort`、`selectRows`、`activateRow`、`loadMore` 和 Tree 的 `expand`、`collapse`、`selectItem`、`activateItem`，最多 20 项。Orca 窗口须隐藏或最小化，模拟操作不算用户手势。随后会复原面板 atom（`restored`），Worker 端的副作用会保留。`plugin shot <dir> --scenario <name>` 截图指定的 `<entry>.check.ts` 场景。它在本机按 `plugin check` 进行渲染，在沙盒外用替代宿主承载 Worker。Orca 在插件之外绘制该树，因此实际面板、存储和 Worker 都不会受影响。它返回 `replay: true` 和 `scenario`。截图是静态的，图片显示占位符，没有 `--act`，只支持本机，窗口必须隐藏或最小化。传入未知名称会列出有效场景。`plugin dev watch <dir> --shot <out-dir>` 只打开一次面板（默认第一个，可用 `--shot-panel <id>` 指定）。只要该面板还在屏幕上，每次重载后都会截图。用户切到其他内容后会跳过（`shot_skipped`），从不擅自切回。`plugin open
   <plugin-key>`向用户展示面板（`--editor <file>` 在自定义编辑器里打开文件）。两者均要求桌面应用当前显示工作区，且不会抬升窗口。
6. 完成后执行 `plugin dev unload <dir>`。

路径以运行 Orca 的机器为准。带 `--environment <server>` 时传服务器上的绝对路径。通过 SSH 或 WSL shell 将 `orca` 转发到其他机器时，开发和调试命令会被拒绝，请在 Orca 主机上操作。

`plugin_system_disabled` 表示该主机上已停用插件。请用户在 Settings → Plugins 点击 “Turn on plugins”。无窗口的主机（`orca serve`）上，使用相同的 `--environment` 运行 `plugin system on`。它不会批准任何插件，只有已获批准的插件才会启动。

<a id="install-update-and-remove"></a>

## 安装、更新与移除

`plugin install` 接受以下参数。

- `acme.dusk` 这类目录 ID，来自 Orca 官方目录、社区目录或用户添加的目录。若多份目录列出同一项，用 `--catalog` 选择。
- GitHub 上的 `owner/repo` 或 `owner/repo@v1.2.0`。
- 任意 `https://` 或 `ssh://`Git URL，或 `git@host:owner/repo.git`。通过 `#ref` 指定版本。
- GitHub 或 GitLab 上的 Release、标签或树页面 URL（`.../releases/tag/v1.2.0`、`.../-/tree/main`）。
- Orca 主机上的插件目录路径。

省略版本时，Orca 安装最新的版本标签（`vX.Y.Z`），没有标签则用默认分支，并始终锁定到精确提交。结果会列出版本、提交、发布者和仓库。

```text
ORCA plugin install acme/dusk-theme --json                     # content only: installs and enables
ORCA plugin install acme/notes-panel@v1.4.0 --json             # code: exits 3 with approval_required
ORCA plugin install acme/notes-panel@v1.4.0 --approve ap1-… --json
ORCA plugin update --all --json
ORCA plugin uninstall acme.notes-panel --json
```

`plugin update` 会将目录安装更新到目录当前提供的版本。Git 安装若原先使用版本标签，就更新到最新版本标签；若使用分支，就更新到该分支的最新提交；若固定到提交，则保持原提交。来自同一仓库且不要求新权限的更新沿用既有批准。增加能力、提高执行级别、新增命令、快捷键或面板，或改从其他仓库发布（包括主题和语言包）时，会返回 `approval_required`，具体列出变化。批准前原版本可以继续使用。`--all` 会更新所有能更新的插件。只要有插件在等待授权，它就以 3 退出，逐个给出 `--approve` 命令，即使另有更新失败也一样。没有待授权项但有失败时，以 1 退出并列出各失败项，各插件的错误码放在 `error.data.failed`。已安装的更新会保留。

`plugin uninstall` 和 `plugin catalog rm` 始终无需批准。`plugin catalog add` 一定需要，因为目录决定 Orca 从哪些仓库安装和自动更新。首次运行时返回 `approval_required`，并给出与具体 URL 和分支绑定的 `cat1-…` 指纹。

<a id="private-repositories"></a>

## 私有仓库

Git 在 Orca 主机上运行，传入 `--environment` 时就在该服务器上运行。它使用该机器的 Git 凭证且从不交互提问。无需给 `orca` 传凭证，只需在主机上配置一次 Git。

- GitHub HTTPS：先运行 `gh auth login`，再运行 `gh auth setup-git`。GitLab 用 `glab auth login`。其他服务使用任意凭证助手，例如 Git Credential Manager、osxkeychain 或 libsecret。
- SSH：把服务器接受的密钥放在 `ssh-agent` 中，并把服务器主机密钥放入 `known_hosts`，然后用 `git@github.com:owner/repo.git` 安装。

```text
ORCA plugin install git@github.com:acme/private-panel.git --json
ORCA plugin install https://github.com/acme/private-panel --json
```

如果该主机的 Git 无法读取仓库，命令会以 `git_auth_failed` 失败。`error.data` 提供该主机的 `executionHost`、`transport`（`https` 或 `ssh`）、`gitHost` 和 `nextSteps`。不得将令牌或密码放进 URL，Orca 会拒绝。

<a id="approval"></a>

## 授权

- 纯内容插件（应用主题、终端主题、图标主题、语法和语言包）无需批准即可加载、安装和启用。
- 能运行代码或在 Orca 中执行操作的插件（涉及面板、编辑器、命令、快捷键、Worker 或能力权限）会以 `approval_required` 失败，退出码为 3。`error.message` 和 `error.data` 会具体说明拟授予的权限、需要批准的原因，并给出 `error.data.command`，即带 `--approve <fingerprint>` 的原命令。
- 指纹与插件、版本、文件及权限绑定。如果插件、版本或文件集变化，或者请求更多权限，会返回 `approval_stale`，列出新的授权项并给出新指纹。
- 批准后，插件会在用户的机器或服务器上获得真实权限。除非用户已明确要求这个插件及这些权限，否则带 `--approve` 重跑前先征询用户。只能传入 Orca 为该条命令返回的指纹。每次批准都会作为 CLI 授权写进插件审计日志。
- `install` 和 `update` 先检查授权再做写入。未获批准时，不安装任何内容，正在运行的版本也保持原样。对于 Orca 官方目录以外的来源，消息还会注明发布者（仓库所有者）和源仓库。Orca 未审核这些代码，请将这些信息展示给用户。
- 开发目录未获批准时仍处于加载状态，但其中任何内容都不会运行。
- 开发目录获批后，后续代码修改可直接执行。新增能力、提高执行级别或改动命令和快捷键需要重新批准。
- `disable`、`restart`、`uninstall`、`dev unload` 和 `catalog rm` 始终无需批准。

<a id="publish"></a>

## 发布

发布没有专用命令。使用 Git 和 `gh`，并采用用户自己的凭证。

1. `plugin validate .` 必须通过，变更必须提交并推送到插件归属的 GitHub 仓库。该仓库的所有者即为发布者。
2. 在 `orca-plugin.json` 中设置 `version` 并提交，为该提交打上 `v<version>` 并推送标签，执行 `git tag -a v1.2.0 -m v1.2.0 && git push origin v1.2.0`。
3. 用 `gh repo edit <owner>/<repo> --add-topic orca-plugin` 为仓库添加 `orca-plugin` 主题。
4. 在 `https://www.onorca.dev/plugins/<owner>/<repo>` 查看收录状态。

要加入目录（`orca-catalog.json`），提交插件后运行 `plugin release-entry <dir>`。它会打印 `HEAD` 所需的 `releases` 条目，插件位于子目录时还会打印 `source.path`。将输出粘贴进目录，最新条目排在最前。

发布结果公开，并使用用户的 GitHub 身份。仅在用户要求发布时执行。
