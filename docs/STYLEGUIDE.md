# Orca UI 风格指南

本指南规定 Orca 的 UI 角色与使用规则。Design Token 的值以 `src/renderer/src/assets/main.css` 为准。

整体风格强调**单色、克制**。界面外框用中性灰色，颜色留给选中轮廓、破坏性操作和 Git 装饰等状态。Orca 主要承载 Monaco、xterm、Markdown 预览等工具，自身界面应弱化存在感，为它们提供清晰的边界。拿不准时按以下顺序选择。

- 上色前先考虑 **muted/accent/border**。
- 先找 **CSS 变量**，避免写死十六进制颜色。
- 编写自定义 CSS 前，先找最接近的 **shadcn 基础组件**。

<a id="deep-dives"></a>

## 专题规范

处理对应内容时再阅读相关文档。

- [`styleguide/color.md`](./styleguide/color.md) 涵盖完整的颜色角色表、Git 装饰和列表行状态。选择表面和前景配对或调整列表行时阅读。
- [`styleguide/components.md`](./styleguide/components.md) 涵盖按钮、基础组件选型、工具提示、图标、快捷键标签、表单和滚动条。改动对应组件时阅读。
- [`styleguide/native-chat.md`](./styleguide/native-chat.md) 涵盖原生聊天的字号体系和颜色。改动 `components/native-chat/` 前阅读。
- [`styleguide/ux-rules.md`](./styleguide/ux-rules.md) 解释下文 UX 规则的依据。规则适用方式不明确时阅读。
- [`styleguide/ux-review-rubric.md`](./styleguide/ux-review-rubric.md) 提供界面评审标准。评审或打磨界面、截图和原型时阅读。

<a id="tokens"></a>

## Design Token

- 颜色、`@theme inline` 绑定、排版、滚动条和标题栏外框定义在 `main.css`。基础组件位于 `src/renderer/src/components/ui/`。
- 已有变量适用时，组件中禁止写死十六进制颜色。新增 Design Token 时，在 `main.css` 的 `:root` 和 `.dark` 中都定义，在 `@theme inline` 中暴露后再使用。
- 需要浅色变体时，使用 `color-mix(in srgb, var(--token) N%, var(--background))` 混合已有 Design Token，自动保持浅色和深色主题一致，避免添加十六进制颜色。

<a id="color"></a>

## 色彩

Design Token 将**表面**与在该表面满足对比度的**前景**成对定义，使用时须一同采用。完整角色表见 [color.md](./styleguide/color.md)。

- `background` 用作应用画布，`card` 用作抬高的面板，`popover` 用作浮动菜单，`input` 仅用作表单字段背景。
- `primary` 用于一个流程中唯一明确的确认操作，禁止用于装饰、悬停或次要操作。`secondary` 用于优先级较低的并列操作。
- `muted` 用于弱化文本、说明、占位符和禁用状态外框，正文不适用。
- `accent` 用于幽灵按钮和列表行的悬停或激活背景。实心按钮使用 `secondary`。
- `destructive` 用于删除、丢弃等不可逆操作及错误状态，取消操作不得使用。
- `border` 用于所有细边线。`ring` 用于键盘焦点轮廓及选中光环，禁止用作常驻装饰。
- `sidebar*` 仅用于 Worktree 侧栏。`editor-surface` 用于 Monaco 或 Markdown 编辑面板，应用外框不适用。
- `--git-decoration-*` 仅用于 Git 状态。
- **列表行**　默认透明，悬停使用 `bg-accent`（侧栏中使用 `bg-sidebar-accent`）。在浅色浮层或对话框上，cmdk 键盘选中态应采用 `main.css` 的 `.jump-palette-item[data-selected='true']` 样式，禁止只铺一层 `bg-accent`。常驻的当前行同时使用 `bg-accent` 和 `data-current="true"`。禁止另设选中颜色。

<a id="typography"></a>

## 排版

- 无衬线字体使用 `Geist`，禁止使用 `Inter` 或系统无衬线字体。路径、代码、终端相关 UI 及需逐字辨认的内容使用等宽字体 `var(--font-mono)`。
- 正文字距由 `body` 全局设置，组件不得覆盖。
- 使用 Tailwind 字号体系。常用字号为 14px 正文及默认按钮、13px 侧栏条目及紧凑列表行、12px 附属文本及路径、11px 大写元信息及说明。
- 11px 和 10px 分别使用 `text-2xs`、`text-3xs`，禁止使用 `text-[11px]` 或 `text-[10px]`。
- 分类标签使用 11px、`font-semibold`、`uppercase` 和 `tracking-wider`（0.05em）。设置内容按句式大小写显示，不加字距。行标签用 14px，帮助文字用 `text-settings-detail`（12.5px），区段标题用半粗的 `text-settings-heading`（15px）。设置表单行上下内边距约 9px，行高至少 44px。选择器高 28px，居中的内容列最宽 720px，两侧至少留 32px。这些密度规则仅适用于 `.settings-view-shell`，共享基础组件在其他位置保持默认值。所有包含行的设置卡片都使用 `SettingsGroup`（`settings/section-layout/SettingsGroup.tsx`），统一用 20px 的侧边内距、行间分隔线，标题放在卡片外。需要折叠或层级时，使用其 `collapse` 属性以及 `SettingsGroupSubsection`、`SettingsGroupNestedRows` 和 `SettingsGroupDisclosure`，避免局部设置内边距或缩进。
- 原生聊天的字号和颜色另有 Lint 强制规范，参见 [native-chat.md](./styleguide/native-chat.md)。

<a id="radius-and-elevation"></a>

## 圆角与层级

- 圆角从 `main.css` 的 `--radius` 派生。按钮和输入框用 `rounded-md`，`Card` 用 `rounded-xl`，徽标用 `rounded-full`。沿用现有基础组件的圆角。
- 仅有三种层级。第一层用 `border` 细边线，适用于绝大多数场景。第二层用 `shadow-xs` 加单一 Design Token 边框，用于描边按钮及嵌入卡片。第三层用 `shadow-floating`，仅用于浮在编辑器表面之外的浮层和弹出窗口。Toast 和右下角通知卡片使用第三层的通知变体（`--notice-surface`、`--notice-border`、`shadow-notice`），在聊天、编辑器和终端上方也能看清。需要比悬浮层更显眼的效果时，通常应使用焦点 `ring`。

<a id="components"></a>

## 组件

- 优先使用 `src/renderer/src/components/ui/` 的基础组件。需要扩展无头交互行为时，应扩展现有封装。根元素保留 `data-slot`，通过 `cn()` 合并类名时把调用方的 `className` 放在最后，多种变体用 CVA。参见[组件约定](./styleguide/components.md#primitive-conventions)。
- **按钮**　`default` 用于唯一确认操作，旁边的辅助操作用 `secondary`，工具栏或独立按钮用 `outline`，图标按钮和列表行触发器用 `ghost`，正文行内按钮用 `link`。取消按钮禁止使用 `destructive`。裁切式滚动区域内的控件使用 `ghost-inset`，使焦点轮廓留在控件内，且仅颜色发生动画。按钮尺寸与所在行高度匹配。
- **选型**　图标标签用 `Tooltip`，丰富预览用 `HoverCard`，点击菜单用 `DropdownMenu`，右键菜单用 `ContextMenu`，点击后展开的表单或选择器用 `Popover`，必须先决定才能继续时才用 `Dialog`，边缘面板用 `Sheet`，从已知列表选择用 `Select`，搜索用 `Popover` 中的 `Command`，可搜索多选用 `repo-multi-combobox` 模式，短暂确认用 `sonner`，持续状态用行内文字加 `Badge`。组件应按角色选用，避免用样式把一种组件改成另一种。参见[选型表](./styleguide/components.md#picking-the-right-primitive)。
- 要求用户信任、批准、运行或移除代码的对话框（含插件来源及审批）一律使用 `DialogContent surface="security"`，防止插件主题改写样式。整个对话框需要滚动时添加 `scrollable`。对话框以外的信任决策，如 Agent 批准卡片和证书覆盖，放入 `SecuritySurface`。
- 模态框打开时，已有 Toast 在遮罩后变暗并暂停交互。按下已有 Toast 或收到新 Toast 后，Toast 会移到前面，关闭和操作按钮恢复可用。模态框继续打开，焦点和未保存的输入都保留。从这里触发页面跳转属于退出途径，会记录 `toast_action_over_modal`。
- **工具提示**仅用于给控件命名。已有可见标签的控件、交互内容和关键信息不使用工具提示，关键信息应就地呈现。使用应用根节点的 `TooltipProvider` 和 `<TooltipTrigger asChild>`，默认 `side="top" sideOffset={4}`。参见[规范](./styleguide/components.md#tooltips)。
- **图标**仅用 `lucide-react`，默认用 `size-4` 和默认描边，颜色继承文字。加载图标用 `<Loader2 className="size-4 animate-spin" />`。参见[规范](./styleguide/components.md#icons)。
- **快捷键标签**一律用 `<ShortcutKeyCombo />`，菜单中用 `<DropdownMenuShortcut>`。禁止单独写 `<kbd>` 或把按键写进标签文本。标签须与平台的实际绑定一致。取消、关闭提示及 `link` 操作禁止使用。参见[规范](./styleguide/components.md#keyboard-shortcut-chips)。
- **表单**遵循 `settings/SettingsFormControls.tsx`，错误状态通过 `aria-invalid` 表达，禁止手绘轮廓。参见[规范](./styleguide/components.md#form-anatomy)。
- **滚动条**使用 `.scrollbar-sleek`、`.scrollbar-editor` 或仅供侧栏使用的 `.worktree-sidebar-scrollbar`。禁止新增第四种。参见[规范](./styleguide/components.md#scrollbars)。

<a id="ux-rules"></a>

## UX 规则

适用于所有 UI 改动。规则依据和界面评审标准见 [ux-rules.md](./styleguide/ux-rules.md) 和 [ux-review-rubric.md](./styleguide/ux-review-rubric.md)。

- **界面文案须有事实依据。** 没有真实状态或结果数据时，禁止暗示应用已执行操作、作出决定或观察到事实。处理中用中性的过程表述。有实际结果时才使用「已跳过」「已保护」「已找到」「已验证」「已删除」等词。文案须无错字、简明具体，避免「请」「简单地」「只需」等赘词。
- **反馈与耗时匹配。** 0–100 ms 无需反馈，100 ms–1 s 仅禁用控件，1–3 s 禁用并显示旋转指示器或替换标签，超过 3 s 或多步骤时显示阶段标签或进度。标签和图标切换前用 `width` 预留空间，禁止仅用 `min-width`。立即禁用，约 200 ms 后再显示加载状态，让本地操作保持清爽，同时为 SSH 操作提供反馈。
- **与相邻组件一致。** 同一流程的相邻组件要统一图标、快捷键约定和提交语义。只有实际角色有别时才区别处理，否则同步修正双方。没有相邻组件时，与周边外框一致。
- **折叠箭头放在区段标题前。** 展开时箭头向下，折叠时向右。不论标题长短，所有箭头都应在同一列，不可折叠的标题与可折叠的标题文字对齐。只有末尾另有控件的全宽手风琴行才把箭头放在最右端。
- **退出操作保持低调。** 取消、关闭提示、关闭窗口和退出时的丢弃操作使用幽灵样式，不加颜色、快捷键标签或动画提示。Esc 仍可用。
- 主操作要醒目，常见流程通过 1–2 步完成。默认聚焦最可能使用的字段或主操作，Enter 提交，Esc 退出。
- 各元素都须尊重减少动态效果设置。运动效果用 `motion-reduce:`，旋转指示器用仍可表达处理中的静态状态（`LoadingSpinner`），脚本控制的滚动用 `motionSafeScrollBehavior()`。
- 缺数据时提供直接获取数据的操作。短暂结果用 Toast，必须阅读、重试、复制或处理的错误用持久的行内提示。

<a id="cross-platform"></a>

## 跨平台

每项 UI 改动都须适用于 macOS、Linux 和 Windows 上的浅色及深色模式。

- 禁止写死 `e.metaKey`。用 `navigator.userAgent.includes('Mac')` 判断，Mac 选 `metaKey`，其他平台选 `ctrlKey`。菜单快捷键使用 `CmdOrCtrl`。
- Mac 标签显示 `⌘` / `⇧`，其他平台显示 `Ctrl+` / `Shift+`，并与实际绑定一致。
- Mac 上可点击区域须避开红黄绿窗控按钮的留白区（`titlebar-traffic-light-pad`）。
- 加载、焦点及动画在 50–200 ms SSH 延迟下也须正常工作。使用模拟延迟或真实 SSH 验证。

<a id="when-this-guide-is-silent"></a>

## 指南未覆盖的情况

遇到本文未覆盖的 UI 问题时，按以下顺序处理。

1. 在 `src/renderer/src/components/` 查看邻近实现，沿用最相近组件的做法。
2. 在 `src/renderer/src/components/ui/` 查找已实现此模式的基础组件。
3. 若涉及 Design Token，以 `main.css` 为准。使用已有值，或同时为浅色和深色添加新值。
4. 仍无法解决时，先征询用户意见，再设计新方案。
