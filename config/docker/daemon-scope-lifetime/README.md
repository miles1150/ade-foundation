# Daemon scope 生命周期回归验证

启动 Docker 后，在仓库根目录运行以下命令。

```sh
ORCA_BACKGROUND_LAUNCH=1 node config/scripts/run-daemon-scope-lifetime-docker.mjs --baseline <git-ref>
```

脚本在临时 Linux 容器中启动真实的 systemd 和用户管理器。Docker 须支持特权容器及可写的 cgroup v2 挂载。Docker Desktop 会使用其 Linux 虚拟机。运行器结束后会移除容器和镜像。

Baseline 使用指定 Git 版本中的生产 scope 启动器。候选版本使用当前工作目录的生产 scope 启动器和生命周期清理逻辑。短时运行的 Runtime 启动各个 Daemon 后退出。每个 Daemon 经由中间父进程启动一个 Worker，中间父进程在 Daemon 关闭前退出，使 Worker 已经由 PID 1 接管。Worker 持有 24 MiB 内存、忽略 SIGTERM，并留在 Daemon 的 cgroup 内。

四轮分别覆盖 SIGTERM 正常关闭、SIGKILL、普通退出，以及对 Daemon 整个进程组发送 SIGKILL。Baseline 每轮都应多遗留一个 Worker。候选版本每轮结束后都须将 Worker 清零，并移除旧 cgroup。报告包括残留 Worker 的 RSS 及 cgroup 内存。仅 Runtime 退出时，两版都须保留 Daemon 和 Worker，以及单独 scope 下的无关探针。候选版本还须保留 Daemon 无独占所有权的 scope，并在生命周期管道提前关闭时允许尚在运行的工作继续。

每个 Daemon 也会通过生产环境的终端 scope 封装启动终端，覆盖 Ubuntu 22.04（systemd 249，拒绝在 scope 上设置 `OOMPolicy`）、Debian 12（252）和 Debian 13（257）。Baseline 报告当前共用 scope 内一次内核 OOM 杀进程对 Daemon 及其他终端的影响。候选版本须把每个终端放进各自的 scope，统一置于与 Daemon scope 并列的 slice 内。终端 2 被 OOM 杀掉时，Daemon 及终端 1 和 3 须继续运行。若接受了 `OOMPolicy=continue`，还须保留终端 2 的 Shell。每个终端都要执行 `ORCA_TERMINAL_PROCESS_CEILING` 上限。Daemon scope 停止或 Daemon 被 SIGKILL 后，须清理 slice、一个忽略 SIGTERM 的作业及所有终端。`ORCA_DAEMON_SCOPE_BASE_IMAGES` 可覆盖逗号分隔的镜像列表。

这项验证使用真实 Linux 进程和 systemd 行为验证生命周期清理机制。验证范围限于该机制，未复现用户的完整负载，也无法据此归因所有已报告的 OOM。

`ORCA_DOCKER` 可覆盖 Docker 可执行文件，`ORCA_DOCKER_PLATFORM` 可覆盖 Linux 架构。
