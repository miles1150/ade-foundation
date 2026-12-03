# macOS 更新前后的终端权限

修改打包版 macOS 终端 Daemon 的启动、复制或清理方式，或准备把可执行文件缺失判定为权限拒绝前，请先阅读本文。背景见 Issue [#13921](https://github.com/stablyai/orca/issues/13921)，签名后的原生验证证据见 PR #25848。

<a id="why-a-signed-copy-started-by-launchd"></a>

## 为什么用 launchd 启动已签名副本

从应用 Fork 的 Daemon 以 `Orca Helper` 运行。macOS 将其隐私访问归因到原路径上的应用。更新替换该路径期间，Daemon 若第一次访问受保护文件，系统会拒绝访问。即使新应用包到位，且「系统设置」仍显示已有授权，拒绝结果也会持续。单独删除可执行文件不会引发该问题，已经读过受保护文件的 Daemon 在旧可执行文件被删后仍可运行。

因此打包的 macOS GUI 应用从更新器不会触及的专用副本启动 Daemon。

- 每份 macOS 应用包都带有签名的辅助程序 `Contents/Helpers/Orca Agents.app`（约 124 MiB）。主可执行文件使用 `src/shared/node-runtime/node-runtime-pin.ts` 中固定版本的 Node，另含 Daemon 的 `out/main` JavaScript 和对应架构切片的 node-pty。`config/scripts/macos/terminal-host-bundle/macos-terminal-host-bundle.cjs` 在 `afterPack` 中构建、签名并启动辅助程序，验证一次 PTY 往返。布局、Info.plist、最低系统版本、架构或签名有偏差时，构建失败。
- `macos-daemon-bundle.ts` 为每份辅助程序构建保留一份副本，用其 CDHash 命名，路径为 `userData/daemon-host/macos/terminal-host-<cdhash>/app.noindex/Orca Agents.app`。只从运行中主进程所在的应用包中读取辅助程序。若已有副本就直接复用。否则先克隆到同级 `.staging-<pid>-*` 目录（APFS 用克隆，其他文件系统用常规复制），再通过 `codesign --verify --strict -R "=<app designated requirement>"` 验证一次，最后通过一次 `rename` 发布。如果其他进程同时发布并抢先完成 `rename`，可继续使用其结果。没有辅助程序的应用回退到 Fork。
- `macos-daemon-launchd.ts` 用副本中的 Node 执行副本中的 `daemon-entry.js`，将其作为非持久的 launchd 作业运行。这样 Daemon 使用 Orca 自身的身份，不依赖 UI 进程可被更新替换的路径。每份配置和协议对应固定的标签（`com.stablyai.orca.terminal.<profile hash>.v<protocol>`）。Bootstrap 前会移除该标签下已停止的作业。作业仍运行时，在限定时间内等待其退出并由 launchd 清退。超时后，仅对当前协议标签执行下文的残留服务恢复，恢复无法释放标签时视为致命错误。作业不可读也视为致命错误。`--entry-path` 仍指向已安装应用的入口，供替换前预检比较。由于环境变量可能含有凭据，作业文件权限为 0600，Bootstrap 后立即删除。它将 `AssociatedBundleIdentifiers` 设为 `com.stablyai.orca`，使未经 SMAppService 安装的 launchd 作业能为「本地网络」访问声明所属应用。就绪检查沿用常规的认证握手，通过启动 nonce 限定本次启动。

Node 服务端、SSH 主机、未打包构建、Linux 和 Windows 继续使用 Fork 启动器。接管现有 Daemon 时不复制。遥测用 `spawner_path_class=stable-copy` 标记从副本启动的 Daemon。

实际只有 Developer ID 签名的构建会走辅助程序路径。本地 ad hoc 构建的指定要求是 cdhash，辅助程序是不同的二进制文件，无法匹配该要求，因此会回退到 Fork。

<a id="why-the-helper-is-comstablyaiorca"></a>

## 辅助程序为何使用 `com.stablyai.orca`

TCC 根据签名指定要求记录授权。Orca 的要求由标识符和签名团队组成。使用应用本身的标识符签名，辅助程序就能继承所有现有授权，包括只能由用户手动添加的「完全磁盘访问权限」。不同标识符会被视为新客户端，文件夹访问提示将显示新名称，每个用户也会多出一条需授权的「完全磁盘访问权限」记录。

辅助程序的包、可执行文件和显示名称均为 `Orca Agents`，标识符、签名团队及指定要求仍与 Orca.app 一致。现有的终端 Agent 进程因此获得明确名称，同时继续沿用原隐私客户端。在独立宿主支持启动服务商进程、且可解析其可执行文件时，受支持的本地 macOS 原生聊天服务商也会在该宿主下启动。宿主启动应用原生的服务商宿主进程（`orca-provider-exec`），并把该进程的所有管道接回应用。这样，应用仍能像直接启动一样管理、停止和恢复聊天，重启独立宿主时聊天也不会结束。遇到旧版或不受支持的宿主、宿主可执行文件不可用、连接或 Ping 检查失败、Fork 回退以及远程或服务端路径时，仍直接启动。接管旧 Daemon 后，原名称保留到其退出。Fork 回退及 Windows 下沿用原命名。

每次通过宿主启动服务商之前，实际通过认证的宿主都会枚举工作文件夹。只有读取成功才走宿主启动。拒绝、结果未知、超时或不支持探测时，在发出任何宿主启动请求前改用现有直接启动流程。若确认宿主无法读取文件夹而应用本身可以读取，则显示同终端一致的文件夹访问通知。之后宿主成功读取会清除旧的拒绝记录。此检查只反映启动时能否访问工作文件夹。工具之后打开其他文件夹、或启动后授权被撤回，都无法通过这次检查预测。

<a id="macos-floor"></a>

## macOS 最低版本

辅助程序的 Node 声明 `LC_BUILD_VERSION minos 13.5`，与辅助程序的 `LSMinimumSystemVersion` 和 `NODE_RUNTIME_DARWIN_MINIMUM_OS` 一致。升级固定的 Node 版本时若改变了这一最低要求，打包失败。低于 13.5 时，启动器在复制前返回，继续使用 Fork，即保留 #25848 前的行为。Orca 本身要求 macOS 13.4，因此只有 13.4.x 的 Mac 会走这条路径。

<a id="first-launch"></a>

## 首次启动

macOS 首次从新路径运行二进制文件约需额外 1 秒。每个构建第一次启动 Daemon 都会多等约 1 秒，之后复用副本，无额外开销。首次执行时，Daemon 的 `/usr/bin/login` 预检可能超时，遇到这种情况会直接启动该次 Shell。

<a id="security"></a>

## 安全性

辅助程序是一个已签名、可「以 Orca 身份运行任意 JS」的二进制文件。它接受 `NODE_OPTIONS` 和任意脚本路径，不受 Electron fuse 约束。Orca 自身的二进制文件已经启用了 RunAsNode fuse，具有同等能力，辅助程序没有扩大暴露范围。

<a id="fallback-states"></a>

## 回退状态

仅当本次尝试中没有作业还可能占用端点时，`launchMacDaemonFromStableBundle` 才返回 null，让启动器回退到 Fork。它会记录一行 `[daemon] macOS terminal host fallback reason=<…>`，给出 `MacStableLaunchFallbackReason` 的具体值。

- `prepare-failed` 涉及辅助程序、副本、签名或作业文件。
- `deadline` 表示达到截止时间。
- `bootstrap-refused` 表示 launchd 拒绝作业，且该作业已经不存在。
- `exited-before-ready` 表示作业在响应就绪检查前停止。
- `endpoint-taken` 表示已有其他 Daemon 占用端点，随后由 Fork 路径正常接管。

出现 `bootstrap-refused` 或 `exited-before-ready` 后，如果副本无人使用则会删除，下次启动重新复制。Bootstrap 超时、作业仍在运行或无法读取作业时会抛出异常。此时并行 Fork 可能让两个进程争用端点。

从开始启动起，稳定副本的启动尝试须在 `MAC_STABLE_LAUNCH_HANDOFF_MS` 内移交，为 Fork 自身的就绪等待和适配器安装留足时间，使其符合 60 秒的启动 PTY 关卡。准备阶段共用一个提前触发的取消信号，给 Bootstrap 和作业的就绪等待留出时间。超过移交截止时间后再回退会抛出异常，避免 Fork 出来的 Daemon 在应用切换到本地 PTY 后才出现。

<a id="cleanup-rule"></a>

## 清理规则

发布或复用当前副本后，每次启动都会发起一次后台回收，每个进程同时最多运行一次。对 `daemon-host/macos/` 下的其他条目（旧副本及进程崩溃后留下的暂存目录），如果 `lsof +D` 确认没有进程使用，就删除。`lsof +D` 即使列出使用者，退出码也可能为 1，因此只有 stdout 为空才认定无人占用。出现超时、stderr、输出截断或其他退出码时保留副本。只有该应用会启动 Daemon，且只从当前副本启动，因此不会有其他路径启动非当前副本。目录名中带有本进程 PID 的暂存目录会跳过，因为复制可能仍在进行。

<a id="launchservices-and-spotlight"></a>

## LaunchServices 与 Spotlight

辅助程序没有声明链接、文档或类型，`CFBundleVersion` 低于主应用，并声明 `LSUIElement`。在已签名的原型验证中，内嵌和复制出的辅助程序都没有被注册。副本放在 Spotlight 跳过的 `.noindex` 目录里，Orca 不会主动注册。用 launchd 启动 Daemon 不会留下注册记录，但其他进程若直接运行副本的可执行文件，macOS 可能会注册它。因此回收时先对应用包执行 `lsregister -u`，再删除。回收支持识别闲置副本中的 `Orca Agents.app` 和旧版 `Orca Terminal Host.app`，因此更改当前程序包名称也不会遗留旧的 LaunchServices 注册。

禁止显式注册副本（`lsregister -f` 或 `LSRegisterURL`）。

<a id="executable-uuid"></a>

## 可执行文件 UUID

辅助程序是终端进程的责任进程。macOS 的「本地网络」隐私机制通过责任进程主可执行文件的 `LC_UUID` 将其映射到应用（TN3179）。同一 Node 构建的所有安装共享原版 Node 的 UUID，导致 Orca 终端和使用该 Node 的其他程序双向共享「本地网络」授权判定。即使「系统设置」显示 Orca 已获准，局域网访问仍会被阻止（#21988）。

「本地网络」还会为每个 Bundle ID 缓存一个 UUID，辅助程序与主应用共享 `com.stablyai.orca`。如果辅助程序有独立 UUID，两者就会反复覆盖对方的缓存。验证中出现了来回切换、部分终端和应用连接被拦截，以及更新后再次弹出授权提示的情况。因此打包时按 CPU 类型为辅助程序设置与主可执行文件完全相同的 UUID（#41676，由应用 ID、应用可执行文件名和 CPU 类型派生），并在各发布版之间保持稳定。一旦 UUID 不一致，`verifyMacTerminalHost` 和发布检查都会失败。签名指定要求保持一致，所以文件访问授权不受影响。

<a id="rollback"></a>

## 回滚

如需关闭这项机制，让 `launchMacDaemonFromStableBundle`（`macos-daemon-launchd.ts`）完成平台检查后立即返回 `null`，后续启动就会走 Fork。仍在运行的副本版 Daemon 会照常被接管。副本只能由回收逻辑删除，因此应继续调用 `retireOtherMacDaemonCopies(root, '')`，直至确定所有从副本启动的 Daemon 都已退出。每份副本约占 124 MiB。

<a id="existing-sessions-and-status"></a>

## 现有会话及状态

通过 RPC 或信号关闭时，进程退出共用同一个 5 秒截止时间，在终端拆除前开始计时。拆除停滞时，不能让端点已经注销而 launchd 作业无限存活。

显式触发且未指定目标的「重启」也会恢复旧版本遗留的签名辅助程序作业。这类作业已经取消 PID 记录和端点，却未成功退出。恢复时按本配置的确切 launchd 标签和参数识别作业，忽略更新的协议，保留仍活跃或不可读的端点，以及仍发布 PID 记录的服务。确认后代进程退出后，才终止旧根进程并释放标签。恢复失败只记录日志，当前 Daemon 仍可重启。正常启动仅对当期协议标签执行同一恢复逻辑，且只有等待清退后该标签仍阻塞 Bootstrap 时才会执行（#29361）。旧行为会导致此标签拒绝每个新终端，直到用户手动重启。Node 或 SSH 主机不执行 GUI 服务恢复。

仍在运行的旧 Daemon 会保留它的终端。「设置」分别报告应用和终端宿主的「完全磁盘访问权限」。终端被拒绝访问时，可关闭该终端或重启 Daemon 来恢复。打包钩子也会给主程序包和每个 Helper 添加「桌面」「文稿」和「下载」的权限用途说明，因为 Fork 回退仍在 `Orca Helper` 内承载终端。
