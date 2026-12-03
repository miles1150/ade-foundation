<a id="failure-modes"></a>

# 常见故障

doctor 检查、置备、克隆、登录或快照步骤失败时，加载此参考。每条说明都给出故障现象和原因，对应步骤旁的指南提供预防方法。

<a id="reading-a-failed---provision-result"></a>

## 解读失败的 `--provision` 结果

JSON 结果中的 `provisionTranscript` 包含各阶段捕获的输出，可直接据此排查，无需请用户提供日志。

```json
{
  "ok": false,
  "checks": [{ "id": "recipe.provision", "status": "fail", "message": "…" }],
  "provisionTranscript": {
    "provision": { "exitCode": 0, "signal": null, "stdout": "…", "stderr": "…", "parseError": "…" },
    "destroy": { "exitCode": 0, "signal": null, "stdout": "…", "stderr": "…" }
  }
}
```

各输出流先做脱敏，再按长度截取，保留开头和出错的部分。以下是两种常见情况。

- `stderr` 非空，同时出现 `exitCode 0` 和 `parseError`，说明 `create` 已经运行，但向 stdout 打印了单个置备结果 JSON 对象以外的内容。可在记录中找到出问题的 stdout，通常是多余的 `echo` 所致。
- `exitCode` 非零说明服务商或脚本出错，详见 `stderr`。

<a id="build-and-clone"></a>

## 构建与克隆

- **构建耗时超过套餐上限。** 例如，Vercel Hobby 的上限是 45 分钟。分配足够的 vCPU 和能覆盖构建的超时，或拆分工作，也可以升级套餐。每个工作区的 Runtime 时长同样受此限制，应告知用户。
- **构建内存超过套餐上限。** 最有效的办法是只构建无头主进程，跳过渲染进程。
- **克隆私有仓库时挂起或失败。** 令牌有误或缺失。配置 `GIT_ASKPASS` 和 `GIT_TERMINAL_PROMPT=0`，让克隆立即失败并返回错误，避免停在交互提示上。
- **`GIT_ASKPASS` 辅助程序中止克隆，报错 `$1: unbound variable`。** 在 `bash -lc` 中启用 `set -u` 时，用 `printf` 或 heredoc 写入辅助程序，导致 `$1` 和 `$GH_TOKEN` 在写文件时提前展开。本应等 Git 实际执行时才展开。这个错误还会把真实令牌写进文件。

<a id="agent-auth"></a>

## Agent 认证

- **登录成功后，验证仍显示未登录。** `codex login status` 等命令将成功信息打印到 stderr，只读 stdout 的检查会漏掉这条信息。
- **无头环境中的 Agent 登录挂起。** 普通 OAuth`login` 启动了回环回调服务器，宿主机浏览器无法访问该端口。
- **Agent 的认证状态没有保留。** 确认 `snapshotId` 指向已认证快照，并重新执行认证阶段。如果 Agent 凭证的有效期较短，快照需要定期重新认证，应提前告知用户。
- **从宿主机复制的 Agent 认证失效。** 绑定挂载或复制宿主机上的 Agent 主目录会带入可能不可写或绑定到宿主机的 SQLite 文件、需要重新批准的钩子，以及引用本机专有环境变量的配置。应在目标 Runtime 内完成认证，再为该层创建快照或提交镜像。

<a id="environment-lifecycle"></a>

## 环境生命周期

- **本地 Docker 的 `known_hosts` 记录不匹配。** 新容器可能复用了旧容器的端口。通过可信的本地 Docker 访问读取公钥，验证容器身份后只替换该端点记录的密钥。不同工作区的镜像不得复用主机私钥。
- **快照已过期或被回收。** `create` 拿到了未知的快照 ID。重新执行基础和认证两个快照阶段，并更新状态中的 `snapshotId`。
- **Docker 认证镜像启动后立即退出。** 查看 `docker image inspect … .Config.Entrypoint` 和 `docker logs`。从交互式 shell 提交的镜像会把该 shell 保留为入口点。
- **付费资源未回收。** 脚本创建环境后才出错，而且没有设置删除环境的 trap。
