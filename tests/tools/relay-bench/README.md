# relay-bench

测量手机通过生产 Relay 连到桌面端并达到可用状态所需的时间，无需构建移动应用或为其加入埋点。

`relay-phone-connect-bench.mjs` 重放已发布移动端的协议序列：发送 Relay 认证帧，执行与应用使用相同会话记录编码和 HKDF 密钥派生流程的 E2EE v2 握手，然后发出手机在发布 `connected` 之前调用的 RPC。测试对真实桌面端执行真实序列，因此可以将耗时定位到具体阶段。

握手逻辑在 `phone-e2ee-v2-session.mjs` 中。它将移动客户端的会话实现移植为纯 JavaScript，可在 React Native 包之外运行。

<a id="security-rules"></a>

## 安全规则

- 配对链接包含有效的邀请令牌和设备令牌，必须按凭据保管。`pair` 从标准输入或 `--pairing-url-file` 指定的文件读取链接，使其不会进入 shell 历史记录或进程参数列表。命令会拒绝将链接直接作为参数传入。
- `state.json` 保存真实配对桌面端的恢复令牌和设备令牌。切勿提交、粘贴或将其附到议题中。本目录的 `.gitignore` 会忽略 `*.json` 和 `state*`，仍须自行妥善保管。
- 测试结束后撤销测试设备，参见下文「清理」。
- 只能测试自己拥有的桌面端。

所有脚本都没有生产环境默认值。必须设置 `ORCA_RELAY_BENCH_LIVE=1`，脚本才会打开套接字。两个会连接 director 的脚本还要求通过 `--director=<origin>` 或 `ORCA_RELAY_BENCH_DIRECTOR` 提供其源地址。缺少相应设置时，脚本会打印用法并以退出码 2 结束，防止误调用或自动化调用产生真实流量。

保护措施位于 `relay-bench-invocation.mjs` 和 `relay-bench-state-file.mjs`：

| 保护措施               | 防范的问题                                                                      |
| ---------------------- | ------------------------------------------------------------------------------- |
| 仅允许 HTTPS 源        | 使用 `http:` 连接 director 或 cell 时，链路上的观察者可以读取测试凭据           |
| 检查目标是否为公共地址 | director 通过字面 IP 或域名解析，将工具指向本机回环地址、链路本地地址或私有网络 |
| 整数参数设有边界       | `--runs=Infinity` 等参数导致无限循环，持续产生 Relay 流量                       |
| 状态文件权限 `0600`    | 现有状态文件可被同组或其他用户读取，或状态文件是符号链接                        |

指定的 director 还会**提供** URL，包括区域目录中的探测源和 `/v1/resolve` 返回的 cell URL。它们和手动输入的源地址一样，必须通过公网 HTTPS 检查，以免被入侵或仿冒的 director 借助测试工具探测本地网络。区域条目的所有探测源均被拒绝时，工具会报告 `REFUSED (no allowed probe origin)`，并跳过采样。工具也会解析并检查主机名，这能缩小 DNS 重绑定的时间窗口。由于 `fetch()` 还会再解析一次，窗口仍然存在。

状态文件处理会先创建父目录、拒绝符号链接，并强制将现有文件的权限设为 `0600`。预先创建父目录尤其重要：`pair` 写入文件时，桌面端已经签发恢复凭据，写入失败会丢失该凭据。

<a id="requirements"></a>

## 运行条件

`ws` 和 `tweetnacl` 从仓库根目录的 `node_modules` 解析。实测版本为 `ws` 8.21.3 和 `tweetnacl` 1.0.3。所有命令均从仓库根目录执行。

修改后检查语法：

```bash
for f in tests/tools/relay-bench/*.mjs; do node --check "$f"; done
npx vitest run --config config/vitest.config.ts tests/tools/relay-bench
```

<a id="getting-a-pairing-link"></a>

## 获取配对链接

以隐藏方式启动启用了 Relay 的开发应用，并开启远程调试：

```bash
ORCA_BACKGROUND_LAUNCH=1 \
REMOTE_DEBUGGING_PORT=9222 \
ORCA_CLOUD_API_URL=https://login.onorca.dev \
ORCA_CLOUD_CLIENT_ID=orca-desktop \
ORCA_DEV_USER_DATA_PATH=/tmp/orca-relay-bench-profile \
ORCA_RELAY_REGION_OVERRIDE=us-central1 \
pnpm run dev
```

`ORCA_DEV_USER_DATA_PATH` 可将测试配对与实际配置档案隔离。`ORCA_RELAY_REGION_OVERRIDE` 可固定 cell 区域，适合比较单项改动时控制区域变量。两个变量均为可选。

登录后，从隐藏的渲染进程读取配对邀请：

```bash
node tests/tools/relay-bench/cdp-eval.mjs 9222 'window.api.mobile.getPairingQR({})'
```

输出中的 `orca://pair?code=...` 值即为配对链接。

<a id="commands"></a>

## 命令

```bash
export ORCA_RELAY_BENCH_LIVE=1
BENCH=tests/tools/relay-bench/relay-phone-connect-bench.mjs

# One-time: dial the invite, provision a resume credential, save the bundle. The pairing link
# comes in on stdin so it stays out of your shell history and out of `ps`.
pbpaste | node $BENCH pair /tmp/relay-bench/state.json

# Or from a file you protect yourself, which `pair` requires to be mode 0600:
umask 077 && printf '%s' '<orca://pair?code=...>' > /tmp/relay-bench/pair.txt
node $BENCH pair /tmp/relay-bench/state.json --pairing-url-file=/tmp/relay-bench/pair.txt
rm /tmp/relay-bench/pair.txt

# Steady-state foreground reconnect, 10 times, 2 s apart, re-resolving the cell each time.
node $BENCH run /tmp/relay-bench/state.json 10 --resolve --gap=2000

# Resume after background: connect, idle 45 s, then probe the retained socket.
node $BENCH foreground /tmp/relay-bench/state.json --hold=45000

# Same, but crossing the relay's ~105 s client silence watchdog.
node $BENCH foreground /tmp/relay-bench/state.json --hold=120000
```

在 Linux 或 Windows 上，用能把链接打印到标准输出的命令替换 `pbpaste`，或使用 `--pairing-url-file`。计数和时长都必须是整数：`runs` 和 `--rounds` 取值 1–1000，`--gap` 和 `--hold` 取值 0–3600000 毫秒。值不符合要求时会以退出码 2 结束，防止无界运行。

恢复连接时，测试工具从 `state.json` 读取配对邀请中提供的 director 和 cell，所以无需传入 `--director`。

`run` 每轮输出一行 JSON，最后输出一行带中位数的 `SUMMARY`。

`foreground` 只输出一行 JSON，支持以下参数：

| 参数             | 默认值  | 含义                                                  |
| ---------------- | ------- | ----------------------------------------------------- |
| `--hold=ms`      | `45000` | 进入 connected 后保持空闲的时长，期间不发送应用层流量 |
| `--force-redial` | 关闭    | 即使保留的套接字成功响应，也重新拨号                  |
| `--resolve`      | 关闭    | 每次拨号前通过 director 重新解析 cell                 |

该命令会在阶段耗时数据中增加两个字段。`retainedAnswerMs` 是保持打开的套接字响应 `status.get` 所用的时间，无法响应时为 `null`。`redialMs` 表示用同一套连接序列走完恢复拨号的实际耗时，在原套接字响应失败或启用 `--force-redial` 时测量。如果 Relay 在空闲期间关闭套接字，`closedDuringHold` 会携带关闭码。

WebSocket 库会自动回复协议层 ping，与手机套接字的行为一致。静默监测只计算应用层流量，pong 不计入。

还有两个辅助脚本：

- `relay-hop-latency.mjs --cell=<origin> --director=<origin> [--host=<relayHostId>] [--runs=N]` 使用一次性凭据测量基础设施的最低耗时，包括 director 的 `/v1/resolve` 和从打开 cell WebSocket 到收到 `relay-hello`。无需配对，因为 cell 可以响应无效凭据而不连接到任何桌面端。`--host` 默认为没有桌面端持有的 ID。套接字未打开时，`openMs` 为 `null`。director 无响应时会报告解析超时，测试循环可继续运行。
- `region-probe-replay.mjs --director=<origin> [--rounds=N]` 使用与桌面端相同的探测方式、采样数和离散程度判定规则，重放区域选择过程，并输出各区域通过或失败的原因。某区域全部探测均失败时，结果为 `UNREACHABLE`，不会误报为 `ok`。

两个脚本都从 `--director` 或 `ORCA_RELAY_BENCH_DIRECTOR` 获取 director 地址，也都要求 `ORCA_RELAY_BENCH_LIVE=1`：

```bash
ORCA_RELAY_BENCH_LIVE=1 ORCA_RELAY_BENCH_DIRECTOR=<director origin> \
  node tests/tools/relay-bench/region-probe-replay.mjs --rounds=3
```

<a id="what-each-phase-means"></a>

## 各阶段的指标含义

| 阶段                | 测量内容                                                       |
| ------------------- | -------------------------------------------------------------- |
| `wsOpen`            | 连接 cell 的 DNS、TCP 和 TLS 耗时，截止到 WebSocket 升级完成   |
| `relayHello`        | cell 侧的凭据验证和桌面侧的连接挂接，截止到 `relay-hello`      |
| `e2eeReady`         | 等待桌面端发出 `e2ee_ready`，含一次 Relay 往返和桌面端密钥生成 |
| `e2eeAuthenticated` | 桌面端验证设备令牌，完成握手                                   |
| `confirm`           | 携带恢复确认 ID 调用 `pairing.getEndpoints`，完成凭据确认      |
| `capabilities`      | 手机发布 connected 前发送的客户端能力通告                      |
| `status.get`        | UI 启用前必须等到响应的首个 RPC                                |
| `worktree.ps`       | Worktree 列表，是该序列中载荷最大的一项                        |
| `session.tabs.list` | 第一个 Worktree 的标签页列表                                   |
| `terminal.list`     | 第一个 Worktree 的终端列表                                     |

`totalToConnectedMs` 为 `e2eeAuthenticated`、`confirm` 和 `capabilities` 耗时之和。`totalToFirstTerminalListMs` 为整个序列的耗时。

<a id="reference-numbers"></a>

## 参考数据

2026-09-07 从美国东部测得。测量使用同一桌面端和完全相同的序列，仅更换为连接提供服务的 cell 区域。测量位置会影响结果，位于桌面端附近的手机所测耗时可能不同。

| cell 区域 | 到达 connected | `relayHello` | `confirm` |
| --------- | -------------- | ------------ | --------- |
| 亚洲      | 10.5 秒        | 5.8 秒       | 3.4 秒    |
| 美国      | 0.63 秒        | 0.29 秒      | 0.14 秒   |

<a id="cleaning-up"></a>

## 清理

在授予配对权限的桌面端撤销测试设备：

```bash
node tests/tools/relay-bench/cdp-eval.mjs 9222 'window.api.mobile.revokeDevice({ deviceId: "<id>" })'
```

若不知道设备 ID，先列出已配对设备：

```bash
node tests/tools/relay-bench/cdp-eval.mjs 9222 'window.api.mobile.listDevices()'
```

随后删除 `state.json`。如果使用了 `ORCA_DEV_USER_DATA_PATH`，删除该目录也会移除配对。
