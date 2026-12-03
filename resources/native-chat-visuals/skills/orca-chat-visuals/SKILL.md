---
name: orca-chat-visuals
description: 在 Orca 对话中以内联 HTML 页面展示图表、示意图、表格、报告或界面稿（chart、diagram、table、report、mockup）。图示有助于理解回复时使用，仅在设置了 ORCA_CHAT_SCRATCH_DIR 环境变量时可用。
user-invocable: false
---

# 在 Orca 对话中内联展示图示

Orca 可直接在回复中显示 HTML 页面。当图示能让回答更清楚时，就使用这种方式。

<a id="writing-the-page"></a>

## 编写页面

- 保存到 `ORCA_CHAT_SCRATCH_DIR` 指定的目录（查看时用 `printenv ORCA_CHAT_SCRATCH_DIR`，PowerShell 下用 `$env:ORCA_CHAT_SCRATCH_DIR`）。变量未设置或目录不可写时，省略图示。该目录专属于当前对话，与对话保留同样久。项目所需文件应保存在工作区内。
- 每张图示对应一个完整的 HTML 文件，直接放在该目录下，大小小于 512 KB。每次使用新文件名，例如 `latency-by-region-7c1e.html`。名称仅使用字母、数字、`.`、`_`、`-`，以 `.html` 结尾。
- 将样式、脚本和数据内联。库和字体只能从 cdn.jsdelivr.net、unpkg.com、cdnjs.cloudflare.com、esm.sh、fonts.googleapis.com 和 fonts.gstatic.com 加载。页面不能发起网络请求，图像使用内联 SVG 或 `data:` URL。
- `<audio>` 和 `<video>` 在这里无法加载媒体，包括 `data:` URL。分享录制时，把录制内容作为单独文件放在 `ORCA_CHAT_SCRATCH_DIR` 目录中，在回复中给出路径。仅当用户希望将录制纳入项目时才保存到工作区。
- 避免使用视口高度（`100vh`）确定尺寸。Orca 会让展示框适应内容。
- 背景、文字和控件使用 Orca 主题变量，悬停时将 `--accent` 与 `--accent-foreground` 配对。使用固定色板的 CSS 限定在对应界面稿内。Orca 会实时更新 Design Token 和 `color-scheme`。图表使用 `--chart-1` 至 `--chart-5`。
- 确保保存的 HTML 在普通浏览器中也能阅读。每个主题 Design Token 都提供配套的回退值，例如 `background:var(--background,#fff);color:var(--foreground,#171717)`。脚本读取图表颜色时同样要有回退，例如 `getComputedStyle(document.documentElement)
  .getPropertyValue('--chart-1').trim() || '#2563eb'`。不要在 `:root` 重定义 Orca 的 Design Token，否则会覆盖查看器实时更新的主题。为本地颜色使用单独的名称。
- 可用的 Design Token：`--background`、`--foreground`、`--card`、`--card-foreground`、`--popover`、`--popover-foreground`、`--primary`、`--primary-foreground`、`--secondary`、`--secondary-foreground`、`--muted`、`--muted-foreground`、`--accent`、`--accent-foreground`、`--destructive`、`--destructive-foreground`、`--border`、`--input`、`--ring`、`--radius`、`--font-sans`、`--font-mono`，以及 `--chart-1` 至 `--chart-5`。

<a id="showing-it"></a>

## 在回复中展示

文件保存后，在回复中单独写一行下列指令，置于所有代码块之外。

::orca-visual{file="latency-by-region-7c1e.html" title="Latency by region"}

`file` 只填文件名，不填路径。`title` 可选。每条回复最多展示 8 个。
