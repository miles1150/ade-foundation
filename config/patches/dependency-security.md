# 依赖安全修复

这些临时补丁针对尚无公开修复版的安全公告。一旦上游发布修复版，就用它替换补丁。直接对软件包注册表做审计仍会标记原软件包版本，补丁不会重写版本或隐藏公告。

| 软件包 | 安全公告 | 缓解措施 |
| --- | --- | --- |
| braces 3.0.3 | GHSA-vfj7-8cjw-p6xm | 将花括号、圆括号嵌套以及 AST 递归遍历限制为 128 层。嵌套过深时受控抛出 SyntaxError，避免耗尽调用栈。 |
| sprintf-js 1.1.3 | GHSA-hp3w-g68c-fv3c | 格式化前将数值精度限制在 ECMAScript 规定的范围，覆盖 Node 和浏览器两个入口。 |
| minimatch 9.0.9, 10.2.5, 10.2.6 | GHSA-g3hv-75wg-m249 | 回移 minimatch 11.0.1 的修复。模式数达到 `braceExpandMax` 后停止拆分 `**/..`，超过 1000 个模式时跳过两两去重。 |
| glob 13.0.6 | GHSA-3g3m-2fjr-6pw4 | 回移 glob 14.0.2 的修复。收到中止请求后立即返回。加载未打包的构建版本，以便使用修补后的遍历器和 minimatch。 |
| deepmerge 4.3.1 | GHSA-gcqx-w48m-w2h4 | 将合并的键定义为对象自有的数据属性，避免自有键 `__proto__` 替换结果的原型。 |
| picomatch 2.3.2, 4.0.4–4.0.7 | GHSA-fc5q-39xc-vjpf | 消除单分支通配符 extglob（`+(*)`、`+(*a)`）上多余的外层量词，并限制反复匹配的通配符分支，防止嵌套星号导致卡住。 |

braces 补丁应用于移动端、文档工具和独立审计工具。minimatch 与 glob 补丁应用于安装了受影响版本的所有工作区。minimatch 3.1.5 和 5.1.9 早于存在漏洞的优化器，无须修补。上游修复仅随 minimatch 11 和 glob 14 发布。这两个版本改变了匹配语义，eslint、electron-builder、Vercel 和 Expo 尚未接受这些版本。deepmerge 补丁只用于移动端。桌面端移除未使用的 shadcn 生成器 CLI 后，已不再安装 braces。格式化补丁同时用于桌面端和移动端。移动端先将旧版 sprintf-js 1.0.3 升级到 1.1.3。移动端的补丁文件保留在其独立工作区内，以支持单独构建。

`config/scripts/dependency-security-patches.test.mjs` 验证桌面端已安装的两个格式化入口如何处理过大的数值精度。以 minimatch 模式数量和 glob 读取次数为依据的两个用例已经退役，没有替代用例。保留的测试使用工作区锁文件所安装的软件包，运行时不执行安装，也不访问软件包注册表。移动端仅针对依赖的回归套件也已退役，此处不再提供相应替代用例。常规模式和格式化行为保持原有表现。数量超限的花括号模式现在会明确失败。越界的数值精度会被限制在合法范围内，避免抛出 RangeError。

node-forge、Hono、Markdown-it、Vite、Vitest 和 path-to-regexp 使用已发布的修复版。所有开发依赖均纳入审计。
