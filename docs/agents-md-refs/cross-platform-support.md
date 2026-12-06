# 跨平台支持

Orca 支持 macOS、Linux 和 Windows。所有平台相关行为都须在运行时检查平台。

- **产品身份**　应用数据目录、深链协议和本地 Daemon 端点从 `product-config` 派生。已发布的 RPC 字段和项目文件协议继续兼容。
- **凭证**　业务层通过 `SecretStore` 加密和读取凭证。Desktop 与 orcad 的 `portable-file` 共用产品凭证目录，迁移时一并复制主密钥、校验记录和对应的密文存储。
- **原生验签**　提交 PR 前运行 `pnpm harness:verify --base <base>`，按回执到相应宿主运行原生门禁。

- **键盘快捷键**　切勿写死 `e.metaKey`。使用平台判断（`navigator.userAgent.includes('Mac')`），在 Mac 上选择 `metaKey`，在 Linux 和 Windows 上选择 `ctrlKey`。Electron 菜单快捷键使用 `CmdOrCtrl`。
- **界面快捷键标签**　在 Mac 上显示 `⌘` / `⇧`，其他平台显示 `Ctrl+` / `Shift+`。
- **文件路径**　使用 `path.join` 或 Electron/Node 的路径工具，切勿假定分隔符是 `/` 或 `\`。
- **Windows 终端 Shell**　`--shell` 选择终端本身使用的 Shell。`--command` 会把命令输入主机已经启动的 Shell，因此通过 `command` 指定 Shell 会在其中另起子进程。
- **Windows 初始化脚本**　初始化或执行命令的运行器默认使用 `.cmd` 批处理，脚本首行为 `#!` 时例外。切勿依据用户的终端 Shell 偏好作此判断，也不要在 Git Bash 面板中用裸 `cmd.exe /c` 启动 `.cmd` 运行器，因为 MSYS 会改写 `/c`。
- **Windows 子进程**　通过 `@orca/process-host` 的 `runProcess` / `spawnProcess` 启动，禁止直接使用 `child_process`。封装固定启用 `windowsHide`，拒绝 `shell: true`，并对 `.cmd` / `.bat` 的参数编码，避免被 `CommandLineToArgvW` 或 `cmd.exe` 错误解析。已识别的 npm/pnpm `.cmd` 垫片会解析至实际目标，启动时完全跳过 `cmd.exe`。
- **Ripgrep**　Orca 为各平台、WSL 和 SSH 远端自带 `rg`。主进程用 `spawnBundledRipgrep`，Relay 用 `resolveRelayRipgrepCommand`。禁止直接使用裸名称 `'rg'`，因为 Windows 启动进程时会先在当前工作目录查找，再查 PATH。本地禁止添加 Git 或 readdir 回退。Relay 的回退链只适用于上传未能到达的主机。
- **Windows 进程枚举**　通过 `src/main/windows/windows-process-table.ts` 读取进程表，禁止另起 `powershell.exe`。
- **Windows MSYS/Git Bash 面板**　每个 PTY 的作业对象创建时须禁用 `JOB_OBJECT_LIMIT_BREAKAWAY_OK`，否则其子进程会脱离该作业。修复前构建的 `conpty.node` 也能通过现有全部关卡。
- **Windows Daemon 主机搬迁**　终端 Daemon 从 `%LOCALAPPDATA%` 下的应用 Runtime 副本运行，该副本不会在自动更新时被清除。
- **macOS 启动 Daemon**　打包版 macOS 应用通过 launchd，从签名终端宿主辅助程序的副本运行终端 Daemon，保证更新后隐私授权继续有效。修改副本、清理逻辑或 Fork 回退前，请阅读 [`macos-daemon-tcc-attribution.md`](./macos-daemon-tcc-attribution.md)。
- **Windows EDR 信号**　添加 `-ExecutionPolicy Bypass`、`-EncodedCommand`、传入已转义自由文本的 `cmd.exe /c`、逐操作启动解释器或运行时 `Add-Type` 编译之前，先评估 EDR 影响。基于行为的 EDR 会对这些行为评分，签名无法消除这些信号。
- **WSL 命令**　用 `buildWslExecArgs` 构造 argv，并始终使用 `--exec`。在 `--` 下，`wsl.exe` 会展开每个参数中的 `$name`，悄悄改写脚本。对需要解析 stdout 的命令，用 `buildWslCapturedLoginShellCommand` 隔离输出，因为交互式登录 Shell 会把发行版横幅写入 stdout。
- **Linux 原生模块**　将 glibc 最低支持版本保持为 Ubuntu 20.04 / glibc 2.31。较新 Runner 从源码编出的模块可能引用最低版本所没有的符号版本，导致应用启动崩溃。随包附带的原生二进制文件若要求更高版本的 glibc，打包会失败。
