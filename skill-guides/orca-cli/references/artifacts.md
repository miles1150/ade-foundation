<!-- host-capability: artifact-publishing -->

# 制品命令

发布门控、明确意图规则和拒绝后的恢复流程见指南正文。

```text
ORCA artifacts share <file> --json
ORCA artifacts update <file> --json
ORCA artifacts unshare <file> --json
ORCA artifacts list [--cursor <cursor>] --json
ORCA artifacts delete <id> --json
```

- `share`、`update` 和 `unshare` 接受 `.html`、`.htm`、`.md` 和 `.markdown` 文件。
- `share` 将返回的编辑令牌保存在当前 Orca 配置中，CLI 输出绝不包含令牌。`update` 和 `unshare` 根据解析后的本地文件路径查找记录，因此应使用最初共享该文件时的路径和 Orca 配置。
- `list` 分页返回已登录账号拥有的制品。JSON 输出带有 `nextCursor` 时，用 `--cursor <cursor>` 请求下一页。`delete <id>` 按 `list` 返回的 ID 删除该账号拥有的制品，无需原本的本地文件或编辑令牌记录。
- 不会上传通过相对路径引用的 HTML 资源。共享时请选择自包含 HTML 文件，或使用绝对资源 URL。
- 上传超过 CLI 传输上限时，按报错提示使用浏览器上传页面。
- 本地开发或预发布环境可用 `--api-url <url>` 覆盖制品服务地址。`ORCA_ARTIFACTS_API_URL` 可为当前会话设置相同的覆盖项。
- `ORCA_CLOUD_AUTH_TOKEN` 仅供开发环境覆盖认证。优先使用当前 Orca 配置的常规 PropelAuth 会话，绝不在日志或 agent 输出中暴露令牌。

<!-- /host-capability -->
