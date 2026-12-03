# Git 与评审工作流

<a id="git-binary-compatibility"></a>

## Git 二进制兼容性

Orca 会在原生环境、WSL 和 SSH 主机上调用用户的 Git 二进制文件，这些环境中的版本可能各不相同。核心工作流以 Git 2.25 为 Baseline。

<a id="git-scan-safety"></a>

## Git 扫描安全

- 禁止先枚举所有引用，再逐条运行 `git ls-tree -r` 或 `git show`。引用与目录树的乘积会膨胀到数 GB，后续的 `sort -u` 或搜索可能迟迟无法推进。
- 搜索源码时，优先用 `rg` 搜索检出的文件。查历史或引用时，指定具名引用、明确的命名空间或路径，并用 `--max-count` 等手段限制输出。首次诊断不得直接使用未限定范围的 `--all` 扫描。
- 全仓命令须限定在当前仓库及 Worktree。确实需要无界扫描时，先统计引用数、说明成本并获得确认，再执行。

<a id="git-provider-compatibility"></a>

## Git 服务兼容性

源代码管理及评审改动也须考虑 GitLab 等受支持的 Git 服务。通过显式判断启用服务专属行为，通用评审概念应采用与 GitHub 无关的名称。

<a id="github-cli-usage"></a>

## 使用 GitHub CLI

注意用户的 `gh` CLI API 额度，能批量处理的请求尽量合并，避免多余调用。代码、命令和脚本都须兼容 macOS、Linux 和 Windows。

<a id="merging-pull-requests"></a>

## 合并 PR

合并前确认完整 PR 工作流的必需检查和汇总关卡均已通过。

<a id="retrying-github-actions"></a>

## 重试 GitHub Actions

用 `gh run view <run-id> --log-failed --repo stablyai/orca` 查看失败详情，再用 `gh run rerun <run-id> --failed --repo stablyai/orca` 重跑失败作业。GitHub 也会重跑依赖失败作业的作业。在 GitHub 界面里选择 **Re-run failed jobs**，Orca 对应选项为 **Rerun failed checks**。

除非有具体理由重新验证（例如排查与 Runner 有关的 Flaky 问题），否则保留已成功的作业。全量重跑也会重新启动已经通过的单元测试分片、打包任务和平台检查。修复失败如果涉及代码改动，推送修复后验证新提交。重跑旧工作流仍会测试原提交。

部分重试可能缺少本次运行对应的单元测试选取计划或完整分片产物。此时会回退到运行全部单元测试。残缺的选择依据仅供参考，不能据此启用按需选择。重试版本发布或产物发布作业前，先检查所需产物。
