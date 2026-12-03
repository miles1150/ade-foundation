# 随附的 ripgrep 许可声明

Orca 在 `Resources/ripgrep/` 和独立 Runtime 的 `ripgrep/` 目录中随附来自 `@vscode/ripgrep-universal` 的预构建 ripgrep（`rg`）二进制文件，用于本地、WSL 和 SSH 远程搜索。

- ripgrep：双许可证，可选 MIT（`LICENSE-MIT`）或 Unlicense（`UNLICENSE`）。
- PCRE2：静态链接，用于 ripgrep 的 `--pcre2` 功能，采用 BSD（`PCRE2-LICENCE.md`）。
- musl libc：静态链接到 Linux 构建中，采用 MIT（`MUSL-COPYRIGHT`）。
- jemalloc：ripgrep 的 musl 构建所用的分配器，采用 BSD-2-Clause（`JEMALLOC-COPYING`）。
- LLVM libunwind：由 Rust 的 musl 目标静态链接到 Linux 构建，采用 Apache-2.0 WITH LLVM-exception（`LLVM-LIBUNWIND-LICENSE.TXT`）。
- PCRE2 的 sljit 编译器：采用 BSD-2-Clause（`SLJIT-LICENSE`）。
- Rust 依赖：参见 `RUST-CRATE-NOTICES.txt`，资料来自 ripgrep 15.0.0 的 `Cargo.lock` 及通过校验和验证的 crate 压缩包。其中也列出了构建和测试依赖，作为涵盖六个发行目标的保守超集。可选 MIT 时均选用 MIT，`ryu` 使用 BSL-1.0。另附 WHATWG、Unicode 和 Crossbeam 的第三方声明。

sljit 声明取自经过校验和验证的 `pcre2-sys-0.2.10` 压缩包中 `sljitLir.c` 的文件头，该包未包含独立的 sljit 许可证文件。

更新 `@vscode/ripgrep-universal` 时，应查阅匹配的上游锁文件，并从相应版本的 crate 压缩包更新这些声明。仅凭二进制字符串无法可靠列出依赖。

jemalloc 和 libunwind 声明仅适用于 Linux 二进制文件。`strings` 能在 `linux-x64` 和 `linux-arm64` 中找到其符号，darwin 和 win32 构建中均没有这些符号。
