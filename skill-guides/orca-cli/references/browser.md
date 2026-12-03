<a id="built-in-browser-commands"></a>

# 内置浏览器命令

先固定要操作的页面，做一次快照，再执行操作。每次操作都会报告变更，通常无需重新做快照。

```text
ORCA tab current --json
ORCA goto --page <browserPageId> --url https://example.com --json
ORCA snapshot --page <browserPageId> --interactive
ORCA click --page <browserPageId> --element @e3 --json
```

按开销从低到高选择查看方式。

- `snapshot --interactive` 仅列出控件、链接及其引用，体积往往不到完整树的一半。页面正文、错误信息和状态信息均会省略。
- `--delta` 适合低成本复查，例如刚执行过 `wait` 且中间没有操作。它只返回该页面自上次 `--delta` 快照以来的变更，结果可能是 “no change”，也可能给出树中要替换的行和新内容。每个页面保留一个 Baseline。发生导航、较大变更，或以不同标志调用 `--delta` 时，会再次返回完整树并替换 Baseline。`--full` 可主动取得完整树并重置 Baseline。
- `--selector <css>` 将树限定为页面的一个区域，`--depth <n>` 限制嵌套深度，`--compact` 去掉空结构，`--urls` 补充链接目标。
- 要读页面文本，执行 `exec --command "read"`（以 Markdown 输出页面）或直接运行 `snapshot`（获取包含文本的整棵树）。
- `screenshot` 将可见页面保存成 PNG 并打印文件路径，打开文件即可查看。在 Orca 桌面浏览器中，图像像素就是 CSS 像素，图中读出的 x/y 坐标可用于 `ORCA mouse`。`full-screenshot` 以相同方式保存整页，`--annotate` 为各控件加上引用标签，`--if-changed` 在页面与上次相同时不保存。

常用命令如下。

```text
ORCA goto --page <browserPageId> --url <url> --json
ORCA back --page <browserPageId> --json
ORCA reload --page <browserPageId> --json
ORCA snapshot --page <browserPageId> --interactive
ORCA snapshot --page <browserPageId> --interactive --delta
ORCA snapshot --page <browserPageId> --selector main --depth 4
ORCA screenshot --page <browserPageId>
ORCA screenshot --page <browserPageId> --annotate
ORCA full-screenshot --page <browserPageId>
ORCA pdf --page <browserPageId> --json
ORCA click --page <browserPageId> --element <ref> --json
ORCA fill --page <browserPageId> --element <ref> --value <text> --json
<secret reader> | ORCA fill --page <browserPageId> --element <ref> --value-stdin --json
ORCA type --page <browserPageId> --input <text> --json
ORCA select --page <browserPageId> --element <ref> --value <value> --json
ORCA check --page <browserPageId> --element <ref> --json
ORCA scroll --page <browserPageId> --direction down --amount 1000 --json
ORCA hover --page <browserPageId> --element <ref> --json
ORCA focus --page <browserPageId> --element <ref> --json
ORCA keypress --page <browserPageId> --key Enter --json
ORCA upload --page <browserPageId> --element <ref> --files <paths> --json
ORCA wait --page <browserPageId> --text <text> --json
ORCA wait --page <browserPageId> --url <substring> --json
ORCA wait --page <browserPageId> --selector <css> --json
ORCA wait --page <browserPageId> --load load --json
ORCA eval --page <browserPageId> --expression <js> --json
ORCA dialog accept --page <browserPageId> [--text <answer>] --json
ORCA dialog dismiss --page <browserPageId> --json
ORCA set device --page <browserPageId> --name "iPhone 15" --json
ORCA viewport --page <browserPageId> --width 390 --height 844 --scale 3 --mobile --json
ORCA tab list --json
ORCA tab create --url <url> --json
ORCA tab create --url <url> --split right --json
ORCA tab switch --index <n> --json
ORCA tab close --index <n> --json
ORCA cookie get --page <browserPageId> --json
ORCA capture start --page <browserPageId> --json
ORCA console --page <browserPageId> --limit 50 --json
ORCA network --page <browserPageId> --limit 50 --json
ORCA exec --page <browserPageId> --command "read" --json
ORCA exec --page <browserPageId> --command "get text @e3" --json
```

浏览器操作规则如下。

- `click`、`fill`、`type`、`keypress`、`select`、`check`、`hover`、`scroll`、`goto`、`back`、`reload`、`mouse` 等操作会短暂等待页面稳定，再将操作影响报告在 `result.effects` 中，文本模式下则打印在操作下方。报告包括变化后的 `url` 或 `title`、`newTabs` 及其 `browserPageId`、被拦截或打开的 `popups`、开始的 `downloads`、`consoleErrors`、仍在等待的 `passkeyRequest`、Orca 拒绝页面的系统打印对话框时的 `blockedPrint`（如需保存页面，执行 `ORCA pdf`），以及 `page`。后者显示 `"unchanged"`，或操作新增或替换的快照行及其引用（`full: true` 代表新页面的完整快照）。`loading: true` 表示导航尚未完成，先执行 `wait --load load`，再执行 `snapshot`。缺少 `page` 表示无法读取页面，请运行 `snapshot`。`settled: false` 表示读取时页面还在变动。操作如打开 JavaScript 对话框，会以 `browser_dialog_opened` 失败；如打开文件选择器，会以 `browser_file_chooser_opened` 失败。Orca 会关闭文件选择器，避免系统对话框遮挡用户屏幕；应对文件输入框或其按钮使用 `ORCA upload`。
- 仅在以下情况重新做快照。`page.truncated` 为真；执行过 `wait`；切换标签页后；遇到 `browser_stale_ref`；或者结果没有 `effects`（旧版 Orca 或服务器托管的页面）。
- 操作错资源会产生实际影响时，例如往聊天应用的某一会话写入或发送消息，同时传入 `--expect-url <url>` 和 `--page`。使用 `ORCA tab current --json` 中的 `result.tab.url` 所给出的确切绝对 URL，或用 `snapshot --json` 或 `goto` 中的 `url`。路径、查询参数和片段必须全部匹配。如果操作期间页面重写了 URL，须重新读取地址，否则命令会被拒绝。页面 URL 不符或正导航到其他 URL 时，命令以 `browser_expected_url_mismatch` 失败，`error.data` 包含 `expectedUrl`、`actualUrl`、`browserPageId` 和 `mayHaveStarted`。`mayHaveStarted: false` 表示尚未执行任何步骤；`true` 表示多步骤命令（如连续键入或 `select-all`）可能已执行了一部分，重试前先查看页面。成功时附带 `browserPageId` 和 `checkedUrl`，即最近一次核查的 URL。操作本身可能已导航，`effects.url` 会报告目标。URL 在动手前及后续各步骤执行前即时核查，但无法锁住路由。如果路由恰在核查后变化，新路由仍可能收到操作。核查仅针对顶层页面，iframe 或同一 URL 下显示不同内容的应用都要读页面来确认。`exec` 不接受此标志，因为一批原生命令可以导航并重新定位目标。无法执行 URL 核查的 Runtime、客户端或桌面端会返回 `incompatible_runtime` 或 `browser_expect_url_unsupported` 并拒绝执行。
- `@e1` 这类引用由 `snapshot` 分配，只在当前标签页中有效，导航或切换标签页后失效。
- 每条面向单个页面的操作都要传 `--page <browserPageId>`。支持该参数的命令会在 `ORCA <command> --help` 里列出 `--page`。`tab list`、`tab current`、`tab create` 和 `open-url` 不接受 `--page`。`tab switch` 和 `tab close` 用 `--index` 或 `--page` 选标签页，两者只传一个，因为 `--page` 优先。从 `ORCA tab current --json` 的 `result.tab.browserPageId` 或 `ORCA tab create --json` 的 `result.browserPageId` 获取 ID，并在当前 Task 中持续使用。`tab current` 显示的是路由当前指向的标签页。用户指的是特定标签页时，按 URL 或标题在 `ORCA tab list --json` 里找到它。
- 不传 `--page` 时，命令会发往 Worktree 的当前标签页。如果 Agent 大约在过去 20 秒内对自身标签页执行过命令，即使用户已点选另一个标签页，路由仍保留在 Agent 的标签页上（`tab current` 也会这样报告），随后才切到用户所选的标签页。
- 执行 `ORCA tab switch` 后，传新页面的 `browserPageId`。
- 用户说在页面上留了笔记或评论时，用 `ORCA tab annotations --page <browserPageId>` 读取。不传 `--page` 则读当前标签页。它打印用户尚未发送的笔记，与标签页上 Copy 按钮复制的文字相同。`--json` 会在 `result.annotations` 中返回这些内容。已经发出的笔记会直接到达聊天。
- 通行密钥、指纹、Face ID、Windows Hello 和安全密钥提示都须由用户完成。当 `snapshot` 或操作的 `effects` 含 `passkeyRequest` 时，表示来自该来源的页面正在等待此类认证，可能持续数分钟。请用户完成登录；也可以执行 `ORCA dialog dismiss --page <browserPageId>` 取消，让页面提供另一种登录方式。
- 页面为登录、付款等打开的弹出窗口会在 `ORCA tab list --json` 中列为 `popup-<n>` 页面，并带 `openerBrowserPageId`。如果点击后看似无反应，先查 `tab list`，再通过 `--page popup-<n>` 操作弹窗。弹窗关闭后在原页面继续。
- 浏览器命令默认使用当前 Worktree。优先取 cwd 所属的 Worktree，其次取 Orca 终端所属的 Worktree。两者都没有时（例如 Orca 没有启动该 shell 或 IDE，且 cwd 不在任何 Worktree 内），以及执行所有 `--environment` 命令时，务必传 `--page <browserPageId>` 或 `--worktree <selector>`，不要用 `all`。用 `ORCA tab list --json` 查找页面。两者都不传时，本地命令会操作用户正在看的标签页，而 `--environment` 命令会被拒绝。`--page` 可访问任意 Worktree 中的页面，除非还传入 `--worktree <selector>` 限定范围。只在明确需要时使用 `--worktree all`。
- `tab list` 列出标签栏中的所有标签页。重启后，用户尚未打开的标签页会报告 `loaded: false`。用 `tab switch` 或任意 `--page` 命令可在后台加载该页，不改变用户当前看到的标签页。
- `tab create` 和 `tab switch` 保持用户可见标签页。仅在用户要求看页面时加 `--focus`，让页面成为所属 Worktree 的可见标签页。SSH 主机上也可这样做，且不会切换用户的 Worktree。
- `tab create --split <right|left|down|up>` 在调用方终端旁的新窗格中打开页面，焦点仍在终端。如果终端旁已有浏览器窗格，页面会成为该窗格的可见标签页，无需再开窗格。服务器等没有 Orca 窗口的主机则会打开普通标签页。
- 用显式的标签页命令（`ORCA tab list/create/close/switch`）操作标签页，避免用 `ORCA exec --command "tab ..."`，让 Orca 的界面状态保持同步。
- 使用 `ORCA set device` 或 `ORCA viewport --mobile`，不要用 `ORCA exec --command "set device ..."`，以便页面同时收到触控输入和 `pointer: coarse`。重新加载、`goto` 或点击链接等每次页面加载都会重置设置，导航后要重新应用。
- 异步页面变更后优先用 `wait --text`、`--url`、`--selector` 或 `--load`，避免固定超时。只有确定页面最终会安静下来时才用 `--load networkidle`，轮询、WebSocket 和流式传输可能让等待始终无法结束。
- 以上未列出的操作通过 `ORCA exec --page <browserPageId> --command "<agent-browser command>"` 执行，使用 agent-browser 自己的命令语法，例如 `"get text @e3"` 或 `"is visible @e3"`，并输出 JSON。它没有 `help` 命令。
- `upload` 接受文件输入元素，或用于打开文件选择器的按钮。支持任意 frame，包括跨源 iframe。Orca 会截获文件选择器并将文件设置到相应输入元素中。用 `ORCA upload`，不要用 `ORCA exec --command "upload ..."`。服务器托管的页面须传文件输入元素的引用。
- `fill` 一次设置字段的整个值，不受长度限制。`type` 会向获得焦点的元素发出真实按键，因此 `minlength`、`maxlength`、键盘处理程序、Enter 和 Tab 都会像真人操作时那样生效。先用 `ORCA focus` 选中元素。页面会对按键作出响应时，使用 `type`。
- 密码等机密通过 `--value-stdin` 填入，避免 `--value`，因为命令行参数可被 `ps` 和 shell 历史看到。末尾如有一个换行则会去掉。
- 在服务器托管的页面中，`fill` 和 `type` 仍按浏览器引擎自身的方式插入文本。如果某种方式在自定义输入控件上无效，先用 `ORCA focus --page <browserPageId> --element @e1 --json`，再用 `ORCA inserttext --page <browserPageId> --text "text" --json`。
- 客户端托管页面在配对的桌面浏览器引擎中渲染，任何针对该页面的命令都要求桌面端在线。应用关闭、休眠或断连时返回 `browser_host_unavailable`。服务器托管页面无需桌面端连接，适合长期运行或无人值守的自动化。在 Linux 服务器、WSL 或 SSH 主机上，如果没有 Orca 桌面能显示该标签页，`tab create` 会失败；`ORCA tab create --headless` 会在主机自己的无头浏览器中打开，无人可见。

常见错误的恢复方式如下。

- `browser_no_tab`。用 `ORCA tab create --url <url> --json` 打开标签页。
- `browser_stale_ref`。执行 `ORCA snapshot --page <browserPageId> --json`，在同一页面用新引用重试。
- `browser_element_not_interactable`。元素不支持该命令，消息会说明具体原因，例如元素不是文本字段、已禁用、只读、不属于 `<select>` 或未打开任何文件选择器。重新做快照并选正确的引用。自定义下拉框需先点击下拉框，再点击选项。
- `browser_tab_not_found`。切换或关闭前先执行 `ORCA tab list --json`。
- `browser_dialog_open` 或 `browser_dialog_opened`。页面上打开了 JavaScript alert、confirm 或 prompt，错误会引用其中的文字。执行其他页面命令之前，用 `ORCA dialog accept` 应答（prompt 可用 `--text` 指定输入，否则采用默认值），或用 `ORCA dialog dismiss` 取消。打开对话框的命令可能已生效，重做前先确认。
- `browser_focus_guard_unavailable` 或 `browser_user_composing`（消息以 “Orca could not protect the user's keyboard focus” 或 “The user is typing with an input method” 开头）。被拒绝的步骤没有发送。`click`、`fill`、`clear`、`focus` 和 `select-all` 可直接重试。对 `type`、`keypress` 等包含多次按键的输入，要先读字段的当前内容，因为被拒绝的按键之前可能已有内容写入。焦点错误提到 `missing_page` 或 `missing_renderer` 时，说明没有 Orca 窗口显示页面，应运行 `ORCA tab list --json`。
- `browser_host_unavailable`。托管页面的桌面端离线。恢复桌面端，或者在工作需要跨越桌面会话持续运行时改用服务器托管重新创建页面。
