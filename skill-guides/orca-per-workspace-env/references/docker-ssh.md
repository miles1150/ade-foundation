<a id="local-docker-over-ssh"></a>

# 通过 SSH 连接本地 Docker

环境是通过 SSH 访问的本地 Docker 容器时，加载此参考。它能模拟按需销毁的 SSH 虚拟机，无需支付云费用。先构建包含 `sshd`、工具、仓库依赖和 Agent CLI 的基础镜像，再交互启动一次用于认证的容器，最后用 `docker commit` 把容器保存为已认证镜像，供每个工作区执行 `create` 时启动。输出结果遵循 `references/ssh-host.md` 中的 SSH 格式。

- 用 `-p 127.0.0.1::22` 把容器的 SSH 端口映射到本机随机端口，输出 `connection.type:"ssh"`，并提供 `host:"127.0.0.1"`、所分配的端口、`username`、`identityFile` 和 `identitiesOnly:true`。
- 如有需要，在仓库本地生成 SSH 密钥，并把公钥和私钥文件都加入 Git 忽略规则。
- 每个容器首次启动时用 `ssh-keygen -A` 生成独有的 SSH 主机密钥，并保留至该容器销毁。复用基础镜像和认证镜像前，删除其中的 `/etc/ssh/ssh_host_*`，不得在多个工作区间分发同一份主机私钥。
- 连接前，通过可信的本地 `docker exec` 读取容器的主机公钥，并以 `[127.0.0.1]:<published-port>` 为键写入桌面端的 `known_hosts`。如果端口被复用，先核实新容器的身份，再仅替换这一端点的旧记录。保留其他工作区的记录，不得为绕过不匹配而禁用主机密钥检查。
- 认证镜像相当于 Docker 版的 Agent 认证快照。用户在容器中登录 Agent，设置代理环境变量和配置，并批准钩子。等用户告知完成后再提交镜像。
- 不要把宿主机上的整个 Agent 主目录绑定挂载进镜像，也不要复制进去。各容器应保有各自可写的 Agent 状态，只有提交后的认证镜像携带可复用的认证状态。
- 从交互式 shell 提交镜像时，明确把 Runtime 入口点改回 `sshd`，使用 `docker commit --change='ENTRYPOINT ["/usr/local/bin/orca-docker-ssh-entrypoint"]' …`。
- `destroy` 读取 `recipeResult.userData.resourceId` 并执行 `docker rm -f "$resource_id"`。

<a id="validation-before-wiring-or-live-use"></a>

## 接入或正式使用前的验证

```bash
docker image inspect "$auth_image" --format '{{json .Config.Entrypoint}}'
docker run -d --name "$name" -p 127.0.0.1::22 -e "ORCA_SSH_PUBLIC_KEY=$pubkey" "$auth_image"
docker ps -a --filter "name=$name"
docker logs "$name"
ssh -i "$key" -p "$port" -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes user@127.0.0.1 'codex --version'
```

先检查认证镜像的入口点，然后通过这次 `docker run` 只验证启动，再走完整的克隆和安装流程。如果容器启动后立刻退出，要在清理 trap 移除容器前查看日志。一种常见原因是从交互式 shell 提交镜像时保留了 `ENTRYPOINT ["bash"]`。

用两个容器验证。二者的主机公钥必须不同，且各自的公钥必须与相应端点的记录一致，SSH 才能连接成功。重启同一个容器时应保留密钥。若复用已删除容器的端口，须验证并记录新容器的密钥。销毁时，仅在该端点的记录仍与被销毁容器的密钥一致时删除记录。
