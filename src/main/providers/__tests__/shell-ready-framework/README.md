<a id="shell-script-literal-test-framework"></a>

# Shell 脚本字面量测试框架

用 shell 脚本字面量编写真正可在 shell 中运行的测试。把脚本复制到终端即可复现。

<a id="usage"></a>

## 用法

```typescript
import { shellScriptTest } from '../__tests__/shell-ready-framework/shell-script-test'

it('discovers ZDOTDIR from multi-file config', async () => {
  const { stdout } = await shellScriptTest(`
    # Setup multi-file config
    mkdir -p ~/.config/zsh
    cat > ~/.config/zsh/env <<'EOF'
export ZDOTDIR="$HOME/.config/zsh"
EOF

    cat > ~/.zshenv <<'EOF'
source "$HOME/.config/zsh/env"
EOF

    # Run: check discovered ZDOTDIR
    zsh -c 'env | grep -E "^(ORCA_|ZDOTDIR|HOME)=" | sort'
  `)

  expect(stdout).toMatchInlineSnapshot(`
    "HOME=<HOME>
    ZDOTDIR=<HOME>/.config/zsh
    "
  `)
})
```

<a id="how-it-works"></a>

## 工作原理

1. **创建临时目录**，分别供 `$HOME` 和 Orca 的 `userDataPath` 使用。

2. **按 `# Run:` 标记拆分脚本**：
   - 标记前的各行是准备命令。
   - 标记后的各行是需要测试的执行命令。

3. **读取 Orca 的包装器配置**。调用 `getShellLaunchConfig()`，传入 `selectShellStartupFeatures()` 为带启动命令的启动方式选择的功能。

4. **执行准备步骤**（如有）。在临时 HOME 中用 bash 执行，并传入包装器环境变量。

5. **执行待测命令**，使用包装器配置的 shell、参数和环境变量。

6. **规范化输出**，用占位符替换实际路径：
   - 临时 HOME → `<HOME>`
   - 包装器目录 → `<WRAPPER_DIR>`
   - 用户实际的 HOME → `<USER_HOME>`

7. **清理**临时目录。

8. **返回**可用于快照测试的 stdout、stderr 和 exitCode。

<a id="supported-shell-syntax"></a>

## 支持的 shell 语法

脚本直接交给 bash 或 zsh 执行，不经过框架解析，因此**支持所有 shell 语法**：

- Here Document（分隔符可任意选择，可加引号也可不加）
- 管道、重定向、命令替换
- 条件判断（`if`、`[[ ]]`、`&&`、`||`）
- 循环、函数、变量
- 任何合法的 shell 脚本

<a id="manual-replication"></a>

## 手动复现

要手动复现测试场景，复制测试里的 shell 命令：

```bash
# Setup commands (before # Run: marker):
mkdir -p ~/.config/zsh
cat > ~/.config/zsh/env <<'EOF'
export ZDOTDIR="$HOME/.config/zsh"
EOF

cat > ~/.zshenv <<'EOF'
source "$HOME/.config/zsh/env"
EOF

# Run command (after # Run: marker):
zsh -c 'env | grep -E "^(ORCA_|ZDOTDIR|HOME)=" | sort'
```

**注意**：测试框架会应用 Orca 的包装器配置，例如将 `ZDOTDIR` 设为包装器目录。手动运行时也要配置同样的环境，否则输出会不同。

<a id="snapshot-testing"></a>

## 快照测试

使用 `toMatchInlineSnapshot()` 将预期输出直接写在测试文件中：

```typescript
expect(stdout).toMatchInlineSnapshot(`
  "HOME=<HOME>
  ZDOTDIR=<HOME>/.config/zsh
  "
`)
```

使用 `vitest -u` 更新快照。

<a id="when-to-use-this-framework"></a>

## 适用场景

新增需在 shell 中运行的测试时，下列情况适合采用本框架：

- 希望测试易于手动复现。
- 准备工作通过 shell 脚本完成，例如创建文件、设置环境变量。
- 希望用声明式快照表达预期结果。

**现有测试无需迁移**，本框架仅供新增测试按需使用。
