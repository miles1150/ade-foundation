# Linux 剪贴板发布程序

在原生 Wayland 上，Orca 使用 `orca-wayland-clipboard` 复制文本，剪贴板由该程序接管。输入事件序列号被拒绝或重复使用时，即使其他应用复制了新内容，Chromium 仍可能返回自己的缓存文本。辅助程序确认发布后，主进程会丢弃原数据源和缓存。普通界面与终端复制操作共用一个有界队列，即使验证阶段让出执行权也能维持请求顺序。

辅助程序优先尝试 `ext_data_control_v1`，其次是 `zwlr_data_control_v1`。这两种协议发布剪贴板数据时均无须输入序列号。它会动态加载主机的 `libwayland-client.so.0`。GNOME/Mutter 不提供这些协议，因此在该桌面上加载主机的 GTK 3，通过 Xwayland 的剪贴板桥发布内容。GTK 负责选区转换和大数据的增量传输。Runtime 不依赖 `wl-copy`、`xclip` 或其他剪贴板命令。

<a id="upstream-issue-and-removal"></a>

## 上游问题与移除条件

这是 [Electron #54645](https://github.com/electron/electron/issues/54645) 的临时规避措施。原版 Electron 43.7.9 和 44.7.0 仍可复现写入被拒和读到旧值。带有上游修复的 Electron 版本，须在原生 Wayland 上停用辅助程序并通过以下检查，之后才能移除发布程序。

- 在进行任何键盘或鼠标操作前，先从外部应用复制 A，再通过 Orca 文本 IPC 写入 B，最后在外部应用复制 C。写入后，系统剪贴板和 Orca 都必须读到 B。外部复制后，两者必须读到 C，原生 Ctrl+V 也必须粘贴 C。
- 用恢复的终端在收到新输入之前发出的 OSC 52 重复验证。进行原生键盘输入后，再验证重复复制和复制不同内容。分别在 Mutter、wlroots 和 KDE 上验证 Unicode、CRLF、大文本以及后续的外部复制。

通过后，恢复 `clipboard-ipc-handlers.ts` 中原先的 Electron 写入逻辑，并移除文本发布程序、可执行文件暂存、原生目录、构建脚本、打包资源和钩子。保留发送方授权与负载大小限制。验证修复时不能只看 Electron 写完再读的结果，因为受影响的 Runtime 会从缓存返回自己写入失败的文本。

两条路径均不会请求窗口焦点或显示窗口。如果数据控制协议和 Xwayland/GTK 路径都不可用，复制会直接失败，现有剪贴板不变，也不会通过 Electron 重试。X11、macOS 和 Windows 沿用现有后端，包括在 Wayland 会话中显式使用 `--ozone-platform=x11` 启动。PRIMARY 选区、图像、浏览器原生复制命令和文件复制均沿用现有路径。此辅助程序仅接收普通剪贴板的纯文本。

辅助程序从 stdin 接收最多 16 MiB 的 UTF-8 文本，发布后等待所有者启动确认，再从启动进程分离。所有者响应后续粘贴请求，被替换或断开连接时退出。数据控制传输最多允许八个读取端，无进展达两秒则过期。AppImage 启动时在安装目录外暂存内容寻址的私有可执行文件，避免 AppImage 卸载挂载或更新导致所有者的可执行文件失效。其环境也会排除 AppImage 挂载内的库路径。

<a id="building-and-testing"></a>

## 构建与测试

Linux 上运行 `pnpm run build`、`pnpm run build:native` 或打包时，如果没有经过验证的辅助程序缓存，须先运行 Docker。这样生成的构建会遵守支持的最低库版本，避免链接较新的开发主机库。在原生 Wayland 上运行 `pnpm dev` 前，先执行 `pnpm run build:native` 构建辅助程序。macOS 和 Windows 构建不会调用它。可直接指定架构：

```sh
node config/scripts/native-build/linux/build-wayland-clipboard.mjs --arch x64
node config/scripts/native-build/linux/build-wayland-clipboard.mjs --arch arm64
```

构建使用 Ubuntu 20.04，维持 glibc 2.31 的最低要求，验证 ELF 架构和库依赖，并按源码及工具链指纹缓存。Linux 打包时先构建目标架构的产物，再复制到 `resources/bin/orca-wayland-clipboard` 并验证目标文件。开发环境使用 `.build/<arch>/`。

当宿主可以运行目标架构的程序时，构建会对隔离的模拟合成器运行 `protocol_test.py`，并用独立的 Xvfb 服务器运行 `x11_test.py`。覆盖两种 data-control 协议、字节保真、不受支持的桌面、所有者取消、阻塞接收端上限、重复复制、空文本、Unicode、CRLF 和 16 MiB 增量传输。交叉构建的产物仍需在目标架构上做 Runtime 测试。构建镜像中的 X 服务器和剪贴板工具仅供测试使用。

退出码含义：64 表示参数无效，65 表示数据过大或读取输入失败，69 表示库或显示不可用，70 表示发布或协议失败，71 表示所有者启动失败，78 表示不支持该合成器。`--probe` 只检查数据控制协议支持情况，不会写入数据，也不探测 GTK 回退。

本地、Folder Workspace 或 SSH 终端发来的 OSC 52 均由**桌面客户端**上的程序发布，终端执行主机不负责发布。若 agent 选择访问服务器的虚拟显示而未发送 OSC 52，或配对连接在 OSC 52 抵达桌面之前丢失该事件，此方式无法解决。
