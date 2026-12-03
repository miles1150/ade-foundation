<!-- host-capability: skill-publishing -->

<a id="skill-sharing-commands"></a>

# 技能分享命令

Agent 可以通过已登录的 Orca 账号，把一个或多个已安装的技能发布到同一个不公开列出的链接。用户须先在 Settings → Share Skills（设置 → 分享技能）中开启独立权限 “Allow agents and the Orca CLI to publish skill links”（允许 Agent 和 Orca CLI 发布技能链接）。此权限默认关闭，只能在设置界面开启，CLI 和 RPC 均无法授权。即使未开启，用户仍可在桌面应用里走带审核步骤的手动发布流程。

```text
ORCA skills installed --json
ORCA skills share --skill <selector> [--skill <selector> ...] --bundle-name <name> --json
```

- `skills installed` 返回可安全公开的发现 ID 和名称。CLI 输出不会暴露本地技能路径。分享时还会检查每个 `SKILL.md` 是否声明了可移植的小写名称，且只含字母、数字和连字符。
- 每个 `--skill` 都必须是精确的发现 ID，或能唯一定位的已安装技能名称。遇到重名时使用 ID。
- 传入多个 `--skill` 标志会生成一个技能包和一个链接。须逐个指定用户要求发布的技能，命令不支持 `--all` 和任意路径。
- 技能目录可能包含脚本、配置或凭证。即便权限已开启，也只发布用户明确点名的技能，不得扩大范围。
- 如果命令返回 `agent_skill_sharing_disabled`，说明用户关闭了权限，无需重试。仅当用户明确要求通过 Orca 分享技能时，才提及这个开关。
- 无头 Orca 服务器上的技能和制品分享会返回 `sharing_unavailable_on_host`。主机未登录 Orca 云账号，重试无效，用户需要从桌面应用分享。
- 每台主机同时只能暂存一个由 Agent 发布的技能包。遇到 `agent_skill_sharing_busy` 时，等正在进行的发布完成再重试。
- 再次用账号已经发布过的 `--bundle-name` 分享，会为相应包添加新版本。如果返回 `agent_skill_bundle_name_taken`，说明名称已被占用。请用户另选名称，勿原样重试。
- 在存放技能的机器上打开 Orca 终端执行命令。经 WSL、SSH 或配对 Runtime 转发的调用会在发现技能前被拦截，避免读取错误的文件系统。
- JSON 结果包含不公开列出的 URL 和公开的分享、技能包、版本 ID，不含云认证令牌。

<!-- /host-capability -->
