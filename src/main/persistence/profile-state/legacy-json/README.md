<a id="legacy-profile-json"></a>

# 旧版配置档案 JSON

SQLite 是唯一可日常写入的配置档案后端。本目录保留 `orca-data.json` 的导入、显式导出和恢复功能。日常运行不读写第二套存储，关闭、更新或维护配置档案时也不会刷新 JSON。

| 代码                                                                  | 用途                                                                                                                                |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `profile-state-legacy-import.ts`                                      | 通过行为已冻结的 Store 规范化旧档案。若主 JSON 无法读取，依次尝试旧的轮换备份。状态发布和密钥保留的提交仍由 SQLite 初始化流程负责。 |
| `profile-state-legacy-backup-path.ts`                                 | 识别旧版的五份 `.bak` 文件，用于导入和检查权威数据源是否缺失。运行期间不再轮换 JSON 备份。                                          |
| `profile-state-authority-exports.ts`                                  | 按显式请求导出一致的 SQLite 快照。                                                                                                  |
| `profile-state-json-acceptance.ts`                                    | 读取导入时和旧版构建中已接受的 JSON 哈希。只有在显式按当前 SQLite 恢复时，才预置接受记录。                                          |
| `profile-state-versioned-export.ts` 和 `profile-state-export-path.ts` | 发布不可修改的恢复导出，并保留最近五份。迁移时的首份恢复导出也会保留。                                                              |
| `profile-state-recovery.ts`                                           | 归档数据库和恢复证据后，还原显式选定的 JSON。下次启动支持 SQLite 的版本时，会将其重新导入 SQLite。                                  |

旧档案可直接升级，无需经过中间版本。复制操作仍可从 JSON 读取源档案。凡是因转移操作或离线设置命令而要修改的档案，都必须先确立 SQLite 为权威数据源。导入后原 JSON 保持原状，可能远早于 SQLite 中的状态。

使用只支持 JSON 的构建前，先关闭 Orca，再通过当前捆绑的 CLI 逐个执行 `orca profile state rollback --latest-json --profile-id <id>`。省略 `--profile-id` 时，命令选用当前活动档案，不修改索引。命令会导出 SQLite 最新已提交的状态，归档当前数据库和恢复资料后，再选定导出的 JSON。请在持有档案的机器上操作，包括 SSH 主机。命令中断时会保留恢复证据。如果数据库已经移走，先用 `orca profile state exports` 检查保留的版本，再用 `--revision` 选定版本重试。应用内更新器拒绝切换到 v1.4.214 之前的发行版，包括固定版本和本地构建。v1.4.214 是首个稳定支持 SQLite 的版本。转换所有配置档案后，才可手动安装只支持 JSON 的构建。较旧但支持 SQLite 的构建仍要求数据库架构兼容。

若旧版构建已经单独修改了 JSON，启动时系统不会在 JSON 与 SQLite 之间擅自选择。`orca profile state rollback --current-json` 选择 JSON 中的改动并归档两份副本，两条分叉的历史各自保留。`--current-sqlite` 继续以 SQLite 为权威数据源，并显式重新发布已接受的 JSON。`--latest-json` 则将 SQLite 状态转换为只支持 JSON 的 Runtime 可读的格式。

持久标记 `profile-state.db.authority` 在首次备份之前就会记录 SQLite 已确立为权威数据源。它能防止 SQLite 缺失时悄悄启用过期 JSON，或创建空档案。只有显式执行 JSON 恢复，并发布所选状态、归档证据后，才会移除该标记。移动或还原档案时应保留完整目录。如果删掉所有能证明 SQLite 曾经存在的资料，就无法判断数据库是否缺失。

只要仍支持旧档案或旧备份，就须保留直接导入、读取旧备份、显式导出和恢复能力。这些能力独立于自动 JSON 快照。SQLite 的启用检查、事务、备份和恢复分发仍位于父目录。档案索引元数据、移动操作的 Journal、缓存、线上协议消息、外部工具设置，以及 SQLite 内的 JSON 文档均为各自独立的格式。
