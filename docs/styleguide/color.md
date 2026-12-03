# 颜色的用途

本文补充说明 [`docs/STYLEGUIDE.md`](../STYLEGUIDE.md#color) 中的颜色规范，仅定义用途。实际色值位于 `src/renderer/src/assets/main.css`（`:root`、`.dark`）。

<a id="role-table"></a>

## 用途表

Design Token 成对使用：一个用于**背景表面**，另一个用于该面上对比度达标的**前景**。始终成对选用。

| 角色                                     | 适用                                     | 不适用                           |
| ---------------------------------------- | ---------------------------------------- | -------------------------------- |
| `background` / `foreground`              | 应用底色、默认文字                       | 卡片、浮层和侧栏，各有专用值     |
| `card` / `card-foreground`               | 高于应用底面的面板                       | 应用底面本身                     |
| `popover` / `popover-foreground`         | 浮动菜单、下拉框、悬浮预览卡             | 内联界面                         |
| `primary` / `primary-foreground`         | 流程中唯一的确认操作（保存、确认）       | 装饰色、悬停状态、次要操作       |
| `secondary` / `secondary-foreground`     | 主要操作旁、视觉权重较低的操作           | 确认操作                         |
| `muted` / `muted-foreground`             | 弱化文字、图注、占位文字、禁用控件       | 正文、主要操作                   |
| `accent` / `accent-foreground`           | 幽灵按钮和列表行的悬停或激活背景         | 实色填充按钮，应使用 `secondary` |
| `destructive` / `destructive-foreground` | 删除、放弃、不可撤销操作的按钮及错误状态 | 取消按钮                         |
| `border`                                 | 细线，包括分隔线、输入框轮廓、卡片边缘   | 强调轮廓，应使用 `ring`          |
| `input`                                  | 仅用于表单字段背景                       | 表单字段之外                     |
| `ring`                                   | 键盘焦点轮廓、选中项高亮外圈             | 持续装饰                         |
| `sidebar`（含变体）                      | Worktree 侧栏及其子元素                  | 其他面板                         |
| `editor-surface`                         | Monaco 和 Markdown 编辑器窗格的背景      | 应用外框                         |

`sidebar` 系列（`--sidebar`、`--sidebar-foreground`、`--sidebar-primary`、`--sidebar-primary-foreground`、`--sidebar-accent`、`--sidebar-accent-foreground`、`--sidebar-border`、`--sidebar-ring`）专用于 Worktree 侧栏，统一其悬停、选中和焦点状态，避免影响其他面板。

Monaco 和 Markdown 编辑器的暗色模式采用略深的底色，符合常见编辑器的习惯，因此编辑器窗格一律使用独立的 `editor-surface`。

<a id="git-decoration-colors"></a>

## Git 标记色

差异状态、文件树标记和更改视图统一使用 `--git-decoration-*` 系列：`added`、`modified`、`deleted`、`renamed`、`untracked`、`copied`、`ignored`。配色沿用其他编辑器中的常见约定。

这组颜色仅用于 Git 状态。其他状态复用这组颜色会破坏约定。

聊天差异视图和 Monaco 差异编辑器中的变更块，其行、变更字符与边栏色调采用 `--diff-added`、`--diff-removed`，以及各自的 `-background`、`-emphasis` 和 `-gutter` 色值。默认色相与对应标记色一致，主题可以分别调整差异和文件状态颜色。聊天中差异内容的**文字**使用 `text-chat-diff-added` 和 `text-chat-diff-removed`。

<a id="list-rows-hover-selected-current"></a>

## 列表行的悬停、选中和当前状态

这些样式容易出现不一致。所有列表式的行都遵守以下约定，包括 Worktree、命令面板条目和设置导航。

- **默认状态**使用透明背景。
- **悬停**使用 `bg-accent`，Worktree 侧栏使用 `bg-sidebar-accent`。
- **键盘选中（cmdk 高亮）**在浅色浮层或对话框上不能只用平铺的 `bg-accent`。浅色 `--accent` 与 `--background` 几乎相同，键盘光标会难以辨认。沿用 `main.css` 中跳转面板的写法（`.jump-palette-item[data-selected='true']`），用 `color-mix` 将前景色混入背景，再加内嵌轮廓。内层镂空部分（如状态圆点）需要匹配底色时，将混合色公开为 `--jump-palette-selection-surface`。`data-selected` 由 `cmdk` 自动设置。
- **持续标记当前或活跃行**，例如用户正在查看的 Worktree，也使用 `bg-accent`，并加上 `data-current="true"` 供 CSS 或后续样式与 cmdk 高亮区分。
- **避免硬编码** `bg-[#ededed]`、`bg-[#333333]` 或另设选中色。由现有的 `foreground`、`background`、`accent` 混色，使浅色和深色主题保持一致。

<a id="color-mixing"></a>

## 混色

需要微调背景色时，例如让悬停背景混入 12% 的主色，使用 `color-mix` 混合现有 Design Token。如此可自动适配浅色与深色主题。

```css
background: color-mix(in srgb, var(--primary) 12%, var(--background));
```
