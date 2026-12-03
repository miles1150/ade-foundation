# Worktree 存储维护

在仓库中运行以下命令，可预览其所有本地已注册 Git Worktree 的维护项目。

```sh
pnpm reclaim-space
```

在交互式终端中，预览会询问 `Apply this cleanup? [y/N]`，输入 `Y` 即可清理。输入或输出被重定向时只提供预览。可用 `pnpm reclaim-space --apply` 跳过提示并直接执行。

Worktree 中的历史测试检出仅在该 Worktree 闲置 7 天后移除。闲置要求没有运行中的进程引用其路径、HEAD 未移动，且 Git 中已改动或未跟踪的路径没有被修改。要把活跃 Worktree 也纳入范围，先停止该仓库所有 Worktree 的跨版本测试，再预览：

```sh
pnpm reclaim-space --tests-stopped
```

输入 `Y` 执行本次预览，或用 `pnpm reclaim-space --apply --tests-stopped` 直接清理。

此命令复用历史测试缓存、Electron 发行包、开发构建产物和 Vite 缓存的清理脚本。它通过仓库缓存共享完整的 Electron 发行包，移除闲置的 `out/electron-dev` 构建产物，开发时会按需重建。清理范围还包括 30 天未使用、已有使用记录的 `.cache/vite` 依赖缓存，以及超过 30 天且带标记的历史测试检出和共享种子。测试会按需重新生成。源码、Worktree 注册和分支均保留。手动和自动清理也会处理旧依赖安装和构建输出，详见下文。报告的大小为逻辑文件数据量，APFS 克隆和硬链接可能使实际释放空间更小。

用 `--release-cache-min-age-days 7` 缩短历史缓存保留期，或用 `0` 选中所有已识别且完成的历史检出。此年龄选项仅作用于测试缓存。本地检出的年龄取目录修改时间，常规复用不会刷新该时间。共享种子由复制租约保护，无须传参。旧版测试框架读取本地检出时不持有租约，因此只选取闲置 Worktree 中的本地检出。判定沿用上文定义，agent 工具目录等被忽略的文件不计入，无法读取进程表或 Git 操作失败时一律视为活跃。`--tests-stopped` 表示操作者确认测试已停止，并将活跃 Worktree 纳入范围。该选项不会探测运行中的测试。缓存清理跳过符号链接、无效标记、未来格式和持有发布或复制锁的项目。缓存与锁的细节见[版本源码共享](./release-source-sharing.md)。

Vite 开发服务器在启动和关闭时记录缓存使用情况。清理会保留近期使用的缓存、运行中进程拥有的缓存和归属无法验证的缓存，包括引入记录机制之前创建的缓存。维护锁避免清理与服务器启动冲突。桌面和 Web 缓存会一起回收，下次启动开发环境时按需重建。

用 `--repo DIRECTORY` 指定另一处本地仓库。以 Git 的 Worktree 列表为准，涵盖在 Orca 工作区目录以外注册的 Worktree。没有 Git 的 Folder Workspace 不支持仓库级清理。命令在本地主机运行，不检查或删除 SSH 主机上的内容。维护远程仓库时，请在执行主机上运行。

<a id="old-dependency-installs-and-build-output"></a>

## 旧依赖安装和构建输出

常规手动命令和开发环境自动清理都会处理过期的生成文件。

```sh
pnpm reclaim-space
pnpm reclaim-space --apply
```

此步骤保留所选仓库的 Worktree、调用命令的 Worktree，以及 `--exclude-worktree` 指定的目录。它移除超过 30 天、被 Git 忽略且完全未被跟踪的 `node_modules`、`out`、`dist` 和 `build` 目录。识别的包根目录包括仓库根目录、`mobile`、`native/*`、`src/packages/*`、`cloud/apps/*` 和 `cloud/packages/*`，各目录均须有普通的 `package.json` 文件。不会扫描任意目录或用户主目录。用 `--generated-min-age-days 14` 缩短保留期，或用 `0` 纳入较新的生成目录。年龄以目录修改时间为准，不能证明安装已无人使用。即使同级 Worktree 正在运行任务，其中过期的依赖和输出也可能被移除。有需要时在该 Worktree 重新安装依赖或构建即可。共享的 pnpm 包数据会保留。

预览不会移除文件。执行前会再次检查 Git 跟踪状态、父路径、目录身份和修改时间。符号链接目录、包父目录是符号链接的项目、嵌套仓库，以及含有受跟踪文件的目录均保留。可将只读生成目录改为可写以便移除，但绝不会对使用硬链接的包文件执行 chmod。源码、本地改动、Worktree 注册、分支和共享 pnpm 存储均保留。可在对应 Worktree 中安装依赖或重新构建来恢复生成文件。APFS 克隆和硬链接可能使目录大小远大于实际可释放的空间。

机器级缓存、Docker 镜像及卷、下载目录和模拟器数据均在仓库维护范围之外。

<a id="keeping-installs-shared"></a>

## 维持共享安装

正常的 Electron 安装会在设置原生依赖时加入共享发行包缓存，无须等到 Electron 升级。手动命令可立即迁移较早的安装。只读 Electron 包目录会保留，同时报告为跳过。缓存发布或复制失败时，也会报告跳过。

`pnpm dev` 和 `pnpm dev-stable-name` 会在开发进程启动后，于后台运行覆盖整个仓库的自动清理 Worker。它负责 Electron、Vite 缓存、旧依赖安装和生成输出，以及所属 Worktree 已移除的开发配置。只要配置对应的应用、Runtime 或终端 Daemon 仍在运行，该配置就会保留。自动清理不会提示，也不会阻塞应用启动。正在启动的 Worktree 在各项清理中均排除，历史测试缓存仍按 Worktree 闲置规则判断。现有检查会在专门清理 Electron 构建产物时保护活跃的同级构建，以及过去 15 分钟内构建或启动的产物。生成目录清理采用 30 天阈值以及文件系统和 Git 安全检查。后台扫描不会显示输出，Worker 启动或退出失败会报告但不会中断开发。设置 `ORCA_SKIP_DEV_STORAGE_RECLAIM=1` 可关闭自动清理。即使开发应用退出，Worker 也会独立完成。每项清理的时限为 10 分钟。

自动清理历史测试缓存同样采用 Worktree 闲置规则，从不传 `--tests-stopped`，因此活跃 Worktree 会保留自己的本地检出。仓库锁避免清理命令互相冲突。移除开发构建产物时会检查活跃进程和近期构建或启动的产物，并在删除前立即重新核对。进程表不可读时不会移除产物。

如果要在手动清理时保留较旧的构建产物，可用底层命令指定年龄阈值。

```sh
node config/scripts/worktree-storage/reclaim-dev-electron-bundles.mjs --min-age-days 7 --apply
```

阈值按构建目录修改时间计算。底层命令也接受 `--exclude-worktree DIRECTORY`，保护整个 Worktree。排除路径不存在时会报错。文件系统中的路径别名会解析到同一 Worktree。这两个选项都不会安排定时清理。
