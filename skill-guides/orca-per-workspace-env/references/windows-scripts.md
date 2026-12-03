<a id="windows-local-side-scripts"></a>

# Windows 本地脚本

用户的桌面端在 Windows 上且需要搭建本地脚本时，加载此参考。单独的 `.sh` 无法直接执行。可以要求使用 WSL 或 Git Bash，并通过 `.cmd` 文件让 `orca.yaml` 指向类似 `bash ./scripts/orca-vm/<name>.sh` 的启动命令，也可以编写等效的 PowerShell 脚本。

无论桌面端使用什么操作系统，Linux 环境中的远端命令仍用 Bash 执行。

```powershell
#requires -Version 5
$ErrorActionPreference = 'Stop'
# resolve env→state→fallback; run the provider CLI / ssh the same way;
# capture provider output; build the result object for the chosen mode and write ONE line of JSON to stdout.
# Orca-server mode: @{ schemaVersion=1; pairingCode=$pairingCode; projectRoot=$projectRoot; userData=@{...} }
# SSH mode:        @{ schemaVersion=1; connection=@{ type="ssh"; projectRoot=$projectRoot;
#                     target=@{ label=$label; host=$host; port=$port; username=$user } } }
($result | ConvertTo-Json -Compress -Depth 6)
# progress/errors → Write-Error / the error stream, never stdout.
```

doctor 的可执行位检查属于 POSIX 机制，在 Windows 上会跳过。因此，脚本因其他原因无法在用户机器上运行时，仍要靠 `--provision` 自检发现。
