<a id="agentsmd--chat-composer-and-its-neighbours"></a>

# AGENTS.md — 聊天输入区及相邻组件

聊天输入区始终与其他组件一起渲染。修改输入区或其上下方的内容时，必须考虑所有相邻组件：

- 查找栏（会话记录右上角的浮层）
- 跳到最新消息
- Worker 状态区（折叠时的胶囊按钮和展开后的列表）
- 固定的 Task 列表
- 目标横幅
- 提问卡片（显示时会取代输入区，同时隐藏目标横幅）
- 排队中的消息
- 输入区本身（`editor/NativeChatComposerField.tsx`）
- 用量限制卡片（`../usage/NativeChatUsageLimitCard.tsx`），紧贴在输入区或替代它的提问卡片上方（`../pane/dock/native-chat-dock-joined-card.tsx`）

每次改动都要检查：

- 堆叠顺序，确保各行保留 main 分支上的渲染顺序（`../NativeChatStructuredSession.tsx`）。
- 相邻行的间距，确保各行没有重叠或互相遮挡。
- 左右边缘和图标列均对齐。
- 分别检查最窄的 320px，以及 390px 和 720px，两种主题（深色与浅色）都要检查。

改动前后分别渲染相邻组件的 Fixture，并对比结果：

```bash
pnpm fixtures:shot native-chat/composer/ComposerSurroundings --theme both
```

Fixture 为 [`ComposerSurroundings.fixture.tsx`](./ComposerSurroundings.fixture.tsx)。新增相邻组件或改变组件渲染位置时，同步更新 Fixture 和上面的列表。
