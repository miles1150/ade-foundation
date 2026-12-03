<a id="start-independent-workers-in-parallel"></a>

# 并行启动互不依赖的 Worker

每次执行 `worker-start` 都会等对应的 Agent 就绪，通常约 10 秒。许多 Agent 会依次执行各次工具调用，因此拆成多次调用也无法重叠启动。用同一条 shell 命令一组启动约 4 个，等这组命令返回后再启动剩余的 Worker。

操作规则

- 每份任务说明单独放在一个文件中，并通过 `--spec-file` 传入，无需处理参数内的引号转义。
- 为每次启动分别保存回执和错误输出，并收集各自的退出状态。
- 即使启动失败也要读完每份回执。含有 `next`、`failedStage` 或恢复步骤的回执，与单独启动时的处理方式相同。回执缺失或截断时，启动结果未知。先执行 `ORCA orchestration worker-list --environment local` 确认情况，切勿直接用同一份任务说明再启动一次。
- 按执行 CLI 的 shell 选择对应写法。`ORCA` 代表已确认的可执行文件路径，路径含空格时需要加引号。

POSIX shell（bash、zsh，也适用于 WSL 和 SSH 主机）

```sh
d=$(mktemp -d)
ORCA orchestration worker-start --environment local --spec-file w1.md --worktree new-child --name w1 --agent <agent> >"$d/w1.out" 2>"$d/w1.err" & p1=$!
ORCA orchestration worker-start --environment local --spec-file w2.md --worktree new-child --name w2 --agent <agent> >"$d/w2.out" 2>"$d/w2.err" & p2=$!
s=0; wait "$p1" || s=$?; echo "w1 exit $s"
s=0; wait "$p2" || s=$?; echo "w2 exit $s"
for f in "$d"/*; do echo "== $f"; cat "$f"; done
```

Windows PowerShell 5.1 或更新版本（从 cmd 启动时，用 `powershell -NoProfile -Command` 执行以下内容）

```powershell
$d = New-Item -ItemType Directory -Path (Join-Path $env:TEMP ([guid]::NewGuid()))
$starts = foreach ($n in 'w1', 'w2') {
  $p = Start-Process -FilePath 'ORCA' -NoNewWindow -PassThru -WorkingDirectory (Get-Location) `
    -ArgumentList "orchestration worker-start --environment local --spec-file $n.md --worktree new-child --name $n --agent <agent>" `
    -RedirectStandardOutput "$d\$n.out" -RedirectStandardError "$d\$n.err"
  $null = $p.Handle
  [pscustomobject]@{ Name = $n; Process = $p }
}
foreach ($s in $starts) { $s.Process.WaitForExit(); "$($s.Name) exit $($s.Process.ExitCode)" }
Get-ChildItem $d | ForEach-Object { "== $($_.Name)"; Get-Content $_.FullName }
```
