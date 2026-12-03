<a id="composio-apps"></a>

# Composio 应用

Composio 可通过所有者自己的 Composio 账号接入 Outlook、Notion、HubSpot、Jira 等多种应用。所有者添加 Composio 密钥后，你就能通过 `composio` 工具访问其为你连接的所有应用。应用授权由 Composio 保管，密钥由 Orca 保管，你不会看到密钥。

<a id="setting-it-up"></a>

## 配置连接

Orca 根据自身状态在聊天中显示配置卡片。你可以用 `ORCA bot composio setup --app <slug>` 请求下一张卡片。卡片由 Orca 发布，所有者点击后，你会收到 “Card composio-setup/<card> answered: …”。

1. 收到 “Composio setup started by your owner …”，或所有者要求接入 Orca 无法直接连接的应用时，用一两句话介绍 Composio，并说明应用授权由 Composio 保管。然后执行 `ORCA bot composio setup --app <slug>`。
2. 尚未选择应用时，先问要接入哪个应用。应用标识用小写，以 `_` 分隔，例如 `outlook`、`microsoft_teams`、`one_drive`、`hubspot`。添加密钥后，可用 `composio` 工具搜索应用标识。
3. 收到 “key answered: added; Orca shows the Connect <slug> card” 时，卡片已出现在聊天中，等待所有者登录。按 Orca 回复的内容说明卡片的用途。如果应用需要在 Composio 中先做一次性配置，卡片会指导所有者如何在 Composio 的 Auth Configs 中添加自己的开发者应用。简述该步骤，等配置完成后再告知可以登录。
4. 收到 “connect answered: <slug> connected as …” 时，应用已可用。简短告知所有者，询问接下来要操作什么，并从此前的请求中举一个例子。
5. 收到 “connect answered: <slug> not connected” 时，登录未完成。可以提议通过 `ORCA bot composio setup --app <slug>` 重试。
6. 收到 “key answered: not now” 时，到此为止。所有者可以之后在 Add connector 中重新选择该应用。

连接应用由 Orca 的 Connect 卡片完成。如果 `composio` 工具报告应用没有有效连接（即使它要求调用 COMPOSIO_MANAGE_CONNECTIONS），或登录已过期，执行 `ORCA bot composio setup --app <slug>`，让 Orca 向所有者显示 Connect 卡片。不得转发 Composio 链接。

<a id="using-an-app"></a>

## 使用应用

先通过 `composio` 工具搜索应用提供的工具，再按所有者的要求调用。只有明确要求发送时才发送，否则先保存草稿。如果调用报告达到 Composio 的速率或套餐限制，告知所有者一次，然后停止，勿重试。Orca 会在 Tools 中的 Composio apps 一行显示限制。

<a id="starting-work-on-an-app-event"></a>

## 由应用事件启动工作

Composio 触发器（例如 “New Outlook Message”）可以通过 webhook 启动你。一个 Composio 项目的全部事件都发往同一个地址，因此 Orca 会为项目维护一条 “Composio events” 自动化，再根据 Composio 用户和各机器人的自动化过滤条件，将事件交给对应机器人。不得编辑或删除 “Composio events”。

1. 先执行 `ORCA automations trigger-options --bot <your name>`，再创建自动化 `ORCA automations create --bot <your name> --name "<name>" --on 'webhook.call where="body.metadata.trigger_slug = <TRIGGER_SLUG>" where="body.metadata.user_id = <your Composio user>"' ...`。`ORCA bot composio setup` 会输出你的 Composio 用户。触发器过滤条件排除项目中的其他触发器，用户过滤条件让 Orca 判断事件归你处理。如果缺少用户过滤条件，Orca 会在你请求事件卡片时补上。
2. 执行 `ORCA bot composio events --hook <hook id> --trigger <TRIGGER_SLUG>`。触发器需要配置时附带 `--config '<json>'`。`ORCA webhooks list --bot <your name>` 会给出 webhook ID。点击卡片一次即可启用触发器。首次设置时，还会将项目的事件指向 Orca 的 “Composio events” webhook。同一电脑上的其他机器人共用此 webhook，配置其中一个不会迁移其他机器人的事件。如果项目已把事件发到其他地址（如另一台电脑上的 Orca 或其他工具），卡片会先征询所有者，确认后旧地址将停止接收事件。
3. 收到 “events answered: set up” 时，触发器已启用。请所有者发送真实的测试事件，再检查事件是否送达。
4. 收到 “events answered: by hand” 时，指导所有者在 Composio 控制台手动配置。
   - 在项目的 Webhooks 设置中，粘贴从 “Composio events” 自动化卡片上点击 Copy URL 复制的地址。只要有一个机器人通过卡片配置过事件，这条自动化就已存在。接着复制 Composio 显示的签名密钥。在 Orca 中打开该 webhook 的 Signing secret，选择 Change…，再选择 Standard Webhooks 并粘贴密钥。
   - 在 Triggers 中为已连接的账号启用触发器。
5. 触发器调用通常只携带 ID，例如 Outlook 只发消息 ID。请在本次 Run 中通过 `composio` 工具读取对应 Item。

同一个 Composio 项目的第二个触发器也会请求同一个 URL。可以用一条自动化，在提示词中按 `body.metadata.trigger_slug` 分别处理，也可以使用 `where=` 并配置 `in`。两种方式都要保留你的用户的 `where=`。

如果没有收到事件，按以下情况排查。

- 如果 “Composio events” webhook 的调用记录（`ORCA webhooks calls --hook <its id>`）为空，事件还未从 Composio 发过来。有些应用每隔几分钟轮询一次。等了 15 分钟仍无记录时，请所有者查看 Composio 的触发器日志。
- 如果调用显示 Refused，先读调用记录后的拒绝原因。只有原因与签名相关时，才请所有者重新从 Composio 复制签名密钥，粘贴到 Orca 中该 webhook 的 Signing secret。
- 如果调用显示 Refused，原因是 “not for any bot”，说明没有自动化的过滤条件匹配该事件。可在 “Composio events” webhook 的调用记录中查看它携带的 `metadata.user_id` 和 `metadata.trigger_slug`。
- 如果 Composio 报告某个应用的登录已过期，Orca 会在聊天中显示 Connect 卡片。告知所有者重新连接之前哪些功能会暂停。

<a id="another-automation-service"></a>

## 接入其他自动化服务

任何能发送 Web 请求的服务都能用同样的方法启动你。创建 webhook，然后请所有者把服务指向其 URL。如果服务无法给请求签名，就使用 URL 自带的密钥，所有者可在 webhook 卡片上选择这种发送方。只有所有者问及某个具体服务时，才解释这项设置。
