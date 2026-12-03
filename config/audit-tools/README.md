# 锁定版本的审计工具

React Doctor 和 Knip 放在这个独立的 pnpm 工作区中，避免应用安装和发布产物引入它们的依赖树。

使用仓库根目录已有的命令（`pnpm doctor`、`pnpm audit:react-doctor`、`pnpm audit:dead-code` 或 `pnpm check:react-doctor:changed`）。运行器先通过 `--frozen-lockfile --ignore-scripts` 安装此工作区，再从仓库根目录运行工具的本地 JavaScript 入口。每次运行都核对清单和锁文件，不会通过 `dlx` 或 `npx` 下载 CLI。

升级工具时，修改本软件包清单中的精确版本，运行 `pnpm --dir config/audit-tools install --ignore-scripts`，并审查清单和生成的锁文件。此工作区只允许安装已发布满三天的版本，并禁用安装脚本。包管理器版本须与根目录保持一致。
