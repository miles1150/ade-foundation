# macOS 菜单的死键事件路由

在 macOS 27 上，`-[NSMenu performKeyEquivalent:]` 遇到带 `NSEventModifierFlagNumericPad` 的按键按下事件时，会访问 `charactersIgnoringModifiers` 的第一个字符。死键字符串为空时，Electron 或渲染进程还来不及处理，就会抛出 `NSInvalidArgumentException`（#43213）。

N-API 扩展对这种事件返回 `NO`，交由正常的文本输入响应者处理。其他事件继续使用原来的 AppKit 方法。该扩展仅在 macOS 27 及以后安装，在创建窗口之前于主线程运行，菜单重建后仍然有效。它不会捕获原生异常或更改信号处理器。待受支持的 macOS 版本都包含上游 AppKit 修复后，移除此规避措施。

可通过以下命令复现原生故障，期间不会显示窗口或使窗口获得焦点。

```sh
clang -fobjc-arc -framework AppKit native/macos-menu-dead-key/probe-menu-dead-key.m -o /tmp/orca-dead-key-probe
ORCA_BACKGROUND_LAUNCH=1 /tmp/orca-dead-key-probe
```

未加防护的探针因 `characterAtIndex:` 越界而以状态码 42 退出。原有自动化回归测试会为两种 Mac 架构构建此探针并载入防护逻辑，但已在精简测试套件时移除。目前可用上述探针手动验证。

2026-11-16，通过 `orca --environment m4air` 访问 m4air（macOS 27.2、26B123、arm64）。修复前复现了报告中的 `NSMenu performKeyEquivalent: + 80` 异常。加防护的探针通过了验证，包括 Command+C 和一个数字小键盘快捷键。隐藏运行的 Orca Electron 43.8.7 开发实例也通过了原生菜单事件验证，其搜索框随后收到了原生文本输入。未复现实体 ABNT2 键盘上的组合输入，也未复现报告中的信号处理器空转。独立的 Electron 异常探针会退出。
