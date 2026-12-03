# 本地化审计

这份文档用于 Orca UI 本地化迁移的前期准备。目标是让覆盖范围可以重复核验。凡检测到面向用户的字符串，都应接入本地化层，或明确列为排除项并写明原因。

获准采用的翻译源架构及分阶段迁移方案见 [`i18n-translation-source.md`](./i18n-translation-source.md)。

<a id="coverage-contract"></a>

## 覆盖范围约定

以下审计范围内的字符串都须有明确归属。

- 渲染进程渲染的 JSX 文本。
- 无障碍和表单属性，例如 `aria-label`、`ariaLabel`、`alt`、`placeholder`、`title`、`label`、`description`、`subtitle` 和 `tooltip`。
- 面向用户的对象元数据，例如设置搜索的 `title`、`description`、`keywords`，以及标签、徽标、辅助文字和提示。
- 面向用户的调用，例如 `toast.success(...)`、`toast.error(...)` 和浏览器的 `alert(...)`、`confirm(...)`、`prompt(...)`。

除非直接显示为 UI 文案，以下内容不视为本地化遗漏。

- 终端输出、Agent 输出、Git 输出、服务商 API 错误和 Shell 命令。
- 文件路径、URL、环境变量、遥测事件名、ID 和协议名。
- 开发日志、内部诊断、测试 Fixture 和快照。
- 需要保持原样的品牌、服务商、模型、命令和产品名称。

<a id="inventory-command"></a>

## 生成清单的命令

生成机器可读的清单。

```sh
node config/scripts/audit-localization-coverage.mjs --json --output tmp/localization-candidates.json
```

生成便于评审的 Markdown 清单。

```sh
node config/scripts/audit-localization-coverage.mjs --markdown --output tmp/localization-candidates.md
```

运行目前维护的覆盖关卡。

```sh
pnpm run verify:localization-coverage
```

增删 `translate(...)` 调用后同步词条键。

```sh
pnpm run sync:localization-catalog
```

同步命令根据每处调用的回退字符串，在 `en.json` 中补齐缺失词条。目标语言目录文件不会被修改，缺失项会继续使用现有的 Runtime 英文回退机制。已有词条的占位符不匹配时，验证会失败，直至本地化 PR 修正或移除该目标词条。

修改 `en.json` 或内联默认值后，重新生成 Runtime 所需的英文子集。

```sh
pnpm run sync:localization-runtime-catalog
```

`src/renderer/src/i18n/en-runtime-required.json` 是渲染进程唯一随包附带的英文目录文件。因为 `translate(key, fallback)` 始终提供默认值，且键缺失时 `en` 会解析该默认值，所以此文件只含默认值无法再现的词条，包括带复数后缀的键、值与内联默认值不同的键，以及没有调用点以字面量默认值引用的键（动态键和动态默认值）。`en.json` 仍供翻译人员使用，也是四份按需加载的目标语言目录文件的输入。子集过时时，`pnpm run verify:localization-runtime-catalog` 会失败。

运行目前维护的源码提取检查，无需再提交一份英文目录文件。

```sh
pnpm run verify:localization-extraction
```

静态提取得到的键如果在 `en.json` 中不存在，或内联默认值的占位符不兼容，提取检查会失败。已有但未引用的英文词条，以及仅措辞变化的回退文案差异，都记录为迁移遗留事项。后续由长期维护的双语翻译源处理，以免建立庞大的处置数据库。翻译是否已经复核、是否陈旧，也交由该翻译源记录，避免长期从 Git 历史推断。

旧版免费端点初始化脚本和整份目录文件修复脚本有意不提供软件包脚本入口。一般的产品开发和本地化工作不得调用可能覆盖整份目标语言目录文件的工具。

覆盖关卡将当前候选项与 `config/localization-coverage-allowlist.json` 对比。已提交的允许清单很短，共 11 个经复核的条目，包括 6 个非英文语言名搜索关键字、4 个产品名搜索关键字，以及 1 个不属于 UI 文案、控制位置的 `label` 属性。新增候选项会导致检查失败，必须在同次改动中本地化，或给出经复核的理由并加入允许清单。

脚本默认扫描主要的 UI 区域 `src/renderer/src`。审计渲染端附近的共享文案时，可通过 `--source-root src` 扩大范围。对渲染端以外的结果要仔细分类，许多内容属于诊断信息或外部工具文本。

<a id="migration-states"></a>

## 迁移状态

每个候选项最终应归入以下一种状态。

- `localized`：组件从语言目录文件读取字符串。
- `excluded`：根据覆盖范围约定，有理由地排除本地化。
- `deferred`：字符串面向用户，排入后续一批 PR。

`deferred` 可用于规划，但无法通过本地化覆盖关卡。

<a id="pr-waves"></a>

## PR 批次

建议按以下顺序迁移。

1. 基础设施、英文目录文件、语言设置及语言选择器。
2. 设置外框、设置搜索元数据和外观。
3. 应用外框、侧边栏、标题栏、状态栏、命令入口，以及全局对话框和提示。
4. Task 页面、源代码管理、托管平台评审和服务商专属 UI。
5. 终端外框、初次使用引导、功能提示、移动端、浏览器和其余次要界面。

<a id="proof-strategy"></a>

## 验证方案

最终关卡应结合三项检查。

1. 扫描覆盖率。所有可本地化候选项均已分类。
2. 目录正确性。现有译文的插值变量与源文一致。缺少目标词条时只报告，不使检查失败。
3. Runtime 覆盖率。伪本地化和真实语言环境冒烟测试中，核心界面没有明显的英文残留或布局裁切。

有歧义的排除项应由子 Agent 或人工复核，覆盖范围以扫描器为准。
