# 安全政策

<a id="reporting-a-vulnerability"></a>

## 报告漏洞

**请勿通过公开的 GitHub Issue、Pull Request 或 Discussion 报告安全漏洞。**

请通过 GitHub 的 [**Security → Report a vulnerability**](https://github.com/stablyai/orca/security/advisories/new) 私下报告。只有你和维护者能看到报告。维护者可能邀请你在临时的私有 Fork 中共同修复。

请提供以下信息。

- 受影响的组件，例如桌面应用、CLI、`orca serve`、SSH Relay、移动端应用或配对功能、Runtime RPC、浏览器面板、Agent 钩子或 Orca Cloud Relay。
- Orca 版本或提交，以及操作系统。
- 复现步骤或概念验证。
- 影响范围，包括攻击者能做什么，以及所需的前置访问条件，例如本地用户、同一网络、恶意仓库、恶意网页或已失陷的 SSH 主机。

<a id="scope"></a>

## 受理范围

Orca 可在本地仓库、远程 SSH 主机和配对设备上运行 Agent、终端和 Git。以下是受理范围内的问题示例。

- 机密信息或凭据（Agent 钩子令牌、配对密钥、Git 或服务商凭据）进入无权接收这些信息的进程、主机或网页。
- 渲染进程、网页、深度链接或远程主机可越过 IPC 或 RPC 的信任边界。
- 通过仓库内容、分支名、文件名或深度链接注入命令或路径。
- 无需认证即可访问本地或网络可达的 Orca 服务。

第三方 Agent CLI、用户自行安装的 Git 或 SSH 二进制文件及上游依赖中的漏洞，请向对应维护者报告。如果 Orca 的使用方式加重了问题，也属于 Orca 的受理范围。

<a id="supported-versions"></a>

## 支持的版本

修复会合入 `main` 并随下一版本发布。报告前请确认问题可在最新发布版或 `main` 上复现。

<a id="disclosure"></a>

## 披露

在公开细节前，请给维护者留出合理的修复和发布时间。修复发布后可公开安全公告，并按报告者的意愿署名。
