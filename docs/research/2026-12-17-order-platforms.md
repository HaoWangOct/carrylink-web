# CarryLink P1 研究 · 从搜索到交接与纠纷

2026-12-17 · Research Architect · [本轮任务与验收](../progress/2026-12-17-p1-order-sandbox.md) · [上一轮旅行预订与比价研究](2026-12-16-travel-comparison.md)

**建议把订单详情作为双方共同的核对页面。** 最上方说明当前进度、轮到谁、下一步能做什么。下方保留双方确认时的路线、日期、物品和容量，按时间列出操作、交接和消息。支付结果、实物去向及纠纷进度分别呈现。这样，即使付款回执迟到、双方对交接有分歧，用户仍能确定哪些事实已被记录。

## 调研范围与 CarryLink 基线

问题是中德双向携带交易怎样避免误判可用性、重复承诺、付款误报和交接争议。2026-12-17 查阅下列官方页面、仓库快照与测试。没有在这些平台创建订单、运行第三方代码、读取平台内部数据或复制代码和设计。商业平台只据其对外说明描述用户可见行为。内部排序、锁、资金流和风控实现均未知。

本轮开始时的 `bd36820` 基线已有三块能力。[公开演示](../../src/mock/marketplace.ts)在浏览器内筛选候选。[开发账户](../decisions/ADR-008-supabase-private-drafts.md)能保存私有行程和需求。[容量验证](../decisions/ADR-007-capacity-integrity.md)在本地 PostgreSQL 上演练并发预留和回滚。适用范围及上线边界见 [P0 验收记录](../progress/2026-12-16-p0-accounts-capacity.md#首次登录与发布)。下文只为本地交易沙箱提出可测试的设计，实际交付以本轮任务记录为准。

## 用户在成熟平台能看到什么

| 一手资料 | 可核对的公开行为 | 可借鉴点和适用限制 |
| --- | --- | --- |
| [Joybuy 德国站订单状态](https://www.joybuy.de/help/order-status) | 在个人订单中查看未支付、处理、发货、送达、取消等进度，送达后可从跟踪入口查看凭证。 | 从列表可以回到同一订单查看证据。仓库发货、承运商扫描和携带双方当面交接的责任主体不同，不能直接沿用它的取消界限。 |
| [Joybuy 德国站第三方商家订单求助](https://www.joybuy.de/customer-service/Meine%20Bestellungen/buyer-protection) | 可从订单联系卖家，问题未解决时再请求客服协助。提交订单号、问题、期望结果和有关证据，可遮盖无关个人信息。部分安全问题有直接报告渠道。 | 订单沟通与正式提出纠纷应有不同入口。适用对象是符合该计划条件的实体商品订单。不能据此承诺 CarryLink 的买家保障、处理时限或退款。 |
| [携程订房说明](https://pages.ctrip.com/homepage/hotel/hotel.htm)及[订单查询与修改](https://pages.ctrip.com/homepage/hotel/hotel3.htm) | 酒店查询先选城市与入住、离店日期，再比较房型。说明区分提交申请和获得确认，列有按状态及订单号查找记录的方式。 | 可明确标注“已发起，待对方确认”。这两份中文旧版说明无明确现行版本日期，未用作今天的界面或时限依据。 |
| [Trip.com 德国站交易说明](https://de.trip.com/contents/service-guideline/terms.html) | 通用支付说明建议遇到提交异常先核实。机票部分区分付款确认和出票后的预订确认，并区分平台预订号与航空公司预订码。 | 订单号、支付尝试标识和交接凭据各有用途。对尚未核实的结果保留查询入口。航司出票条件不能类推为个人代带的成交条件。 |

## 可核查的开源实现

下表记录访问当日 GitHub 默认分支的提交快照，日期采用 UTC。提交数为仓库页面当时显示的累计值，用于说明项目规模。未据此推断生产交易量、安全性或当前版本的发布质量。

| 仓库及规模线索 | 核对版本 | 许可与取样范围 |
| --- | --- | --- |
| [Medusa](https://github.com/medusajs/medusa) · 11,676 次提交 | [34b0389](https://github.com/medusajs/medusa/commit/34b03895c1dca265b17e331a09851bcd55b6ae39) · 2026-12-16 | [核心 MIT](https://github.com/medusajs/medusa/blob/34b03895c1dca265b17e331a09851bcd55b6ae39/LICENSE)。仅参考购物车和库存流程。[企业版许可](https://github.com/medusajs/medusa/blob/34b03895c1dca265b17e331a09851bcd55b6ae39/ENTERPRISE-LICENSE.md#L40-L54)另列权限、单点登录及审计模块。 |
| [Saleor](https://github.com/saleor/saleor) · 22,739 次提交 | [b53cd68](https://github.com/saleor/saleor/commit/b53cd6818e1bfa31037f27285a248bd89aa1dd06) · 2026-12-15 | [BSD-3-Clause](https://github.com/saleor/saleor/blob/b53cd6818e1bfa31037f27285a248bd89aa1dd06/LICENSE)。商品可用性查询、支付事件及测试。 |
| [Spree](https://github.com/spree/spree) · 31,808 次提交 | [30b4536](https://github.com/spree/spree/commit/30b4536437a182296c08141d2708c9908d481343) · 2026-12-16 | [BSD-3-Clause](https://github.com/spree/spree/blob/30b4536437a182296c08141d2708c9908d481343/LICENSE)。售后申诉、退货模型及相关工作流测试。 |
| [pretix](https://github.com/pretix/pretix) · 15,340 次提交 | [4630ee8](https://github.com/pretix/pretix/commit/4630ee88fc10d7bab5eada6e6e8d65b9a116e96a) · 2026-12-16 | [AGPLv3 及附加条款](https://github.com/pretix/pretix/blob/4630ee88fc10d7bab5eada6e6e8d65b9a116e96a/LICENSE#L1-L28)。票务核验服务及重复提交测试。 |
| [Sharetribe Web Template](https://github.com/sharetribe/web-template) · 11,526 次提交 | [ac0f704](https://github.com/sharetribe/web-template/commit/ac0f704d83193476af4a0a0c470daa6c41133edf) · 2026-12-16 | [Apache-2.0](https://github.com/sharetribe/web-template/blob/ac0f704d83193476af4a0a0c470daa6c41133edf/LICENSE)。网页模板和示例流程。托管平台内部事务实现不在取样范围。 |

容易混淆的版本是 [Sharetribe Go](https://github.com/sharetribe/sharetribe/blob/d4c8c3a0486f88cb56d9452dd8d1bd871a6da0bc/README.md#L1-L11)。维护者称其已停止活跃维护，采用 [Sharetribe Community Public License](https://github.com/sharetribe/sharetribe/blob/d4c8c3a0486f88cb56d9452dd8d1bd871a6da0bc/LICENSE#L1-L15)。本研究将其归为源码可见，未计入表内五个开源样本。

## 从实现到本地验收

### 1. 搜索和匹配

[Saleor 商品过滤器](https://github.com/saleor/saleor/blob/b53cd6818e1bfa31037f27285a248bd89aa1dd06/saleor/graphql/product/filters/product.py#L86-L128)分别表达发布、列表可见、允许购买和库存。[Medusa 结算流程](https://github.com/medusajs/medusa/blob/34b03895c1dca265b17e331a09851bcd55b6ae39/packages/core/core-flows/src/cart/workflows/complete-cart.ts#L355-L412)在获取锁后查询是否已有关联订单。[库存步骤](https://github.com/medusajs/medusa/blob/34b03895c1dca265b17e331a09851bcd55b6ae39/packages/core/core-flows/src/cart/steps/reserve-inventory.ts#L72-L114)记录新建的预留标识，供后续失败时补偿。前者提示搜索需要多项条件，后者提示提交时还应再次校验。

建议私有草稿只在旅客明确选择参与沙箱后才进入候选。先筛方向、起止城市、到达期限、剩余克数和立方厘米，再排序分页。展示命中的具体值，解释空结果，允许保留输入返回修改。起飞日期下限与寄件到达期限分别核对。重量和体积都合格仍无法证明长宽高适配。

**验收建议**　[现有诊断读取](../../src/server/trips/trip-repository.ts)最多取 50 条，再从总量扣除已预留量。若复用于匹配，构造前 50 条容量不足、第 51 条刚好足够的样例，确认可用记录不会在过滤前被截掉。另测反向路线、本人行程、仅体积不足、临界日期和同值排序。用具体候选 ID 及顺序验证。

### 2. 双方确认

[Sharetribe 预订示例](https://github.com/sharetribe/web-template/blob/ac0f704d83193476af4a0a0c470daa6c41133edf/ext/transaction-processes/default-booking/process.edn#L39-L67)为每个操作指定角色及允许的前置状态。示例含支付预授权、服务方接受或拒绝、运营人员代办等特定安排。可借鉴的是“此时谁能做什么”的明确划分。其收款顺序和代办权限不适用于尚未获批的中德携带服务。

**验收建议**　寄件人提交提议时记录行程、需求及版本。旅客查看同一份约定并独立确认。服务端从已核验会话确定角色，重新检查版本和余量。旧版本、自己确认自己的提议、无关账户和两个并发确认都要测试。成功后仅有一份有效承诺和对应容量变化。编辑后续草稿不改写已确认快照。

### 3. 支付沙箱

[Saleor 支付事件处理](https://github.com/saleor/saleor/blob/b53cd6818e1bfa31037f27285a248bd89aa1dd06/saleor/graphql/payment/mutations/transaction/transaction_event_report.py#L396-L436)在事务中锁定交易行，对重复事件返回已有记录，遇到同一事件金额不同则返回错误。对应测试[核对只记录一次](https://github.com/saleor/saleor/blob/b53cd6818e1bfa31037f27285a248bd89aa1dd06/saleor/graphql/payment/tests/mutations/test_transaction_event_report.py#L696-L708)，另测[同一事件内容矛盾](https://github.com/saleor/saleor/blob/b53cd6818e1bfa31037f27285a248bd89aa1dd06/saleor/graphql/payment/tests/mutations/test_transaction_event_report.py#L866-L936)。这些保证在特定事件处理路径上成立，未审计所有支付渠道。

**验收建议**　沙箱全程明确标注模拟支付、无资金移动。每次尝试关联订单及发起人，分别测成功、失败后重试、同一回执重复、旧回执晚到、无关账户提交。支付回执不得自动生成交接证明。仅能证明本地模拟结果时，将真实支付服务商测试环境单列为未验证。未来对接还须按选定服务商核验签名、重复和乱序事件，例如 [Stripe 测试环境](https://docs.stripe.com/testing)及[事件投递说明](https://docs.stripe.com/webhooks)。本调研没有选定支付服务商或费用规则。

### 4. 交接证明

[pretix 核验服务](https://github.com/pretix/pretix/blob/4630ee88fc10d7bab5eada6e6e8d65b9a116e96a/src/pretix/base/services/checkin.py#L1107-L1151)在记录前检查重复操作，写入具体票项、核验类型、时间和设备等信息。[核验测试](https://github.com/pretix/pretix/blob/4630ee88fc10d7bab5eada6e6e8d65b9a116e96a/src/tests/base/test_checkin.py#L345-L379)区分相同请求重试和独立的新操作。该机制能帮助识别重复记录，无法证明物品状态、托管责任或真实收件人身份。

**验收建议**　起点交出和终点收取各自关联订单、阶段、签发人和核验人。交接凭据仅在对应步骤使用，不进入消息、历史明细或日志。测试跨订单、跨阶段、本人自验、重复提交及同时核验。预期一次有效操作只产生一条对应事件。如何认定代收、物品完好、丢损、拒收和最终责任仍由负责人决定。服务端核验可参考 [OWASP 交易授权指南](https://cheatsheetseries.owasp.org/cheatsheets/Transaction_Authorization_Cheat_Sheet.html)。

### 5. 消息和纠纷

[Sharetribe 的订单消息](https://github.com/sharetribe/web-template/blob/ac0f704d83193476af4a0a0c470daa6c41133edf/src/containers/TransactionPage/TransactionPage.duck.js#L679-L698)按交易标识发送。[购买流程](https://github.com/sharetribe/web-template/blob/ac0f704d83193476af4a0a0c470daa6c41133edf/ext/transaction-processes/default-purchase/process.edn#L47-L89)另列交付、确认收货及争议操作。[Spree 的申诉对象](https://github.com/spree/spree/blob/30b4536437a182296c08141d2708c9908d481343/spree/core/app/models/spree/claim.rb#L21-L43)记录订单、理由、发起人及处理阶段，与[退货记录](https://github.com/spree/spree/blob/30b4536437a182296c08141d2708c9908d481343/spree/core/app/models/spree/return.rb#L21-L43)分开。[工作流测试](https://github.com/spree/spree/blob/30b4536437a182296c08141d2708c9908d481343/spree/core/spec/workflows/spree/claims/lifecycle_spec.rb#L19-L93)检查重复索赔、审批前执行及未知处置方式。

**验收建议**　只有参与者能查看本订单沟通，第三人即使持有订单编号也不能读取或写入。普通消息、正式提出问题和补充回复分别记录。测试重复发言请求、跨订单读取、提出纠纷后双方补充说明和刷新恢复。文字中出现“已收到”不触发收货。未批准裁决流程前，保留待处理状态和原有交接记录，不承诺自动退款、放款、赔偿或处理时限。

## 交付与人工决定边界

推荐沿用 Next.js 与 PostgreSQL，通过受限的本地沙箱逐项验证上述用例。直接接入商城框架会引入商品、商家、仓储和退货等额外假设，当前没有更换技术栈的依据。设计沿用 [CarryLink Figma Make](https://www.figma.com/make/UlMimbPJrGzAYss4ohiJyd/) 历史节点 `0:1`。本次未获取交易详情、交接和案件页的新设计稿。

[负责人决策表](../architecture/architecture.md#human-decision-gates)继续适用。中德两个方向的物品、海关和参与资格由 H1 决定。报价、币种、费用、退款和资金处理归 H2。真实身份、地址、消息与证明保存期限归 H3。承诺生效、超时释放、交接责任和纠纷处置归 H4。正式匹配排序、运营人员、服务时限及上线范围归 H5。任何第三方代码复用另按 H6 逐文件评估。所有外部案例仅作为研究证据。
