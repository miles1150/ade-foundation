# 组件规范

本文逐项说明 [`docs/STYLEGUIDE.md`](../STYLEGUIDE.md#components) 中的基础组件规范。新增或修改组件前，先读对应章节。

<a id="primitive-conventions"></a>

## 基础组件约定

`src/renderer/src/components/ui/` 中的 shadcn 风格封装遵循同一套写法。

- 大多数根元素带有供 CSS 定位使用的 `data-slot="<name>"` 属性，务必保留。同目录下的 `sonner` 和 `repo-multi-combobox` 并非 shadcn 基础组件，新增应遵循该约定的组件时不要以它们为模板。
- 用 `cn()` 合并 class。最后传调用者提供的 `className`，以便其覆盖默认样式。
- 有多种变体时使用 `class-variance-authority`（CVA）。
- 大多数封装以 Radix UI 为基础。例外包括封装 `cmdk` 的 `command`、封装 `sonner` 的 `sonner`，以及只处理外观的 `badge`、`button-group`、`card` 和 `input`，后者直接使用 Design Token 和 Tailwind 工具类。扩展已有封装，避免重复实现无样式的交互行为。

<a id="buttons-buttontsx"></a>

## 按钮（`button.tsx`）

按优先级选择变体。

| 变体          | 用途                                         |
| ------------- | -------------------------------------------- |
| `default`     | 流程中唯一的确认操作                         |
| `secondary`   | 与 `default` 并排、视觉权重较低的操作        |
| `outline`     | 用填充按钮显得过重的工具栏或独立操作         |
| `ghost`       | 图标按钮、列表行触发器等需要弱化外框的场合   |
| `link`        | 段落内联文字操作                             |
| `destructive` | 删除、放弃或不可撤销的操作，取消按钮不可使用 |

尺寸定义在 `button.tsx` 中，含 `default`、`sm`、`xs`、`lg`，以及 `icon`、`icon-xs`、`icon-sm`、`icon-lg`。应匹配周围的行高，28px 工具栏不宜放 `default` 尺寸按钮。

`DialogFooter` 内的按钮悬停时出现轮廓，键盘焦点时出现实线 `ring`，按下时出现更贴近按钮的轮廓（参见 `main.css`）。键盘焦点轮廓使用 `:focus-visible`，因此鼠标点击打开对话框时，自动获得焦点的操作一般不显示轮廓，Chromium 在键盘输入后仍可能显示。禁用和 `aria-disabled` 的按钮省略这些提示，可聚焦的 `aria-disabled` 按钮仍保留默认 `focus-visible` 轮廓。将上述提示限定在对话框操作中。其他按钮只使用默认 `focus-visible` 轮廓，工具栏和图标按钮不加悬停轮廓。

<a id="picking-the-right-primitive"></a>

## 选择基础组件

| 需求                               | 使用                              | 避免                           |
| ---------------------------------- | --------------------------------- | ------------------------------ |
| 仅图标按钮的悬停标签               | `Tooltip`                         | 过重的 `HoverCard`、title 属性 |
| 富内容悬停预览（头像和摘要）       | `HoverCard`                       | 不支持富内容的 `Tooltip`       |
| 点击展开操作菜单                   | `DropdownMenu`                    | 填入自制列表的 `Popover`       |
| 右键上下文操作                     | `ContextMenu`                     | 触发方式不同的 `DropdownMenu`  |
| 点击展开任意内容（表单、选择器）   | `Popover`                         | 锁定焦点并压暗背景的 `Dialog`  |
| 用户须先做决定才能继续的模态窗口   | `Dialog`                          | `Popover`、内联遮罩层          |
| 从边缘滑入的抽屉或面板             | `Sheet`                           | 居中的 `Dialog`                |
| 给定列表中单选                     | `Select`                          | 自定义列表框                   |
| 支持搜索或模糊过滤的单选           | `Popover` 内的 `Command`          | 不支持搜索的 `Select`          |
| 支持搜索的多选                     | 参照 `repo-multi-combobox` 的写法 | 从头实现                       |
| 短暂的确认信息（“已保存”“已复制”） | `sonner` toast                    | `Dialog`、内联横幅             |
| 持续显示的内联状态（“3 个错误”）   | 内联文字和 `Badge`                | 会消失的 toast                 |

如果需要靠样式把 `<Popover>` 改得像 `<Dialog>`，或反向改造，请先重新评估组件选择。两者的焦点管理语义不同，混用外观会误导后续维护者。

<a id="tooltips"></a>

## 工具提示

工具提示用于给仅凭外观难以理解的控件**命名**。用户操作时必须阅读的说明、引导或警告应直接显示在界面中。

- **适用**：仅图标按钮或紧凑标签需要补充名称，例如工具栏图标、缩写徽章、被截断的路径。
- **不适用**：控件已有可见标签、提示内容包含链接或按钮等交互元素，或需要展示错误和阻断警告等关键消息。关键消息应内联显示。
- **挂载**：全局 `<TooltipProvider>` 位于应用根节点。每次悬停后等待 600 ms 才显示提示。只有范围明确的界面确实需要更长延迟时才嵌套第二个 `TooltipProvider`。
- **触发方式**：用 `<TooltipTrigger asChild>` 包裹触发元素，将无障碍属性绑到按钮上，避免落在外层 span 上。这样键盘聚焦时才会显示提示。
- **位置**：默认 `side="top" sideOffset={4}`，与 `sidebar/SidebarToolbar.tsx` 的工具栏一致。仅在默认位置会被视口裁剪时更改方向。
- **提示中的快捷键标签**：操作有快捷键时，追加 `<ShortcutKeyCombo />`。组件按平台渲染，直接把按键写进标签容易与实际绑定不一致。

```tsx
<Tooltip>
  <TooltipTrigger asChild>
    <Button variant="ghost" size="icon-sm" onClick={openSettings}>
      <Settings />
    </Button>
  </TooltipTrigger>
  <TooltipContent side="top" sideOffset={4}>
    Settings
  </TooltipContent>
</Tooltip>
```

<a id="icons"></a>

## 图标

统一使用 **`lucide-react`**，无须引入第二套图标库。

- **默认尺寸**使用 `size-4`。`Button` 通过 `[&_svg:not([class*='size-'])]:size-4` 自动应用到内部 `<svg>`，调用处一般不用另设尺寸。
- **`size-3` 或 `size-3.5`** 适合元数据、图注和密集列表行，这些地方使用 `size-4` 会过于显眼。
- **`size-7` 及以上**仅用于主视觉或空状态的醒目图标。
- **线条宽度**沿用 lucide 默认值，不逐个覆盖。
- **颜色**继承周围文字，例如次要内容用 `text-muted-foreground`、破坏性操作用 `text-destructive`。父元素已提供正确颜色时，无须在 SVG 上重复应用 Design Token。
- **加载图标**统一用 `<Loader2 className="size-4 animate-spin" />`。超过 3 秒或分多个阶段的操作优先显示阶段标签，如“正在克隆…”→“正在安装…”。见[进行中反馈](./ux-rules.md#1-match-in-flight-feedback-to-perceived-duration)。

<a id="keyboard-shortcut-chips"></a>

## 快捷键标签

使用 `src/renderer/src/components/ui/ShortcutKeyCombo.tsx` 中的 **`<ShortcutKeyCombo />`**。组件统一键帽样式，在 Windows 和 Linux 上插入 `+` 分隔符，Mac 上把符号并排显示。按键字符串由调用方按平台选好再传入，组件不会转换。

```tsx
const isMac = navigator.userAgent.includes('Mac')
const mod = isMac ? '⌘' : 'Ctrl'
const shift = isMac ? '⇧' : 'Shift'
<ShortcutKeyCombo keys={[mod, shift, 'N']} />
```

标准写法见 `Landing.tsx`。避免临时自制 `<kbd>`，否则整个应用的键帽形状和颜色很快就会不一致。

快捷键在以下位置展示。

- **图标按钮的工具提示**：追加在标签文字之后。
- **下拉菜单和上下文菜单项**：用 `<DropdownMenuShortcut>` 或上下文菜单的对应组件右对齐，无须自行定位。
- **取消、关闭提示或 `link` 变体的内联操作不加快捷键标签**。参见[退出操作](./ux-rules.md#3-dont-overload-the-back-out-path)。

**标签必须与该平台实际绑定相符。** 如果处理函数在 Mac 上读 `metaKey`，在其他平台读 `ctrlKey`，标签须分别显示 `⌘` 和 `Ctrl`。不准确的标签会误导用户。

<a id="form-anatomy"></a>

## 表单结构

所有由标签、控件及辅助说明组成的表单，均参照 `src/renderer/src/components/settings/SettingsFormControls.tsx`。

- **外层纵向排列**：完整区块的表单用 `space-y-3`（如 `ThemePicker`），紧凑的单控件字段用 `space-y-2`（如 `ColorField`、`NumberField`）。按界面密度选择。
- **标签组**：以 `space-y-1` 排列 `<Label>` 和采用 `text-xs text-muted-foreground` 的说明。
- **控件**：使用 shadcn 基础组件（如 `<Input>`、`<Select>`）。通过 `aria-invalid` 标记错误，输入组件自带相应的错误轮廓。
- **末尾元数据**：放在控件下方，用 `text-2xs text-muted-foreground`，如“当前：14px · 默认：13px”。不要放在标签旁。

<a id="scrollbars"></a>

## 滚动条

`main.css` 全局定义了三种滚动条 class，溢出容器从中选用。

- **`.scrollbar-sleek`**：侧栏、列表和浮层的默认细滚动条，颜色中性。若要仅在悬停时淡入滑块，将 `.scrollbar-sleek-parent` 加在接收悬停状态的祖先元素上。
- **`.scrollbar-editor`**：稍醒目一些，用于与 Monaco 相邻的界面。
- **`.worktree-sidebar-scrollbar`**：固定保留 8px 宽的自定义滚动轨道，无论列表是否溢出，行在静止、悬停或列表增长时均保持同宽。两项标准滚动条属性都保持 `auto`，与 `.scrollbar-sleek` 同用时也如此，包括悬停时。否则 Chromium 会忽略 `::-webkit-scrollbar`。列表溢出时滑块默认可见，拖动区段时通过 `data-sidebar-drag-active` 隐藏。仅用于 Worktree 侧栏。
