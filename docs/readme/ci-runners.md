# CI Runner

默认使用 GitHub 免费托管的标准 Runner。仓库为公开仓库，Enterprise 方案允许同时运行 1,000 个作业（其中 macOS 50 个）。以下场景使用 Blacksmith。

- macOS 打包，包括 adhoc、hourly 和 `release-mac-build.yml`。托管的 `macos-15` 无法启动由 `afterPack` 验证的打包版 x64 终端宿主。

PR 检查、Linux 和 Windows 构建（包括 Windows adhoc 和 hourly 构建）、模板资格验证、Node 服务端流水线和基准测试全部使用 GitHub 托管的 `ubuntu-*`、`macos-15` 和 `windows-2022` Runner。单元测试在 `ubuntu-24.04-arm` 上分成 12 片，效果相当于原先 Blacksmith 的五个 8-vCPU 分片。可通过 `ORCA_UNIT_FULL_SHARD_COUNT` 调整数量。预检（Lint 和类型检查）也在托管 ARM Runner 上运行。分片、打包和布局判定均无需等待预检，所以较慢的 Runner 不会拖长关卡的关键路径。布局判定和仅供参考的 E2E 流水线使用 `ubuntu-24.04`。Git 兼容性每个托管作业只测试一个 Git 版本，同时在单个 4-vCPU Runner 上运行三条流水线曾使真实 Git 测试超时。

矩阵的平台键须与 Runner 标签分开。平台键决定原生构建槽位、架构、缓存标识及上传条件。

<a id="cache-stores"></a>

## 缓存存储

Linux 和 Windows 的所有作业共用 GitHub Actions 缓存。Blacksmith 上的 macOS 打包作业使用 Blacksmith 的透明缓存。原生模块缓存键包含操作系统镜像，因此使用托管 `ubuntu-22.04` 的作业需要同样使用托管 `ubuntu-22.04` 的预热作业。

GitHub Actions 每仓库缓存上限为 10 GB，超出时优先淘汰最久未使用的条目。从 `main` 预热共用缓存，避免在每个 PR 中保存大型或一次性产物，优先采用 `.github/actions` 里仅查询和仅还原的模式。

<a id="production-signing"></a>

## 生产签名

SignPath 要求签名工作流中的每项作业都使用 GitHub 托管 Runner，包括可重用工作流内的作业。`release-cut.yml` 的模板资格验证、依赖安全检查和共享 JavaScript 编译均在 GitHub 托管 Runner 上运行。

Mac 生产构建在独立调度的 `release-mac-build.yml` 中使用 Blacksmith。保留该工作流针对确切运行实例的身份校验和发布关卡。若将更多生产工作迁往 Blacksmith，需要另建隔离工作流。在 `release-cut.yml` 内更改 Runner 标签会破坏签名来源可追溯性。

<a id="platform-exceptions"></a>

## 平台例外

- Windows 签名及其演练继续使用 GitHub 托管 Runner，以满足 SignPath 的来源要求。
- Linux libc 资格验证继续使用固定版本的 manylinux 和 Alpine 容器。

Runner 可用性参见 <https://docs.blacksmith.sh/blacksmith-runners/overview>。
签名要求参见 <https://docs.signpath.io/trusted-build-systems/github>。
