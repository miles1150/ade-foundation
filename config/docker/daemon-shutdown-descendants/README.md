# Daemon 关闭时的后代进程回归验证

启动 Docker 后，在仓库根目录运行以下命令。

```sh
ORCA_BACKGROUND_LAUNCH=1 node config/scripts/run-daemon-shutdown-descendants-docker.mjs
```

运行器打包当前工作目录下的生产 `TerminalHost` 和原生 PTY 封装。默认只运行候选版本。传入 `--baseline <git-ref>` 可增加一轮红绿对照。Baseline 从该引用加载五个清理模块，无需切换检出版本。两者都在 Linux 上使用 `node-pty` 1.1.0 运行。

运行中的 PTY Shell 持有一个已调用 `setsid` 且忽略 `SIGTERM` 的子进程。Fixture 核实进程关系，调用 `host.dispose()`，然后立即退出自身进程。独立的监督进程检查子进程是否已经停止，以及无关探针是否仍在运行。Baseline 须留下子进程，候选版本须终止它。

`ORCA_DOCKER` 可覆盖 Docker 可执行文件，`ORCA_DOCKER_PLATFORM` 可覆盖 Linux 架构。测试会创建临时镜像并在结束后删除。

该验证覆盖关闭时仍隶属于存活 Shell 的后代进程。关闭前已被其他父进程接管的进程，以及 systemd-oomd 的策略决策，均不在验证范围内。
