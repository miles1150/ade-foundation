# Orca 移动端

Orca 的 React Native 配套应用。可以在手机上查看 Worktree 和终端输出，并发送命令。

本地开发会运行两个进程。

- 从仓库根目录启动 Orca 桌面端（Electron），在端口 `6768` 提供移动端 WebSocket RPC 服务。
- 从 `mobile/` 启动 Expo Metro，在端口 `8081` 提供 React Native 应用。

除非命令另有说明，移动端应用命令都在 `mobile/` 目录下运行。

Node 命令 `pnpm rpc:diff` 和 `pnpm rpc:record` 使用链接到 `../src/packages/process-host` 的开发依赖。安装移动端依赖会建立链接，`tsx` 以 `orca-source` 条件运行源码，因此这些命令封装无须安装桌面端依赖或构建包。稀疏检出时应保留此源码目录。录制测试套件运行到桌面端模块时仍需要仓库根目录的依赖。React Native 应用本身不导入此宿主包。

<a id="prerequisites"></a>

## 前置条件

- Node.js 24+
- pnpm
- 构建模拟器或实体设备版本所需的 Xcode 和/或 Android Studio 工具链
- 手机上的 Expo Go；需要原生模块时，改用开发客户端构建
- 使用实体手机测试时，手机与桌面设备须位于同一局域网

<a id="start-desktop-orca"></a>

## 启动 Orca 桌面端

从仓库根目录运行：

```bash
pnpm install
pnpm dev
```

确认移动端 RPC 服务正在监听：

```bash
lsof -nP -iTCP:6768 -sTCP:LISTEN
```

修改 Electron 主进程代码后，重新启动 `pnpm dev`。Metro 热重载仅适用于移动端 JavaScript 包。

<a id="start-the-mobile-app"></a>

## 启动移动应用

```bash
cd mobile
pnpm install
pnpm start
```

在 iOS 上用手机相机扫描 Expo 二维码，在 Android 上用 Expo Go 扫描。

原生开发客户端构建命令：

```bash
pnpm native ensure ios       # or: pnpm native ensure android [--device <name|udid|serial>]
pnpm start --dev-client
```

`ensure` 根据原生输入计算 Expo 指纹，这些输入包括原生依赖、配置插件、`modules/`、`patches/` 和 Expo 配置。缓存命中（**HIT**）时，几秒内就会把缓存构建安装到已启动的模拟器。未命中（**MISS**）时，重新生成 `ios/` 或 `android/`，运行 `expo run:<platform>` 并缓存产物。`--rebuild` 可强制重建。

构建按指纹缓存到用户缓存目录，供所有 Worktree 复用。macOS 为 `~/Library/Caches/orca-mobile/native-builds`，Linux 为 `$XDG_CACHE_HOME/orca-mobile/native-builds`，Windows 为 `%LOCALAPPDATA%\orca-mobile\native-builds`，也可用 `ORCA_MOBILE_NATIVE_BUILD_CACHE_DIR` 指定目录。每个平台保留最近三份。`app.config.js` 还将该缓存注册为 Expo 的 `buildCacheProvider`，因此直接执行 `pnpm ios` 或 `pnpm android` 会优先安装缓存构建。只有 `ensure` 会写入缓存，因为 `expo run` 会复用现有 `ios/` 或 `android/` 目录，即使该目录由旧输入生成。Expo 在 iOS 上仅缓存模拟器构建，不缓存实体设备构建。

`pnpm native fingerprint` 输出当前哈希。PR 的 `Mobile native fingerprint` 任务会在摘要中说明哈希是否变化。若变化，开发客户端须重新构建原生代码。

<a id="pair-with-desktop-orca"></a>

## 与 Orca 桌面端配对

1. 打开 Orca 桌面端。
2. 进入 Settings > Mobile（设置 > 移动端）。
3. 用移动应用扫描配对二维码。
4. 确认移动端宿主端点为 `ws://<desktop-ip>:6768`。

Android 模拟器使用 `ws://10.0.2.2:6768`。实体设备使用桌面端的局域网 IP，例如 `ws://192.168.0.179:6768`。

如果手机上有过期的宿主条目，在应用中移除后重新配对。

<a id="development-paths"></a>

## 开发方式

<a id="android-phone"></a>

### Android 手机

1. 从 Google Play 安装 Expo Go。
2. 运行 `pnpm start`，用 Expo Go 扫描二维码。
3. 需要原生模块时运行 `pnpm exec expo run:android`。
4. 使用 `pnpm start --dev-client` 运行开发客户端。

<a id="ios-simulator"></a>

### iOS 模拟器

1. 从 App Store 安装 Xcode。
2. 运行 `pnpm start --ios`，在 iOS 模拟器中打开应用。

<a id="physical-phone-debugging"></a>

## 实体手机调试

可以用已连接设备的调试工具检查手机界面：

```bash
orca snapshot --json
orca click --element @e3 --json
orca fill --element @e1 --value "ls" --json
orca screenshot --json
```

先用 `snapshot` 查找当前的元素引用，再对这些引用执行点击或填充。修改移动端文件后，Metro 通常会自动热重载。如果需要重新执行 `terminal.subscribe`，可以退出会话界面再进入。

<a id="terminal-streaming-repro-without-a-phone"></a>

## 不用手机复现终端流问题

设备未渲染终端输出时，用以下方法判断问题出在服务端推流，还是 WebView 或界面：

```bash
cd mobile
ORCA_MOBILE_WS_URL=ws://127.0.0.1:6768 pnpm exec tsx scripts/test-subscribe.ts <deviceToken> <serverPublicKeyB64>
```

可以将 Worktree 选择器作为第三个参数：

```bash
pnpm exec tsx scripts/test-subscribe.ts <deviceToken> <serverPublicKeyB64> "id:<worktreeId>"
pnpm exec tsx scripts/test-subscribe.ts <deviceToken> <serverPublicKeyB64> "path:/absolute/worktree/path"
pnpm exec tsx scripts/test-subscribe.ts <deviceToken> <serverPublicKeyB64> "name:my-worktree"
```

预期结果包含：

```text
streamSawMarker: true
readSawMarker: true
```

复现脚本失败时，先查桌面端 Runtime 和 PTY 路径。如果脚本通过但手机仍是空白，检查会话界面，或 `TerminalWebView` 的就绪及排队逻辑。

<a id="terminal-color-repro-without-a-phone"></a>

## 不用手机复现终端颜色问题

适用于切换标签页后终端颜色消失的情况。在目标 Worktree 中打开一个 Claude Code 终端和至少一个其他终端，然后运行：

```bash
cd mobile
ORCA_MOBILE_WS_URL=ws://127.0.0.1:6768 pnpm exec tsx scripts/repro-terminal-colors.ts \
  <deviceToken> <serverPublicKeyB64> "id:<worktreeId>"
```

脚本按 A → B → A 的顺序抓取 `terminal.subscribe` 快照，把原始快照写到 `mobile/terminal-color-repro/`。若两个 A 快照的 `sgrColor` 数量不同，说明桌面端快照在切换中发生了变化。若数量相同，ANSI 颜色数据仍在，问题出在移动端回放或渲染。

<a id="validation"></a>

## 验证

提交移动端终端相关变更前运行以下检查：

```bash
cd mobile
pnpm exec tsc --noEmit
pnpm run check:tests-typecheck
pnpm lint
cd ..
pnpm typecheck:node
```

`tsc --noEmit` 读取 `tsconfig.json`，其中排除了测试文件，Metro 因此不会打包测试。`tsconfig.test.json` 将它们纳回检查范围，`pnpm run typecheck:tests` 会显示完整错误。`check:tests-typecheck` 是建立在它之上的 Ratchet 门禁，以 `tests-typecheck-baseline.txt` 中目前无法通过类型检查的 127 个测试文件为 Baseline。原本能通过的文件出现错误时，门禁失败。Baseline 内的文件开始通过时也会失败，须用 `node scripts/check-tests-typecheck-ratchet.mjs --prune` 将其移出。列表只能缩小。

同一门禁会先清点编译程序的文件。磁盘上每个 `*.test.ts(x)` 文件都必须纳入程序，或在脚本的 `TESTS_OUTSIDE_PROGRAM` 中列出并说明原因。否则，被 `tsconfig.test.json` 排除的测试会悄悄脱离 Ratchet。相邻的 `Foo.test.ts` 与 `Foo.test.tsx` 也可能有这个问题：通配的 `include` 会选扩展名优先级更高的前者，跳过后者。

<a id="localization"></a>

## 本地化

界面文案通过 `src/i18n` 本地化，调用方式和语言与桌面端一致。

- 组件和钩子中，先调用 `const t = useMobileTranslation()`，再用 `t('area.thing.label', 'English text')`。函数会随语言变化，因此须纳入 memo 和回调的依赖。
- 辅助函数和命令式代码（警报、通知）使用 `src/i18n/mobile-i18n` 的 `translate(key, fallback, options)`。在展示文字时调用，不要放在模块作用域。
- 数量：`count === 1 ? t('x.files_one', '{{count}} file', { count }) : t('x.files_other', '{{count}} files', { count })`。
- 日期和数字：调用 `Intl` 格式化器时传入 `getUiIntlLocale()`，避免传 `undefined`。
- 标识与显示文字分开，翻译后的字符串不可用于比较或作为键。

从仓库根目录运行 `pnpm sync:mobile-localization`，把新键加入 `src/i18n/locales/en.json`。其他语言目录可能更新较晚，缺失时会回退到英语。CI 会运行 `pnpm verify:mobile-localization` 和 `pnpm verify:mobile-localization-coverage`。iOS 权限提示位于 `locales/<lang>.json`。

<a id="android-release-signing"></a>

## Android 发布签名

`plugins/android-release-signing.js` 向生成的 `android/app/build.gradle` 添加 `release` 签名配置。构建时读取 `ORCA_ANDROID_KEYSTORE_PATH`、`ORCA_ANDROID_KEYSTORE_PASSWORD`、`ORCA_ANDROID_KEY_ALIAS` 和 `ORCA_ANDROID_KEY_PASSWORD`，不会将这些值写入项目。缺少这些值时，本地发布构建沿用 Expo 的调试密钥。

这些机密中存放的密钥库是 Play **上传密钥**。Google 用仅由其持有的 Play 应用签名密钥（SHA-256 `A0:A6:67:69:…:DA:07`）为每次上传重新签名。以下机密有任何缺失，工作流都会在构建前失败。

| 名称                             | 类型   | 值                                    |
| -------------------------------- | ------ | ------------------------------------- |
| `ORCA_ANDROID_KEYSTORE_BASE64`   | secret | Base64 编码的上传密钥库               |
| `ORCA_ANDROID_KEYSTORE_PASSWORD` | secret | 密钥库密码                            |
| `ORCA_ANDROID_KEY_ALIAS`         | secret | 密钥别名                              |
| `ORCA_ANDROID_KEY_PASSWORD`      | secret | 密钥密码（PKCS12 中与密钥库密码相同） |
| `ORCA_PLAY_SERVICE_ACCOUNT_JSON` | secret | 有发布权限的服务账号的 JSON 密钥      |

<a id="android-release"></a>

## Android 发布

Android 的应用 ID 为 `dev.orca.app`，iOS 保持为 `com.stably.orca.mobile`。推送 `android-v<version>` 标签或手动运行 `.github/workflows/mobile-android-release.yml`，会执行以下步骤。

- 使用上传密钥构建 AAB，并上传到 Play 内部测试轨道。
- 下载 Google 为该 versionCode 签名的通用 APK（`fastlane android download_signed_apk`）。其 `V3.0 Signer` 必须为 Google 的应用签名密钥，否则工作流失败。如果 APK 含有 Play 自动保护代码，例如执行许可证检查的 `com.pairip` 类，工作流也会失败。这类检查会在 Google Play 停用或无法访问的地方关闭应用，例如中国大陆。在 Play Console 的 Test and release > App integrity 中始终关闭**自动保护**。
- 将 APK 和对应的 `.sha256` 作为 `android-v<version>` GitHub 预发布版本发布。

从 Play 和 GitHub 安装的是同一个签名应用，可交叉更新。正式发布须在 Play Console 手动提升。手动运行且关闭 `publish_github_release` 时，只构建 AAB 并让 Play 验证（`validate_only`），不发布。

Play 会拒绝用过的 versionCode，因此每次发布都要提高 `expo.android.versionCode`。忘记更新时，上传会在发布任何内容之前失败。

应用在 Runtime 检查安装来源（`modules/orca-play-store-presence`）。若来自 Play Store，不显示 GitHub 更新卡片，也不显示 “Check for updates” 一行。其他安装会检查 GitHub 上的 `android-v` 版本。已退役的 `com.stably.orca.mobile` 应用检查 `mobile-android-v`。

<a id="protocol-version-compatibility"></a>

## 协议版本兼容性

移动端和桌面端通过带版本号的协议通信。App Store 上的移动端更新比桌面端晚 24～48 小时，因此两端在 `status.get` 中交换版本号，可以直接阻止确实不兼容的组合，避免应用在无提示的情况下异常运行。

常量分布在两个文件中，因为 Metro 无法解析 `mobile/` 之外的路径。

- `src/shared/remote-runtime/protocol/protocol-version.ts` 定义 `DESKTOP_PROTOCOL_VERSION` 和 `MIN_COMPATIBLE_MOBILE_VERSION`。
- `mobile/src/transport/connection/protocol-version.ts` 定义 `MOBILE_PROTOCOL_VERSION` 和 `MIN_COMPATIBLE_DESKTOP_VERSION`。

目前这四个常量使 `evaluateCompat` 始终返回 `{ kind: 'ok' }`，不会阻止连接。传输格式已经就绪，可以按需启用检查。

<a id="when-to-bump"></a>

### 何时提高版本

有以下**破坏兼容性**的变更时，提高 `DESKTOP_PROTOCOL_VERSION`，需要时同步提高移动端的 `MOBILE_PROTOCOL_VERSION`。

- 移除移动端会使用的 RPC 方法或必填参数。
- 改变移动端会读取的现有字段的含义，例如单位或可空性。
- 改变加密、帧格式或认证握手。

以下增量变更无须提高版本。

- 新增 RPC 方法。
- 为既有方法新增可选字段。
- 在 `terminal.subscribe` 中新增事件类型。

桌面端发布需要特定最低移动端版本才能安全工作的变更时，设置 `MIN_COMPATIBLE_MOBILE_VERSION` 作为阻断开关。移动端的 `MIN_COMPATIBLE_DESKTOP_VERSION` 同理。

判定为 `blocked` 时，`mobile/src/components/host-connection/ProtocolBlockScreen.tsx` 会展示界面，引导用户更新。移动端过旧时，若已安装应用的更新检查知道最新版本，则直接打开该版本。否则，iOS 打开 App Store，Play 安装打开 Google Play，其他 Android 安装打开 GitHub Releases。桌面端过旧时打开 GitHub Releases。

本地验证阻断界面时，在 `mobile/src/transport/connection/protocol-version.ts` 中设置 `MIN_COMPATIBLE_DESKTOP_VERSION = 999`，重新构建并与任意桌面端配对。合并前撤销该改动。

<a id="mock-server"></a>

## Mock 服务器

没有运行 Orca 桌面实例时，也可以开发移动应用。

```bash
pnpm mock-server           # starts mock WebSocket server on port 6768
```

在应用中使用端点 `ws://localhost:6768` 和令牌 `mock-device-token` 连接。

<a id="environment-variables"></a>

### 环境变量

- `MOCK_NATIVE_CHAT=1`：提供原生聊天场景（一个存活的 agent 标签页、空会话记录、图片上传），取代默认终端 Fixture。
- `MOCK_FORKED_CHATS=1`：提供一个工作区，其中的原生聊天包括一个分叉、一个分叉的分叉、一个未命名分叉和一个沿用旧构建 `… fork` 名称的分叉。涵盖聊天标签页、agent 行、Session History 和命名数据流，以验证分叉标记。
- `MOCK_CHAT_AGENT=omp`：与 `MOCK_NATIVE_CHAT=1` 同用，提供 OMP 标签页和四条已解码的会话记录消息，含工具调用和结果，取代默认 Claude 场景。该场景特意省略 `transcriptPath`，以验证从旧版钩子发现可读会话记录的逻辑。当前 OMP 钩子可能提供路径。
- `MOCK_SERVER_KEY_FILE`：将服务器密钥对跨重启持久化，已配对设备得以继续使用固定的公钥。文件缺失或无效时会重新生成密钥并发出警告，设备必须重新配对。

<a id="scenario-control-files"></a>

### 场景控制文件

每个请求都会读取控制文件，因此可以在会话中途切换行为。重启会重新生成 E2EE 密钥并要求重新配对。把模式写入文件即可，删除文件则恢复默认值。

- `MOCK_SEND_MODE_FILE`（默认为系统临时目录下的 `orca-mock-send-mode`）：`accept`（默认）接受发送，`error` 以 `mobile_input_floor_unavailable` 报错，其他值则将发送报告为拒绝。
- `MOCK_TERMINAL_LIST_MODE_FILE`（默认为系统临时目录下的 `orca-mock-terminal-list-mode`）：`omit` 返回空终端列表，`other` 返回省略聊天句柄的列表，其他值会正常列出该句柄。
- `MOCK_TERMINAL_STREAM_MODE_FILE`（默认为系统临时目录下的 `orca-mock-terminal-stream-mode`）：`dead` 对订阅先回 `subscribed`、再回 `end`，模拟 PTY 已消失，覆盖重新订阅次数限制和终端清理。其他值正常推流。

<a id="connecting-to-real-orca"></a>

## 连接真实 Orca

1. 启动 Orca 桌面端并启用 WebSocket 传输。
2. 在 Orca 中进入 Settings > Mobile，用本应用扫描二维码。
3. 二维码中包含连接端点、设备令牌和 TLS 指纹。

<a id="project-structure"></a>

## 项目结构

```
mobile/
├── app/                   # Expo Router screens (file-based routing)
│   ├── _layout.tsx        # Root layout with navigation stack
│   ├── index.tsx          # Home screen — paired hosts list
│   └── pair-scan.tsx      # QR code scanning screen
├── src/
│   ├── terminal/          # Terminal WebView and xterm bridge
│   └── transport/         # WebSocket RPC client
├── scripts/
│   ├── test-subscribe.ts  # Desktop streaming repro without a phone
│   └── mock-server.ts     # Standalone mock WebSocket server
└── assets/                # App icons and splash screen
```
