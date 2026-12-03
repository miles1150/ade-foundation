<a id="packaged-windows-pty-native-capability-smoke"></a>

# Windows 打包版 PTY 原生能力冒烟测试

此工具将打包版 `Orca.exe` 以 `ELECTRON_RUN_AS_NODE=1` 运行，再加载包内的 `node-pty`。检出目录中的 Node 进程提供目标 shell 和对照 shell 的 Fixture，因此无需把使用 GUI 子系统的 Electron 可执行文件放到 ConPTY 下运行，就能验证打包的原生扩展。一个 256 位 Fixture 令牌将目标 shell、在中间启动进程退出后仍存活的孙进程，以及无关的对照进程关联到同一条独立命名管道。测试会检查补丁提供的导出、Windows 作业中的 PID、是否按精确的作业句柄执行终止、PTY 与套接字的退出事件，以及对照进程是否仍然存活。

对解包后的 Windows 安装产物运行：

```text
pnpm run smoke:windows-pty-native-capability -- --exe=dist/win-unpacked/Orca.exe
```

官方 `v1.4.158` 包用来验证该检查确实能抓到缺陷：其中的 `node-pty` 没有 `assignCurrentProcessToJob`，运行后会立即失败。候选构建是否通过，由必跑的 Windows 打包作业验证，该作业执行此冒烟测试时不重试。原生作业的直接终止会刻意绕过 node-pty 对 ConPTY Worker 的释放流程，因此这个一次性探针会先刷新证据输出，再显式退出。若某个阶段不再推进，外层会在达到 45 秒上限时报告限长的 stdout、stderr 和原生调用阶段的诊断记录。
