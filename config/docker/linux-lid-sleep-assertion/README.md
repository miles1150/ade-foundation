# Linux 睡眠抑制锁生命周期回归验证

```sh
ORCA_BACKGROUND_LAUNCH=1 node config/scripts/run-linux-lid-sleep-assertion-docker.mjs --baseline <git-ref>
```

运行器构建指定的 Baseline 和当前生产版本的 `LinuxLidSleepAssertion`，再于使用真实 systemd 和 logind 的临时 Linux 容器内运行两者。检查涉及实际的睡眠与合盖事件抑制锁、两个辅助进程、应用的 scope，以及无关探针。Baseline 在 SIGKILL 后须复现泄漏。候选版本在 SIGKILL 和显式停止后都须释放锁、清理辅助进程。停止锁时须保留应用本身。

Docker 须支持特权容器和可写的 cgroup。Docker Desktop 在其 Linux 虚拟机内运行测试。运行器结束后会移除容器和镜像。`--container <name>` 可复用现有 systemd 容器，并在结束后保留该容器。`ORCA_DOCKER` 和 `ORCA_DOCKER_PLATFORM` 可分别覆盖可执行文件和架构。

这会复现 Issue #19831 进程清单中孤立的 `systemd-inhibit`/`sleep` 进程对。它们让原本为空的 scope 和睡眠抑制锁继续存活。数 GB 的负载峰值属于另一个问题。
