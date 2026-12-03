<a id="legacy-relay-bridge"></a>

# 旧版 Relay 桥接

`COMPAT(legacy-relay-bridge)`。于 **2027-01-15** 根据遥测数据复审。

Orca 1.4.224 通过宿主机上的 `relay.js --detached` 进程保持 SSH 终端存活。1.4.225 中，所有 SSH 主机均改用 orcad，已移除 Relay 客户端。本目录的代码让旧终端继续在原标签页中运行，直到各自退出。新终端由 orcad 打开，整个过程无需提示用户。

**工作原理**

- Relay 终端仍在运行时，宿主机也会迁移到 orcad。迁移不会停止任何进程，Journal 将这些租约记录为 `bridgedPtyIds`。
- 桥接针对该目标下的每个 Relay 执行其自身的 `relay.js --connect`（POSIX 套接字或 Windows 命名管道），并接管终端所有者角色。它不会从仍连接的客户端那里抢占角色，也不会部署、启动、停止或删除 Relay。
- Relay 列出的租约窗格通过 `renderer/.../legacy-relay-bridge-transport.ts` 重新挂接到原标签页。
- 连接中断，或断开操作使桥接卡住时，状态为 `unverifiable`，随后会尝试重新挂接。移除目标时才会清空其窗格。只有对应 Relay 报告退出，或目标下所有 Relay 均已响应且都未列出该窗格时，窗格才会退役（租约变为 `terminated`）。
- 通过任何停止入口关闭桥接标签页时，都会调用 Relay 自身的 `pty.shutdown`。如果 Relay 暂时无法处理停止请求，租约会保存 `pendingKill`，重启后仍可继续处理。该租约仍会列出以便执行停止，但不会再显示为窗格。如果后续运行无法保证停止请求仍针对同一个进程（例如旧版 `pty-N` ID 没有实例代际标识），则只尝试一次，随后结束租约。
- 桥接窗格不允许休眠，窗格会继续运行。因为发送的停止请求会持久化，休眠结束后仍可能执行。调用方若要求停止并等待，只有拿到 Relay 的退出证据时才算成功。

**涉及代码**

`ipc/ssh.ts`、`ipc/ssh-connect-flow.ts`、`ipc/ssh-host-server-on-connect-wiring.ts`、`ipc/ssh-session-teardown.ts`，以及迁移检查中的 `bridged` 判定（`orcad-migration-terminal-gate.ts`、`-source-fence.ts`、`-source-assertions.ts`、`orcad-runtime-conversion.ts`、`shared/orcad-migration/orcad-migration-source-cutover.ts`）。还涉及 Preload 中的 `legacy-relay-bridge-api.ts` 和渲染端的 `pty-input-recovery.ts`、`deferred-session-attach.ts`。

**移除条件**

关注 `ssh_host_server_legacy_relay_bridge` 遥测（带 `terminals` 分桶的 `connected` 事件，以及 `terminal_exited`）。不再出现 `connected` 记录后，删除本目录、所有 `COMPAT(legacy-relay-bridge)` 兼容逻辑，以及 `bridged` 判定。
