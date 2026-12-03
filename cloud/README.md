# ADE Cloud

`cloud/` 是仓库内独立的 pnpm workspace，提供桌面与移动端之间的 Relay，以及移动端的 Push Gateway。

- **Relay**（`apps/relay`）负责为主机分配 cell，通过出站 WebSocket 配对桌面和移动会话并转发帧。RPC 负载由端点使用 E2EE 保护。本地默认使用 `combined` 模式，同一进程同时承担 director 和 cell 职责。
- **Push Gateway**（`apps/push`）使用基于桌面 X25519 密钥的加密挑战认证主机，然后受理已配对设备的推送注册和投递请求。系统通知通过 APNs 或 FCM 送达。
- **Relay Ingress**（`apps/relay-ingress`）是可选的 TLS 入口，将请求转发到兼容其入口协议的 HTTPS 上游。本地 `combined` 模式可直接连接 Relay。
- **共享包**提供 Relay、Push 和外部 Connector 的协议契约，以及 SQLite / PostgreSQL 的数据库支持和 PostgreSQL schema。

## 本地启动

使用 Node.js 24 和 pnpm 12，从 `cloud/` 安装依赖并构建：

```sh
cd cloud
pnpm install --frozen-lockfile
pnpm build
```

在第一个终端启动 Relay。将签发方和 JWKS 地址替换为本地测试身份服务的地址后，即可测试需要认证的会话。以下示例可直接用于检查 `/health`：

```sh
PORT=8080 \
ORCA_RELAY_PUBLIC_URL=http://127.0.0.1:8080 \
ORCA_RELAY_CELL_URL=http://127.0.0.1:8080 \
ORCA_RELAY_AUTH_ISSUER=http://127.0.0.1:8082 \
ORCA_RELAY_JWKS_URL=http://127.0.0.1:8082/.well-known/jwks.json \
ORCA_RELAY_ADMIN_AUDIENCE=http://127.0.0.1:8080 \
ORCA_RELAY_DEPLOY_SERVICE_ACCOUNT=local-admin@example.test \
ORCA_RELAY_ASSIGNMENT_SIGNING_KEY="$(openssl rand -hex 32)" \
pnpm --filter @orca-cloud/relay start
```

在第二个终端的 `cloud/` 中启动 Push Gateway：

```sh
PORT=8081 \
ORCA_PUSH_PUBLIC_URL=http://127.0.0.1:8081 \
ORCA_PUSH_FCM_PROJECT_ID=ade-local \
pnpm --filter @orca-cloud/push start
```

用 `curl -fsS http://127.0.0.1:8080/health` 和 `curl -fsS http://127.0.0.1:8081/health` 检查进程是否正常响应。向真实设备投递需要配置 FCM 应用默认凭证或 APNs 的 `ORCA_PUSH_APNS_KEY`、`ORCA_PUSH_APNS_KEY_ID` 和 `ORCA_PUSH_APPLE_TEAM_ID`。

本地默认使用 SQLite。使用 PostgreSQL 时，分别为 Relay 设置 `DATABASE_URL`，为 Push Gateway 设置 `ORCA_PUSH_DATABASE_URL`。运行 `pnpm test` 可验证本地闭环，PostgreSQL 专用用例需要为对应套件配置独立的测试数据库。入口代理的环境变量见 [启动入口](apps/relay-ingress/src/index.ts)。
