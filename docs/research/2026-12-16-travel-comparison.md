# 从旅行预订和比价网站看 CarryLink 的个人记录与容量校验

2026-12-16 · Research Architect · [本轮任务与验收记录](../progress/2026-12-16-p0-accounts-capacity.md)

**建议优先验证两件事。** 用户重新登录后只能取回自己的行程和需求草稿。两个人同时争抢同一份余量时，数据库中的预留明细必须与最终重量、体积计数一致。比价网站的经验适合下一阶段的搜索改进。把适用条件和数据更新时间放在候选项旁边，用户才能判断两个行程是否可比。

## 问题与证据边界

[携程帮助中心](https://help.ctrip.com/question?cqid=1040)说明用户可在个人订单列表查看火车票状态。[idealo 德国站的历史设计说明](https://www.idealo.de/magazin/e-commerce/das-beste-shopping-erlebnis-auf-allen-geraeten-idealo-gestaltet-angebotsseite-neu)把可送达性、含运费总价等列为比较维度。两者用来界定产品问题。未查阅其内部实现，也未验证今天的页面与历史说明完全一致。

以下六个独立项目均于 **2026-12-16** 通过项目主页、GitHub 提交元数据及固定版本文件核对。日期为该次查询取得的默认分支提交日期（UTC）。近期的文档提交不能证明项目仍有持续维护、已部署或通过压力测试。仅做静态阅读，未安装或运行外部项目，未复制代码、数据、图片或页面。开源许可分类参考 [OSI 定义](https://opensource.org/osd)与[许可清单](https://opensource.org/licenses)，每个链接指向具体快照。

| 项目及版本 | 提交日期 | 许可证与适用范围 |
| --- | --- | --- |
| [QloApps · 3e218eb](https://github.com/Qloapps/QloApps/commit/3e218eb0c71dcba34b0b9c1e3ea37b27f546ba4f) | 2026-12-15 | 酒店网站及预订系统。核心 [OSL-3.0](https://github.com/Qloapps/QloApps/blob/3e218eb0c71dcba34b0b9c1e3ea37b27f546ba4f/LICENSE.md)，[扩展另有许可](https://github.com/Qloapps/QloApps/blob/3e218eb0c71dcba34b0b9c1e3ea37b27f546ba4f/README.md#L77-L83)。见下方冲突。 |
| [nageoffer/12306 · daf3a27](https://github.com/nageoffer/12306/commit/daf3a2714c00ff263764d23ab10c2eaed2ae842d) | 2026-03-12 | [Apache-2.0](https://github.com/nageoffer/12306/blob/daf3a2714c00ff263764d23ab10c2eaed2ae842d/LICENSE)。[教学项目](https://github.com/nageoffer/12306/blob/daf3a2714c00ff263764d23ab10c2eaed2ae842d/README.md#L1-L22)，没有铁路官方生产实现的证据。 |
| [Lulan · ede6c7f](https://github.com/lulan-sh/lulan/commit/ede6c7ffe36531a4f4d7029b74a168311b11cf86) | 2026-08-20 | [Apache-2.0](https://github.com/lulan-sh/lulan/blob/ede6c7ffe36531a4f4d7029b74a168311b11cf86/LICENSE)。交通预订 API，作者标记为 [1.0 前版本](https://github.com/lulan-sh/lulan/blob/ede6c7ffe36531a4f4d7029b74a168311b11cf86/README.md#L339-L343)，接口可能变化。 |
| [PriceBuddy · 962581f](https://github.com/jez500/pricebuddy/commit/962581f6cccdcbffb02f390486f4bf6ac605f484) | 2026-12-15 | [GPL-3.0](https://github.com/jez500/pricebuddy/blob/962581f6cccdcbffb02f390486f4bf6ac605f484/LICENSE)。[自托管的多店价格跟踪](https://github.com/jez500/pricebuddy/blob/962581f6cccdcbffb02f390486f4bf6ac605f484/README.md#L21-L35)，覆盖用户选定的商品。 |
| [Open Prices · 1.124.0 / 0f58442](https://github.com/openfoodfacts/open-prices/commit/0f58442fd916445cdd59a89f3b51da1d4274de96) | 2026-12-15 | API 代码 [AGPL-3.0](https://github.com/openfoodfacts/open-prices/blob/0f58442fd916445cdd59a89f3b51da1d4274de96/LICENSE)。价格数据[另列 ODbL](https://github.com/openfoodfacts/open-prices/blob/0f58442fd916445cdd59a89f3b51da1d4274de96/docs/guides/data.md#L26-L28)。众包记录有观察日期，无法保证实时库存。 |
| [Heisse Preise · 923cb8a](https://github.com/badlogic/heissepreise/commit/923cb8a3a1c36e398932d1a486937439a4cf442c) | 2026-02-17 | [MIT](https://github.com/badlogic/heissepreise/blob/923cb8a3a1c36e398932d1a486937439a4cf442c/LICENSE)。[奥地利杂货搜索与历史价格](https://github.com/badlogic/heissepreise/blob/923cb8a3a1c36e398932d1a486937439a4cf442c/README.md#L1-L5)，其数据覆盖不能代表中德市场。 |

**许可冲突。** QloApps 的 [HotelBookingDetail 文件头](https://github.com/Qloapps/QloApps/blob/3e218eb0c71dcba34b0b9c1e3ea37b27f546ba4f/modules/hotelreservationsystem/classes/HotelBookingDetail.php#L1-L21)注明 OSL-3.0，同一模块的 [Webkul 协议](https://github.com/Qloapps/QloApps/blob/3e218eb0c71dcba34b0b9c1e3ea37b27f546ba4f/modules/hotelreservationsystem/LICENSE.md#L36-L43)却限制域名及分发。该模块仅按源码可见、授权待澄清处理。下文只引用核心账户控制器。任何实际复用均留给 H6 逐文件评估，代码许可不自动覆盖商家数据或品牌。

## 旅行预订能借鉴什么

1. **把账户与个人记录关联起来。** QloApps [登录后更新客户上下文](https://github.com/Qloapps/QloApps/blob/3e218eb0c71dcba34b0b9c1e3ea37b27f546ba4f/controllers/front/AuthController.php#L298-L325)，[历史列表按当前客户查询](https://github.com/Qloapps/QloApps/blob/3e218eb0c71dcba34b0b9c1e3ea37b27f546ba4f/controllers/front/HistoryController.php#L28-L57)，[详情再次核对归属](https://github.com/Qloapps/QloApps/blob/3e218eb0c71dcba34b0b9c1e3ea37b27f546ba4f/controllers/front/OrderDetailController.php#L50-L60)。CarryLink 应分别验证列表、单条读取和更新。即使知道另一人的草稿 ID，也不能读取其内容。
2. **区分登录入口、账户标识和写入对象。** 12306 教学版将[多种登录名解析至同一账户](https://github.com/nageoffer/12306/blob/daf3a2714c00ff263764d23ab10c2eaed2ae842d/services/user-service/src/main/java/org/opengoofy/index12306/biz/userservice/service/impl/UserLoginServiceImpl.java#L95-L131)，[修改乘车人时同时限定当前用户和记录 ID](https://github.com/nageoffer/12306/blob/daf3a2714c00ff263764d23ab10c2eaed2ae842d/services/user-service/src/main/java/org/opengoofy/index12306/biz/userservice/service/impl/PassengerServiceImpl.java#L131-L151)。CarryLink 可以再加草稿版本条件，避免旧标签页覆盖新编辑。无需引入该项目[按车次和席别分组的多层锁](https://github.com/nageoffer/12306/blob/daf3a2714c00ff263764d23ab10c2eaed2ae842d/services/ticket-service/src/main/java/org/opengoofy/index12306/biz/ticketservice/service/impl/TicketServiceImpl.java#L399-L455)，也不沿用其请求参数日志做法。
3. **搜索时看到余量，提交时重新校验。** Lulan 的[共享库存更新](https://github.com/lulan-sh/lulan/blob/ede6c7ffe36531a4f4d7029b74a168311b11cf86/crates/lulan-engine/src/inventory/store.rs#L809-L837)要求途经区间均有余量，并检查更新行数。其[幂等处理](https://github.com/lulan-sh/lulan/blob/ede6c7ffe36531a4f4d7029b74a168311b11cf86/crates/lulan-api/src/idempotency.rs#L123-L181)区分请求处理中、同键同内容重放和同键异内容冲突。CarryLink 的重量、体积必须同时满足。单次事务回滚、并发冲突重试、用户重复提交是三个不同的测试目标。

## 比价网站能借鉴什么

- **PriceBuddy** 的[个人商品策略](https://github.com/jez500/pricebuddy/blob/962581f6cccdcbffb02f390486f4bf6ac605f484/app/Policies/ProductPolicy.php#L13-L69)逐项检查查看、修改、删除等操作的归属。仅凭这里的集合访问权限无法确认列表过滤。[目标价跟踪逻辑](https://github.com/jez500/pricebuddy/blob/962581f6cccdcbffb02f390486f4bf6ac605f484/app/Services/Insights/ProductInsights.php#L145-L175)遇到多币种就停止比较，[测试](https://github.com/jez500/pricebuddy/blob/962581f6cccdcbffb02f390486f4bf6ac605f484/tests/Unit/Services/Insights/ProductInsightsTest.php#L143-L176)还区分全缺货时的历史展示。CarryLink 可保留历史订单快照，同时让失效行程退出当前候选。未报价与零费用必须分开。
- **Open Prices** 的[筛选器](https://github.com/openfoodfacts/open-prices/blob/0f58442fd916445cdd59a89f3b51da1d4274de96/open_prices/api/prices/filters.py#L113-L153)将商品、地点、币种、日期和凭证拆为独立条件。[组合查询测试](https://github.com/openfoodfacts/open-prices/blob/0f58442fd916445cdd59a89f3b51da1d4274de96/open_prices/api/prices/tests.py#L636-L688)既断言命中的具体记录，也检查缺失、越界和零值。CarryLink 可分别验证出发日期下限与到达期限上限，并检查过滤和排序后的具体行程 ID。
- **Heisse Preise** 将[计量单位及历史日期](https://github.com/badlogic/heissepreise/blob/923cb8a3a1c36e398932d1a486937439a4cf442c/site/model/items.js#L81-L105)、[可用性过滤](https://github.com/badlogic/heissepreise/blob/923cb8a3a1c36e398932d1a486937439a4cf442c/site/views/items-filter.js#L265-L285)和[排序](https://github.com/badlogic/heissepreise/blob/923cb8a3a1c36e398932d1a486937439a4cf442c/site/views/items-list.js#L173-L190)分开。其单位价升序和降序分支所读字段不同，值得用正反向排序对照测试。CarryLink 可按克和立方厘米统一比较，再分别显示公斤和升。两项均满足也不能证明物品尺寸能装入行李。

## 对本轮开发的建议与可复验条件

基线为 `73ce15b` 加已有本地数据库实验。[演示搜索](../../src/mock/marketplace.ts)使用内存记录和固定用户标识，日期按[ADR-006](../decisions/ADR-006-demo-request-context.md)生成。[容量证明](../../src/server/trips/create-capacity-reservation.ts)已在事务内做双维度条件更新并写入预留。下面是建议的验收用例，实测结果由[任务记录](../progress/2026-12-16-p0-accounts-capacity.md)单独登记。

| 范围 | 输入与动作 | 可核对结果 |
| --- | --- | --- |
| P0 · 真实开发账户 | 两个虚构账户分别登录。A 各保存一条行程、需求草稿，刷新、退出再登录。B 从列表、详情和保存入口尝试操作 A 的记录。另测缺失会话和身份服务失败。 | A 可读回两条原记录。B 无法读写，A 的记录无变化。失败时无模拟账户回退。单列真实开发项目和替身测试的结果。 |
| P0 · 旧版本与库隔离 | 两个标签页读取同一版本后分别保存。核对验证库与个人开发库的目标保护。 | 第二次旧版本写入明确冲突，首个版本保留。验证库种子或重置不得指向草稿库。 |
| P0 · 余量争抢 | 独立连接在同一时间窗口竞争同一行程。分别构造仅重量不足、仅体积不足、两者刚好、同一需求重复及预留插入失败。 | 只剩一份且有两个合格请求时恰有一份成功。分别核对成功、失败原因、有效预留行、两项计数及上限。插入失败不留计数增量。缺少数据库时记录跳过。 |
| 后续 · 可比搜索 | 中德两方向分别测日期边界、单项容量不足、同值排序、已暂停及全部失效。对照三语文案、筛选 URL 和结果 ID。 | 条件和排序理由一致，同值有稳定次序，无可用项时提供修改条件的入口。历史快照和私人草稿不进入公共候选。 |

身份验证可依据 [Supabase 的服务端用户查询](https://supabase.com/docs/reference/javascript/auth-getuser)和 [OWASP 的归属限定查询建议](https://cheatsheetseries.owasp.org/cheatsheets/Insecure_Direct_Object_Reference_Prevention_Cheat_Sheet.html)，遵循[开发环境 ADR-008](../decisions/ADR-008-supabase-private-drafts.md)。并发验收参考 Lulan [同时争抢及数据库终态断言](https://github.com/lulan-sh/lulan/blob/ede6c7ffe36531a4f4d7029b74a168311b11cf86/crates/lulan-api/tests/claims_it.rs#L158-L224)，注意该测试在[缺数据库时提前返回](https://github.com/lulan-sh/lulan/blob/ede6c7ffe36531a4f4d7029b74a168311b11cf86/crates/lulan-api/tests/claims_it.rs#L34-L38)。按 [PostgreSQL 17 事务重试说明](https://www.postgresql.org/docs/17/mvcc-serialization-failure-handling.html)和[ADR-007 提案](../decisions/ADR-007-capacity-integrity.md)，可识别的序列化冲突须重跑包括条件判断在内的完整事务，不能把所有唯一性错误一律重试。

**仍需人工决定。** 个人草稿仅限已授权开发环境和虚构数据。中德两个方向的物品准入、身份与数据处理、承诺及释放时点、价格和币种、排序规则、上线范围与第三方复用各有[决策负责人 H1–H6](../architecture/architecture.md#human-decision-gates)。现有 [Figma Make 参考](https://www.figma.com/make/UlMimbPJrGzAYss4ohiJyd/)为历史节点 `0:1`，本调研未取得新账户或草稿页设计。样例网站不能代替设计或运营批准。
