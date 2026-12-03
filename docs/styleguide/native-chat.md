# 原生聊天的字号与色彩

修改 `src/renderer/src/components/native-chat/` 前先阅读本页。通用规则见 [`docs/STYLEGUIDE.md`](../STYLEGUIDE.md)。`pnpm lint` 强制检查下列字号、前景弱化和焦点轮廓规则（`config/ast-grep/rules/native-chat-*.yml`）。

<a id="chat-type-scale"></a>

## 聊天字号表

原生聊天只使用以下几档字号。在 `components/native-chat/` 中不得写任意字号，例如 `text-[13px]`。

| 档位             | 默认值 | 用途                                                                      |
| ---------------- | ------ | ------------------------------------------------------------------------- |
| `text-sm`        | 13px   | 用户阅读的内容，包括消息正文、工具和 agent 活动行、卡片标题和正文、输入区 |
| `text-xs`        | 12px   | 标签、时间戳、计数、一行之下的辅助信息                                    |
| `text-2xs`       | 11px   | 图注、来源标注、大写分类标签                                              |
| `text-3xs`       | 10px   | 徽章和等宽胶囊标签                                                        |
| `text-chat-code` | 12px   | 代码块、diff、命令和工具输出                                              |

聊天根元素（`.native-chat-appearance`）根据文字大小设置重定义这些档位，使各档随设置同步缩放。`text-chat-code` 随代码字号设置变化。`text-sm` 就是文字大小设置本身，正文和列表项使用统一行高（13px 对应 20px）。较小字号、间距单位、图标、内边距和行高跟随界面字号。通常界面字号等于文字大小，但在默认文字大小 13px 时采用 14px，以维持这些元素原有尺寸（间距单位 4px）。

- 使用跟随间距尺度的工具类（如 `size-3.5`、`min-h-6.5`、`pl-3.25`）。写死像素长度（如 `min-h-[26px]`）会让元素在其他内容缩放时仍保持固定大小。
- 元素字号只使用上述工具类。层外 CSS 中的 `font-size` 会悄悄覆盖工具类。

<a id="text-colour-hover-and-focus"></a>

## 文字颜色、悬停和焦点

- **聊天底面上的主要文字**使用 `text-chat-foreground`，标题、悬停和强调使用 `text-chat-foreground-strong`，两者均随对比度设置调整。Markdown 粗体及标题继承周围文字颜色，通过字重突出。不要手动将 `text-foreground` 弱化为 `text-foreground/85`。`text-foreground` 用于聊天内高于底面的界面。
- **聊天底面上的次要文字**（会话记录行、提示、消息之间的标签）使用 `text-chat-foreground-faint`。`text-muted-foreground` 用在聊天内层级较高的卡片、菜单、浮层和输入区上方的停靠区。
- **行悬停**在会话记录中使用 `hover:bg-accent/20`。按钮、菜单项和卡片控件使用 `hover:bg-accent`。
- **焦点轮廓**：通栏的会话记录行用内嵌轮廓（`focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring`），避免滚动容器裁剪。独立控件用 `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`。聊天中的 `--ring` 取自 `--chat-focus-ring`，与底面的对比度达到 3:1。不要降低其不透明度。
- **主题覆盖**：插件主题可设置 `--chat-bold-foreground`、`--chat-muted-foreground`、`--chat-inline-code`、`--chat-inline-code-foreground`、`--chat-code-block`、`--chat-selection` 和 `--chat-selection-foreground`。它们供 `text-chat-foreground-faint`、`bg-chat-inline-code-surface`、`bg-chat-code-surface` 和聊天根元素的 `::selection` 使用，组件应使用这些样式入口。
- **文本选区**的底色由链接色混入聊天底色得到，接近系统选区高亮。选中文字用完整的前景色，确保各用途均保持 4.5:1 对比度。不要给会话记录文字逐个组件添加 `selection:` 配色。
- **状态色**：警告用 `text-chat-warning`，diff 行用 `text-chat-diff-added` 或 `text-chat-diff-removed`，未读内容用 `text-chat-unread`。这些颜色混入前景色，从而在浅色和深色主题下都达到文字对比度要求。带底色的行内文字不要使用原始色板颜色（如 `text-yellow-500`）或 Git 标记 Design Token。
