# 主 RPC 录制

仅供测试基础设施使用。`pilot-scenarios.json` 将逻辑操作和动作绑定到轻量的挂载适配器。适配器按领域分模块，位于 `adapters/`，并注册在 `adapters/mounted-operation-modules.ts` 中。它们用 React 测试渲染器执行所选源码根目录下的真实产品模块，沿用产品的验收和生命周期逻辑。模块加载器用 TypeScript 转译真实源码，并按需解析 Task 的聚合导出，使未使用的原生视图不依赖设备。访问未声明的原生导入会报错。历史元数据函数直接暴露给适配器，函数体无须改写。产品源码使用自动 JSX Runtime，且不导入 React，因此录制也按自动 Runtime 编译 JSX。旧式 `React.createElement` 输出会在首次渲染界面时抛出 `React is not defined`。

传输层复用 `createStableLogicalRpcClient`、由该客户端调用的 `projectMobileRpcRequestParams`、`RpcClientRequestTracker`、`RpcClientStreamRegistry`，以及投递状态未知标记。钩子挂载参考 `use-mobile-native-chat-file-search.test.ts`，物理会话挂载参考 `stable-logical-rpc-client.test.ts`。这两个测试均未导出可复用的挂载工具。

订阅由真实注册表打开。订阅参数、帧路由和线上取消订阅（`buildReadyStreamUnsubscribe`）都使用产品代码。录制器只加线上 ID 和归档负载所用的名称。每个物理会话拥有独立的注册表，与 `DirectRpcClient` 的归属方式一致。因此帧由发起订阅的会话路由。切换以后，发起订阅的会话和当前会话拥有不同的注册表。即将退出的注册表会保留已取消的订阅，等收到 ID 后再取消订阅。流 ID 在两个注册表之间也不重复，因此无法仅从服务端订阅观察它们是否为不同对象。

<a id="mounting-a-screen"></a>

## 挂载界面

`screenMount` 挂载组件，`projectMountedScreen` 读取其渲染结果，包括选用的无行为基础组件、上面的文案和标签。若某个响应导致界面崩溃，则读到的是崩溃信息。渲染抛错由边界捕获并录入，场景仍可观察，不会导致套件本身失败。边界也会将崩溃上报到副作用收集端。这样即使挂载的是钩子，其投影通常只返回钩子自身的值，崩溃也会进入 golden。只要有副作用，就会生成清理检查点，无须适配器主动读取。

界面导入的视图包列在 `native-substitutes/screen-native-substitutes.ts` 中。该表只列已有录制会读取的内容，其他访问一律抛错。每个元素都不执行交互逻辑，只渲染子元素并保留 props 供投影读取，不调用传入的回调、不测量也不导航。因此，列表从不调用 `renderItem`，只能通过 `renderedElementProps` 从传入的数据了解界面原本会绘制什么。

只有出现读取方时才加入对应成员。这是一条有意制定的规则。提前补上成员会把原本需要明确处理的拒绝变成静默替身。没有实际行为的 `InteractionManager` 或 `Alert` 就可能吞掉界面延迟到其后执行的发送操作。该表已精简到录制确实读取的成员。挂载下一个界面时，应把新增成员和读取它的录制一并添加。

<a id="what-a-scenario-declares-about-its-device"></a>

## 场景可以声明的设备数据

场景可为两处设备接口提供数据：`deviceStore` 对应 `@react-native-async-storage/async-storage`，`deviceState.notificationTray` 对应 `expo-notifications`。不声明时，两者仍分别是会抛错的存储和未列出的包，既有录制不受影响，新录制也不会意外访问设备。

读取只返回声明的条目或 `null`。写入不会影响后续读取，否则后续读取可能返回场景未声明的字节，把设备状态重新带入录制。写操作作为副作用录下，可以直接观察。声明保证读取能返回的每个字节都在场景文件中明确可见，golden 则记录产品从中读取了什么。

<a id="scenario-actions"></a>

## 场景动作

```json
{"action":"mount","id":"mount"}
{"action":"query","id":"old-query","args":{"query":"old"}}
{"advance":120}
{"complete":"files.searchPaths#1","params":{"worktree":"id:A","query":"old","limit":16},"reply":{"ok":false,"error":{"code":"method_not_found","message":"Unknown method"}}}
{"bind":"old-inventory","request":"files.list#1","params":{"worktree":"id:A"}}
{"checkpoint":"pending"}
{"action":"select","id":"select-b","args":{"workspace":"B"}}
{"action":"select","id":"reset-a","args":{"workspace":"A"}}
{"complete":"old-inventory","params":{"worktree":"id:A"},"reply":{"ok":true,"result":{"files":[]}}}
{"checkpoint":"stale-completed"}
{"frame":"runtime.clientEvents.subscribe#1","params":null,"reply":{"ok":true,"streaming":true,"result":{"type":"ready","subscriptionId":"sub-1"}}}
```

输入中 `{"$undefined":true}` 表示显式的 undefined，包括自有属性的值为 undefined。缺失属性仍视为缺失。完成步骤会按发送方投影后的参数断言。对同一方法的并发请求，需要逻辑绑定和参数断言，不用随机线上 ID 标识完成。计时器仅在显式推进时走时。每一步执行后，以零时间推进冲刷到期计时器、Promise 后续回调和 React 工作。Date、performance、Math.random、Web Crypto 随机字节及 UUID，以及传输 ID 均确定。一个进程首次等待 `act` 时，React 会自己取一次 Math.random 并记住解析结果。调度器在安装带种子的生成器之前先消耗这一次，使录制无论独立运行还是跟在另一家族之后，都从同一种子值开始。

`frame` 以 `<method>#<n>` 指向承载该帧的订阅负载，编号按方法内出现次数计算，与请求命名相同。它携带完整的宿主响应，并经真实注册表路由。因此同一种步骤可覆盖 `ready`、数据事件、宿主的 `end` 和拒绝，且每一步都通过 `params` 断言订阅参数，延续 `complete` 的契约。结束流需要宿主实际发送的两个响应：先以流式帧发出 `end`，随后由分发器在处理函数返回时发送一元响应，真正关闭流，注册表会把它作为错误通知监听器。此后再到达的流式帧会被接受，但记录不到任何观察结果，因为开启订阅的路径会应答一个它已不持有的 ID。若到达的是非流式帧，则会指出不再匹配的场景。

监听器处理帧时抛错，会作为 `stream-listener-crash` 副作用记录。界面崩溃边界遵循同样规则，脱离主流程的副作用也有未处理拒绝的观察窗口。场景自身的错误会直接失败。订阅负载缺失、参数不匹配和流已关闭都会在调用监听器之前或之后抛出，均不会被捕获。

<a id="recorded-time"></a>

### 录制时间

每条结算结果都包含 `startedAt` 和 `settledAt`，单位是从固定纪元起算的虚拟毫秒。观察因此直接具有时间维度，无须依赖检查点所在位置。凡是产品自己安排的转换，都按实际触发时刻录下。无论增减请求截止时间或搜索防抖时长，都会改变录制的数字。虚拟计时器按排定时刻触发且不合并，精度为毫秒。

检查点自己的时间不写入录制。它恒等于脚本中 `advance` 步骤之和，由场景决定。`run-recording.ts` 在每个检查点断言这一等式，不占用录制字节，一旦偏移会直接失败。

录制时间能覆盖产品主动安排的时间阈值。如果产品要等到别的动作触发时才查询阈值，场景也必须在相应窗口内发起动作，才有可录制的观察。这里唯一的例子是 `use-host-repo-metadata.ts` 中依赖 `Date.now()` 的缓存 TTL，因此 `settings-repo-cache-expiry` 同时在第 59 秒和第 60 秒探测缓存。若省掉前一次探测，20 秒和 60 秒的 TTL 到第 60 秒都已过期，录制结果相同。探测只能限定多小的 TTL 缩减可以发现，无法直接观察到缩减幅度。

<a id="golden-schema"></a>

## Golden 格式

每个文件只保存 `goldenFormatVersion`、`operation`、`family`、`namedDeltas`、值池和去重后的录制。无需另存录制所使用的提交或输入摘要。每次运行录制套件，都会从当前源码树重新推导每份 golden 并比较，因此证据比“能从某个固定提交复现”更强。Git 已经记录了每个字节的来源。

格式第 5 版及以前还保存固定的 `baseline` 提交，以及录制器、挂载适配器和场景的摘要。只有输入发生变化而录制不变时，摘要才会单独造成失败，但这恰恰不提供行为变化信息。固定提交还必须指向录制分支自身，squash 合并后便不可达。每次行为变化都得改写全部 787 个文件头，并在合并后再提 PR 更新 main 的固定提交。第 6 版删除了这些字段。`rpc:diff` 仍能读取旧文件，因此可以真实比较变更两侧。

回放失败时，报告先列出按名称标识的变化字段和检查点列表，再逐项列出不同的（检查点、字段），给出第一个有差异的 JSON 路径和两边解析后的值。若追加型字段在后续检查点反复出现同一变更项，则合并展示。最多展示八组，其余只计数。最后给出重新录制该 golden 的命令。

保持 `mutants/` 在录制驱动程序的依赖图之外。此前记录的 `mutants/mutant-seam.test.ts` 已不在当前源码树中，因此这里没有该套件提供的自动化边界检查。如果变异植入录制路径，录制和回放都会执行变异代码，所有 golden 虽可通过比较，却是在为变异后的代码作证。

适配器需要驱动模块私有的产品导出时，应由其所属模块暴露，见 `settingsMountExposures`，无需经过共享表。唯一共用的暴露项是 `hostClientContextExposure`。五个领域都挂载了从上下文读取客户端的界面，而 `client-context.tsx` 将该上下文保留在模块内部，所以共用同一份字符串。重命名局部变量不会被 `tsc` 察觉。此前记录的 `adapter-seam.test.ts` 已不在当前源码树中，因此这里没有该套件提供的上下文名称、重复暴露和适配器注册检查。

检查点包含有序的发送方调用、序列化后的物理应用负载、动作与请求结算、投影状态和有序的外部副作用。发送方调用、负载和副作用的每条记录写入时，都会打上 `ordinal`，即三份列表共用的单调递增计数位置（`execution/write-ordinal.ts`）。三份列表各自只追加。没有共用序号时，将发送移到设备写入或订阅之前不会改变任何单个列表，golden 也无从察觉。订阅更能说明这个问题，因为它同步发布，请求则先等连接。交换 `use-live-worktree-name.ts` 中的 `client.subscribe` 与第一次 `sendRequest` 后，负载顺序逐字节相同，只有序号变化。

`ordinal` 取代了 `sent`，后者是写入时已发送请求的个数。请求数量只能确定负载和副作用相对于发送的位置，无法确定两者彼此的顺序。因此对于完全不发送请求的家族，原先什么都检测不到。`host-worktree-refresh` 就不发送请求，其 golden 的八个检查点中每个 `sent` 都是 `0`。将该文件开头两次快照读取从 `client.subscribe` 后移到前面，并不会改变任何 golden。共用序号以后，同样的重排会改变该家族的试点 golden。发送方参数有三个位置槽，缺失、undefined 和 null 使用不同的 `$rpc` 标签。包含 `$rpc` 的字面量对象会转义。仅对象键排序，数组和副作用顺序、选项、预算、结算时间和错误均可观察。错误记录类别、消息和 `isRpcDeliveryUnknown`，不含堆栈路径。若抛出的错误带有 `code` 和 `cause`，也会记录前者和递归采集的后者。golden 不记录操作系统，因此可跨系统比较。

<a id="value-pool"></a>

### 值池

格式第 3 版把每个不同的观察**条目**在 `values` 下只存一份，键取条目 JSON 的 SHA-256 前 12 位十六进制字符，计算前按键排序并去掉空白。`goldens/golden-value-pool.ts` 显式声明各字段的去重方式：`sender`、`payloads` 和 `effects` 是值池哈希列表，`settlements` 从动作 ID 映射到值池哈希，`state` 是单个哈希。使用声明以外的容器录制字段时会失败，因此投影变更无法静默改变字段编码。文件继续以易读格式输出。紧凑输出及递归去重嵌套子值都曾测量，最终未采用。

第 2 版按整个字段放入值池。对于只追加的历史，公共前缀在每个检查点都存一次，在矩阵 golden 中每个响应分区也各存一次。按条目入池只改变编码，解析后的 `Recording` 不变，因此版本升级没有改变任何观察值。153 份 golden 的原始总大小从 5.35 MB 降至 2.78 MB。最极端的家族（`hostedReview.create-intent`，包含 12 次请求的链路中有 12 个位置）从 2.0 MB 降至 792 KB。

实际 diff 也随之缩小，与第 2 版笔记的预测相反。例如给 create-intent 链路的第一次 `git.status` 加 `timeoutMs`，每个下游检查点都会再次记录这条早期请求。两个版本都影响 16 个文件，但第 2 版的 diff 为 ±17,100 行、1.03 MB，第 3 版则为 ±3,764 行、0.20 MB。条目变化时，无须重写每个包含它的字段值。

只有已提交文件与本轮 `rpc:record` 会写出的文本完全一致，回放才会通过。遗留文件头的键、过时的值池条目、重排的键或手工编辑均会导致失败，并给出重新录制命令。文本有差异时，`readGolden` 为报告解码文件。它拒绝其他 `goldenFormatVersion`，检查每个值池条目哈希是否等于自身键、是否存在未被引用的条目，随后将哈希解析回原值。文件无法解码时同样失败并给出重新录制命令。报告列出场景、检查点 ID、字段、字段内的 JSON 路径和两边解析后的值，或指出各字段一致、只有文件文本不同。`rpc:diff` 使用较宽松的解码，仍可读取旧格式。

<a id="prelude-checkpoints"></a>

### 前置检查点

生成的变体会声明其差异输入所在的索引。该索引前的步骤与基础场景相同，因此 `hoistPreludeCheckpoints` 只在 `<base>.prelude` 场景录制一次公共检查点，各变体从自身分歧点开始。它断言每个变体在分歧前的前缀与基础场景相同。中断和生命周期调度使用这一机制。仅仅恰好相同的检查点不会合并，因为不同输入达到同一状态本身就是证据。同级调度已去掉共同前缀，保持原状。

`.prelude` 的检查点与从其后开始的变体在同一 golden 中。回放会比较文件内每个检查点，变更前置步骤会让所属 golden 失败。值池不会削弱验证：它按文件独立存储、以内容寻址，因此后续检查点再次引用的前置条目只存一次，但该条目有变更时，所有读取它的检查点中的哈希都会变化。

<a id="owned-family-schedules"></a>

## 由各家族维护的调度

`goldens/family-recordings.test.ts` 执行 `goldens/derived-goldens.ts` 中选定的同级、中断及生命周期调度，通过真实挂载操作覆盖完成顺序、等待中的同级操作和失效的所有者。适配器的失焦动作没有实际效果时，省略失焦变体。

原先按响应位置自动生成的结构矩阵已移除。各调用方的拒绝、畸形响应、传输失败和错误传播快照，不再由此驱动程序验证。保留的试点和时序调度覆盖范围与原矩阵不同。通过后续请求观察缓存，无须读取私有缓存映射。

<a id="commands"></a>

## 命令

```sh
ORCA_BACKGROUND_LAUNCH=1 pnpm --dir mobile test src/test-support/rpc-recording  # replay and compare
pnpm --dir mobile rpc:record                    # re-record every golden from the current tree
pnpm --dir mobile rpc:record <golden-id> ...    # re-record only these (ids as the failure prints)
pnpm --dir mobile rpc:record --prune            # also delete goldens the manifest no longer derives
pnpm --dir mobile rpc:diff [<base>]             # decode what moved against <base> (default: merge base with origin/main)
```

不传基准时，`rpc:diff` 包含分支已经提交的变化。`rpc:diff HEAD` 则只显示未提交的变化。

录制结果是确定的，且没有文件头，所以行为未变时，任何机器都能录出相同字节。可以放心重新录制全部文件，`git diff` 只会显示变化。未传 `--prune` 时，清单不再推导的 golden 会列出并保留在磁盘上。

变异体用于证明能发现缺陷。`mutants/operation-mutations.ts` 为每个适配器家族保存一处基于锚点的源码改动。施加变异后，每个家族的录制都须出现可见状态变化，以证明其 `state()` 投影确实观察到真实操作的输出。锚点必须恰好匹配一处。锚点重复会造成改动只应用一部分却被视为已应用。变异体在内存中替换表达式，再运行同一真实钩子。`runRecordingMutant` 接收变异后的挂载适配器、调度器、Baseline 和可选的观察投影，返回 `{verdict: "killed" | "survived", recording}`。每项测试都要求变异恰好应用一次，而且确实改变可见状态，才算检出变异。

b1、b2 和 b3 种子来自一次未合并的重构（`bcba08b3e4`，从未进入 main）引入的回归。将 `RPC_FOUNDATION_REFERENCE_ROOT` 指向归档的 `bcba08b3e4` 源码树，可对照真实缺陷验证三个 B 组种子变异。不会修改参考检出。每个种子都固定了归档源码树的可见状态，因此以后重构这些文件时，仅凭结果与 main 不同无法通过。b1/b2/b3 的归档树验证**尚未在 CI 证实**，因为 CI 不设置 `RPC_FOUNDATION_REFERENCE_ROOT`。这三项检查仍须显式启用，内存变异检查则会在 CI 运行。其他家族没有定义参考状态，因此没有注册归档树检查。

<a id="what-this-oracle-does-and-does-not-see"></a>

## 录制判定器的覆盖范围

`pnpm --dir mobile test` 内会逐一回放清单场景，与已提交的 golden 比较，有任何差异即失败。场景数和文件数分别用 `python3 -c "import json;print(len(json.load(open('mobile/rpc-foundation/pilot-scenarios.json'))['scenarios']))"` 和 `find mobile/rpc-foundation/goldens -type f | wc -l` 统计。下文引用的数量分别对应其所述改动当时的测量。对于重构，本套件能判断改写后的调用点是否产生与基准分支一致的发送方调用、结算、状态和副作用。PR 没有改动任何 golden，就表明这些观察结果一致。

<a id="recorded-requests-against-the-hosts-params-contract"></a>

### 录制请求与宿主参数契约

golden 使用脚本指定宿主响应，因此回放可能为真实宿主会拒绝的请求录到成功结果。此前记录的 `recorded-request-params.test.ts` 已不在当前源码树中，整个语料集不再由该套件检查宿主参数。录制也不会拿脚本指定的响应与真实宿主结果比对。以下是早期检查的历史发现。

该检查合入时发现了 12 个会被宿主拒绝的请求，全部源于虚构的 Fixture 值：无效的 Git 对象 ID、缺少 APNs 环境的 iOS 推送令牌、被当作 GitHub 预设传入的 Linear 筛选条件，以及以字符串传入的 GitLab 项目引用。仍须阅读实际 diff，以下五项实测结果表明了它的边界。

- **未能发现拒绝检查顺序变化。** 在 `mobile-new-tab-agent-loader.ts` 中调换设置和同级操作的拒绝检查，除 `probe-new-tab-both-refused` 外所有 golden 都能通过。真实源码上应用重排后，84 个测试只失败 1 个，即该探测。加入探测前，所有“拒绝”场景都在**第一个**请求遇到拒绝，所有关联失败调度都在传输层被拒，尚未到达两处检查。此类问题是人工审查 #20499 时发现的。
- **没记录刷新时的数据丢失。** 加入探测前，没有 golden 记录**刷新**被拒后状态，因此“界面保留数据还是清空”没有记录。这是观察缺口，实际检测能力要按变异结果判断。在 `use-new-workspace-runtime-context.ts` 中发布未获接受的读结果，既会被已有数据后的拒绝探测抓到，也会被 `matrix-settings.workspace-context` 抓到，因为冷启动时的拒绝会用 `null` 覆盖原先非空的初值。应按录到的行为说明覆盖范围。
- **矩阵跳过的请求不受验证。** 驱动的请求来自硬编码的前缀列表时，将 `readMobileHostedReviewGitStatus` 的 `interpret` 移进请求链会把传输拒绝变成 `{ok: false}`，而不是继续向上传播，却能通过全部 163 个测试。原因是没有场景为该家族拒绝 `git.status`。逐一驱动脚本定义的响应后，有五个矩阵 golden 检出这个变异。生成器如果能悄悄跳过某个家族，结果将无法说明该家族是否实际被覆盖。
- **未能发现不发帧的流关闭遗漏。** 删除 `mobile-notifications.ts` 清理中的 `unsubscribeStream()`，也就是本地关闭操作，保留旁边的 `notifications.unsubscribe` RPC，全部 810 个测试仍能通过。当时 `rpc-client-stream-registry.ts` 中两个取消订阅构造器都不认识 `notifications.subscribe`，关闭该流不会向线上写数据。变异泄漏了一条活跃订阅记录，直到切换时重放才显露。`notifications-desktop-stream-closed` 先停止流，再执行切换，泄漏由此表现为第二条 `notifications.subscribe` 负载。这相当于每个缺少构造器的方法都要手写一个场景，但没有机制强制执行。下文的销毁观察覆盖了这类问题：同一变异后来会使七个 golden 失败。对能生成取消订阅负载的方法，如 `nativeChat.subscribe` 和 `runtime.clientEvents.subscribe`，卸载时的此类负载也固定在 golden 中。
- **场景未声明空值时，无法发现空值防护被删除。** 每个会话录制都给发送操作所依赖的字段赋了值，包括已测量的视口、设备令牌、能成功完成的标签页加载。因此，删除 `use-mobile-session-terminal-stream-display.ts` 中的 `viewportRef.current &&`、删除其旁边设备令牌的条件，或删除 `use-mobile-session-startup.ts` 中 `ensureSessionTabs()` 的 `.catch(() => null)`，都能通过整个套件。修复方式是由场景明确声明这些字段为空。适配器把值固定为常量时，场景无法将其置空，读取空值的分支只能在常量改为场景参数之后触达。场景还可以声明桩应在产品等待处拒绝响应。这个声明并未改写产品行为，而是让作用域回调被拒的路径可达。

  终端创建家族从另一侧说明了同样的问题，并留下三处缺口。适配器把活动标签页固定为 Fixture，场景无法触及省略 `afterTabId` 的分支，用 `null` 代替省略也能通过。它只转发提示词和两个 toast，舍弃了其他启动选项，因此交换宿主读取的 `command` 和 `agentPrompt` 依旧能通过，因为两项从未上过线。还没有场景点击两次，因此删除进行中防护也能通过。适配器自行补的值不是场景可控的参数，golden 的覆盖取决于适配器实际转发的内容。

此前记录的 `mutants/probe-hole-witness.test.ts` 已不在当前源码树中，当前没有该套件提供的缺口与修复成对检查。以上变异测量是历史发现。

仍未覆盖的内容包括：由基于计数的传输入口清单负责的内容（哪些文件会访问 `sendRequest` 以及频次）、原生存储、传输层偏差，以及下文“已知未覆盖项”中的变异。

订阅覆盖需要场景驱动真实使用方。清单已包含通知、实时 Worktree 名称、原生聊天和宿主 Worktree 刷新。结构化会话记录、结构化状态和会话标签页流仍需场景。账号流需要原生 UI 或多宿主支持。终端和浏览器的流则需要录制器无法模拟的设备副作用。此前记录的 `rpc-client-ready-stream-release.test.ts` 已不在当前源码树中，因此没有该套件提供的 `ready` 前后释放检查。

帧处理逻辑与方法无关，决定某处能否录制的是实际使用方。十处订阅点都没有录制失焦行为，因为 `useFocusEffect` 被替换为 `useEffect`。页面的焦点清理会在卸载时录入，只有失焦才会触发的取消订阅则录不到。驱动焦点需要替身，目前没有录制使用这样的替身。八个探测中，有三个固定了行为，但没有证明能检出变异：新标签页中混合传输拒绝和宿主拒绝的两种顺序，以及继续会话元数据的刷新拒绝。这三项只记录已观察到的行为。`settings.resume-metadata` 将状态投影为 `{}`，因此其探测仅观察发送方调用和结算。

<a id="recorded-finding-a-refused-refresh-is-not-handled-the-same-way-twice"></a>

### 录制发现：各调用点处理刷新拒绝的方式不同

四个“已有数据后被拒”的探测记录了 `settings.get` 在一次读取成功后拒绝**刷新**。Task 水合通过 `settingsRead` 读取，工作区上下文、继续会话元数据和仓库元数据通过 `optionalSettingsRead` 读取。选用哪种读取器不影响这些探测的录制结果。两者的接受判定相同，只有读取 null 结果时才有差异，而拒绝不会到达读取器。三个调用点保留已有数据。`use-mobile-tasks-runtime-hydration.tsx` 会发布 `{}`，所以被拒绝的刷新会清空 Runtime Task 设置。`settings-task-hydration-refuse-after-data.json` 保留了这一观察。如果要改变行为，需要单独修改产品代码并重新录制。

<a id="working-with-the-recordings"></a>

### 如何使用录制

- **重构**：运行套件。golden 没有变化即证明观察行为一致。若有变化，失败信息会指出 golden、检查点、字段和路径，重录后 `rpc:diff` 也显示同样的信息。
- **改变行为**：修改产品、运行套件、阅读每条失败信息，再执行 `pnpm --dir mobile rpc:record` 并提交。PR 差异正好包含录制行为发生变化的 golden，应在 PR 中说明原因。合并后无须补做。
- **新增场景**：将其加入 `pilot-scenarios.json`。套件会失败并列出每个缺失的 golden 及录制命令。运行命令并提交新文件。
- **修改录制器**：重新录制。差异准确反映录制器观察到的变化。没有差异时无须提交 golden。
- **评审**：查看 Mobile Checks 任务摘要中的 “RPC recording changes”，即 `rpc:diff` 相对基准的结果。每个改动文件对应一处已录行为的变化。
- **Golden 合并冲突**：golden 是派生文件，不能手动合并。从传入的引用取文件，勿从 `HEAD` 取。例如 `git checkout origin/main -- mobile/rpc-foundation/goldens`。合并完产品代码和场景后，运行 `rpc:record`，再运行 `rpc:diff origin/main`，确认只列出当前分支原本打算引入的变化，避免重新录制把合并引入的回归也固化下来。
- **main 检查变红**：`Mobile tests on main` 会在每次合并后回放整个移动套件。两个 PR 可能各自对各自基准通过，却在都合入后不一致。失败信息会指出各 golden 及其命令，最后合并的人应提交后续改动重新录制。

桌面端 PR 也可能改变 golden，因为录制会导入 `src/shared` 中数百个模块。凡涉及 `src/shared/**` 或根目录锁文件的 PR 都会跑 Mobile Checks，即使没有修改 `mobile/`。

订阅场景用 `<method>#<n>` 按方法内出现次数命名负载，每个 `frame` 步骤也引用该名称。如果变更将订阅移到同一方法的另一次发送之后，编号会变化，场景无法再解析原来的名字，并明确报错 `Missing subscription payload`。订阅场景不再匹配时，先检查此处。

如果调用点在 `mutants/operation-mutations.ts` 中有变异锚点，重写后可能使锚点匹配不到任何位置。应在新位置重新锚定同一缺陷。#20499 曾因此破坏五个锚点，之后均找到了对应的新位置。

`live-probe/` 提供配套的 Runtime 探针。`mock-desktop-settings-reply-modes.patch` 让 Mock 桌面服务器对 `settings.get` 返回拒绝、`method_not_found`、null 或缺失的结果、缺失的设置，或保持沉默。`settings-get-reply-probe.mts` 通过迁移后的接受判定层驱动真实套接字。该补丁会修改产品源码树，因此只允许按需启用，套件从不应用它。

<a id="known-open-holes"></a>

## 已知未覆盖项

下面每一项都是任何 golden 都无法检出的变异，已通过修改产品源码并重新推导整套录制确认。现有适配器均无法触达这些行为，要补上缺口，需要扩展适配器能力，或增加会读取该判定的调用点。迁移这些调用点时，不应假定录制会发现变化。以下列表本身即为清单，无须再维护手写计数。

- **`use-host-repo-metadata.ts` 的跨模块缓存写入。** 删除 `setCachedRepos(...)` 仍可通过。`workspace.repositories` 现会挂载 `useNewWorkspaceRepositories`。此钩子读取缓存，使工作区创建界面无须等待即可打开。但目前没有一份录制在同一次挂载中运行元数据拉取和该使用方，所以观察不到写入。需要一份同时运行两者的录制。
- **`use-pr-bot-author-overrides.ts` 的客户端身份防护。** 强制让 `sourceClientRef.current !== client` 为 `false` 仍可通过。适配器在闭包中固定一个客户端对象，`reset` 只修改刷新键，`cutover` 迁移的也是同一个稳定的逻辑客户端，而重新挂载会丢弃旧钩子状态。要补上缺口，需要在同一次挂载中更换客户端。
- **`mobile-session-write-operations.ts` 的显示模式响应验收。** 将 `terminalDisplayModeSet` 的 `success-result-or-skip` 换成 `require-result-or-throw-message`，到达此处的 15 个 golden 均不变。这来自调用点的行为：切换操作不读取判定，其自身的 `catch` 也会吞掉抛错，所以观察不到验收差异。第一个读取判定的调用方将补上这处缺口。该位置的 golden 仍记录方法、参数和一对视口值。
- **`use-mobile-session-startup.ts` 已挂接终端的防护。** 从会话创建后的 1800 ms 计时器中移除 `if (activeHandleRef.current) { return }` 仍可通过。启动适配器拥有该引用，场景在挂载与计时器触发之间无法写入，所以无法复现等候期间已挂接终端的情况。产品中会发生这种情况，变异后会向已经存活的会话发送第二次 `worktree.activate`。需要让适配器可在场景进行中挂接终端。

原设置分片的覆盖表 `settings-recording-coverage.json` 列出了八个宿主 RPC 调用方。根据 Coordinator 指示，设备偏好条目不在范围内。清单后续新增条目需要新场景，并在相应录制合入后才算受覆盖。此运行器不验证原生存储或传输层偏差。

<a id="salvaged-reads"></a>

## 容错读取

带校验的读取器允许局部解析失败。`salvagingArray` 会丢弃无法解析的元素，剩余响应继续有效。`salvagedOptional` 会丢弃存在但格式错误的可选成员，剩余内容仍视为兼容。`collectSalvageDrops` 统计两类丢弃项，并为每个解码响应列出相应的路径。产品代码没有读取此结果，因此过去包括此录制在内，没有地方能观察响应丢了哪些行。

现在录制器会读取该结果。`module-mounting/salvage-observation.ts` 封装挂载模块的 `classifyRpcReply`。所有带校验的读取都经过这一位置，且只有这里知道丢弃项属于哪个操作。非空报告记录为 `reply-salvage` 副作用，包含操作、方法、解码出的变体、被丢弃的路径和数量。报告原本就在生成，只是随即丢弃，产品源码无须改动。

收窄元素或成员的结构定义，导致已录制的行无法再解析时，golden 会变化，即使下游没有读取该行。此前记录的 `salvage-observation.test.ts` 已不在当前源码树中，因此这里没有该套件提供的独立畸形行或可选成员观察检查。

<a id="the-cleanup-checkpoint"></a>

## 清理检查点

销毁操作也在录制路径上执行，不能只在 `finally` 里运行。每个检查点都会克隆副作用数组。过去，由 `dispose()`、传输层销毁或最后的 `scheduler.flush()` 产生的拒绝或状态写入，会在录制建成后出现，因此进不了 golden。卸载泄漏正是此判定器要捕获的问题之一。

销毁期间只要观察到内容，就生成 ID 为 `cleanup` 的检查点。`state` 在 dispose 之前读取，因为操作随后就已不存在。

当前有五个 golden 带这种检查点，共覆盖六个原先丢掉了有效观察的场景。涉及的字段有 `projectRowDetailError`、`projectMutating`、`hostLabelById`、`hostPlatform`、`workspaceAgent`、`workspaceAgentOverridden`、`creatingKey`、`selectedAgent`、`agentOverridden` 和 `error`。场景若不再泄漏，其检查点会消失，并在 golden diff 中显示。

<a id="streams-still-registered-at-teardown"></a>

### 销毁时仍注册的流

产品自身的清理完成并冲刷到期工作之后、传输层销毁注册表之前，销毁流程还会查询每个会话的 `RpcClientStreamRegistry` 中仍保留哪些流。非空结果记录为 `streams-registered-at-teardown` 副作用。每项包含流的方法、打开流所用的订阅负载，以及注册表是否已标记它取消。直接读取注册表自己的映射，避免从录制器见到的订阅和帧中重建镜像。这里要发现的正是产品以为已关闭、注册表却仍持有的泄漏，使用镜像会复制产品自己的记账结果。

读取前冲刷到期工作是契约的一部分。清理若用已到期的 0 ms 计时器关闭流，`dispose()` 返回时计时器尚未执行。如果先读注册表，延迟关闭的流与从未关闭的流在录制中逐字节相同。

只观察通信数据不足以发现这类问题。只有方法具有取消订阅构造器时，关闭流才会写出帧。在传输层接手释放之前，`notifications.subscribe` 没有该构造器。原先删除清理中的 `unsubscribeStream()`，只会使为它专门编写的切换场景失败。加入这一观察后，失败的 golden 增至七个，因此下一个缺少构造器的方法无须另写专用场景。

空集合不记录。尚未收到 `ready` 响应的订阅没有可供取消订阅的 `subscriptionId`，`disposeServerSubscription` 会将其标记为已取消并保留到 ID 到达。产品清理从未运行时，会记录 `cancelled: false`。先冲刷再读取，因此清理若将关闭委托给已经到期的计时器，就不会留下记录。`flush()` 只执行当前虚拟时间已到期的工作，此后才到期的计时器仍未关闭流，读取时流依然注册，也就同样录为 `cancelled: false`。
