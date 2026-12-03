# Bot 应用检查

`src/shared/bots/bot-mcp-apps.ts` 中的 `BOT_MCP_APPS` 列出了 Bot 的 **Add to** 菜单提供的供应商 MCP 服务端。每周运行的 `Bot App Check` 工作流逐个向线上服务发出探测。如果某应用的 URL 有 `variable`，则分别探测 `choices` 中的每个选项，否则探测默认主机。这样可在用户遇到问题之前发现服务端已不再支持目录中的接入方式。

```sh
node config/scripts/bot-apps/bot-app-catalog-smoke.mjs [report.json]
```

命令为每个应用打印一行 PASS/FAIL。在指定路径时写入 JSON 报告。只要有任一应用失败，退出码就是 1。

<a id="what-each-kind-must-do"></a>

## 各类型的检查要求

- `signIn: 'none'`：未经身份验证的 MCP `initialize` 和随后执行的 `tools/list` 都须成功。
- `signIn: 'browser'`：Bot 的 CLI 将通过 OAuth 登录，服务端须保证我方无需任何预先配置即可完成此流程。
  - 未认证的 `initialize` 返回 `401`，且 `WWW-Authenticate` 响应头提供 `Bearer` 质询。
  - 受保护资源元数据（RFC 9728）可从质询的 `resource_metadata` URL 获取，若未给出 URL，则使用 well-known 路径。元数据中的 `resource` 须涵盖该应用的 URL。
  - 至少一台授权服务器发布元数据（RFC 8414，或回退到 OpenID Discovery），其中包含 `registration_endpoint`、响应类型 `code` 和 PKCE 方法 `S256`。

文档按 MCP SDK 自带的 Schema 验证。

<a id="safety"></a>

## 安全约束

探测会访问第三方服务，因此仅执行范围有限的只读请求。只用 HTTPS，所有主机须解析为公网地址，且连接锁定到已核验的地址。正文上限为 1 MB，每次请求均设有截止时间。GET 重定向由脚本显式跟随并遵守相同规则，唯一允许的 POST 目标是应用自己的 MCP URL。探测不会注册客户端，也不会发送凭据。

<a id="adding-an-app"></a>

## 添加应用

在 `BOT_MCP_APPS` 中添加条目，运行前述命令，并在 PR 中附上通过检查的输出。

先在供应商文档中查找获准的 MCP 客户端清单。若应用仅允许特定客户端，应跳过，因为其服务端虽能通过本检查，却会拒绝 Orca 登录。

<a id="files"></a>

## 文件

- `bot-app-catalog-smoke.mjs` 是工作流执行的入口。
- `app-kind-check.mjs` 定义各类型的规则。
- `guarded-request.mjs`、`public-address.mjs` 实现带限制的 HTTPS 客户端。
