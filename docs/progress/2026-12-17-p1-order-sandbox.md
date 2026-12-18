# P1 订单沙箱与双方确认

## 目标与授权

2026-12-17 至 18，项目负责人要求继续完成两条 P1。仅为本地开发沙箱，沿用 [P0](2026-12-16-p0-accounts-capacity.md) 已验收的会话、私有草稿与容量约束。负责人在对话中明确同意“仅显式加入沙箱的虚构行程可搜，寄件人发起并确认，旅客确认后在同一事务生成测试订单、占用容量，之前不占用”。支付选 PayPal Sandbox，并指定“仅准备接口，我之后自行配置测试金额、币种和测试凭据”。其他流程先按无资金方式开发。

验收要求包括数据库查询和最终确认使用同一匹配条件、私有数据隔离、双人同意、不超售、订单独立消息与纠纷、一次性交接凭证、模拟支付及离线 PayPal 接口验证。无生产库、发信、真实收费、公开上线或争议裁决授权。

Implementation Engineer 负责应用、测试与文档，按文件分别负责账户接口与存储、前端沙箱、PayPal 适配器。Research Architect 负责[平台研究](../research/2026-12-17-order-platforms.md)。Reviewer/Historian 只读复审。

## 进度与实现

12 月 18 日恢复工作时，分支 `codex/p1-order-sandbox` 基于 `bd36820`，上次已写研究记录、共享类型和三语文案，尚缺业务服务、界面、数据库迁移、支付适配器与完整验收。保留研究成果，没有重跑此前 P0 全量回归或重新部署公开演示。

- 接入开发账户工作区。旅客显式分享虚构行程版本后，寄件人可用本人需求从 PostgreSQL 搜索，确认后发送提议。旅客独立确认时锁定、重查、记录双方同意、扣减两种余量、生成承诺与测试订单，保存不可变快照。相同请求重试不重复扣量。
- 支付默认本机模拟。PayPal Sandbox 适配器单独准备，未设置测试金额、币种或任何测试应用凭据。请求与回执按尝试标识核对。交接、支付和争议互相独立。双方可以记录两次交接、按订单留言、发起争议和补充回复。
- 依据 [ADR-009](../decisions/ADR-009-local-order-sandbox.md)。借鉴携程的申请与确认分离、Joybuy 的进度和凭证入口，以及 Medusa、Saleor、Spree、pretix、Sharetribe Web Template 的库存重查、事件去重、分角色操作和核验思路。没有采用第三方的资金、责任或退款规则。
- [Figma Make 历史参考](https://www.figma.com/make/UlMimbPJrGzAYss4ohiJyd/) 节点 `0:1`。没有新的订单沙箱设计稿，沿用账户页的品牌、三语表单和响应式卡片。新增沙箱、交接码和争议卡片待设计复核。

## 变更文件

| 范围 | 文件 |
| --- | --- |
| 数据与事务 | `prisma/schema.prisma`、`prisma/seed.ts`、`prisma/migrations/20261218010000_order_sandbox/migration.sql`、`src/server/db/transaction.ts`、`src/server/drafts/repository.ts` |
| 账户、接口与服务 | `src/server/auth/account-http.ts`、`src/app/api/account/{route,sandbox/route}.ts`、`src/server/sandbox/{service,matching,orders,paypal}.ts`、`src/auth/order-sandbox.ts` |
| 界面 | `src/app/(account)/layout.tsx`、`src/app/account/page.tsx`、`src/components/auth/{private-account,order-sandbox}.tsx`、`src/content/{private-copy,order-sandbox-copy}.ts` |
| 配置和验收 | `.env.example`、`next.config.ts`、`package.json`、`scripts/check-account.ts`、`scripts/check-account-supabase.ts`、`scripts/supabase-test/orders.ts`、`scripts/check-sandbox-paypal.ts` |
| 文档 | README、数据库说明及分类、[沙箱配置](../database/order-sandbox.md)、ADR-009、研究与本记录 |

## 验收证据

| 验收 | 结果 |
| --- | --- |
| `npm run db:generate`、`npm run lint`、`npm run typecheck`、`npm run build`、`git diff --check` | 通过。Node 26 运行 tsx 时提示 DEP0205，不影响退出状态。 |
| `CARRYLINK_AUTH_BIN=/absolute/path/to/auth npm run test:orders` | 5 组通过。独立 Auth v2.199.0 向本机 SMTP 投递三个虚构用户的验证码，使用独立 PostgreSQL、真实 Chrome 和 HTTP 请求。默认不分享、跨账户拒绝、改版失效、旅客重复确认及故障回滚均通过。 |
| 同一验收的并发和 SQL 复核 | 同一余量两人竞争、同一需求两趟行程竞争均为一个成功和一个 409。连同初始订单共 3 条承诺和 3 笔订单，容量累计 7125 克及 31500 立方厘米。另插入 51 条排序靠前但余量不足的虚构行程，后续合格行程仍可搜到。 |
| 同一验收的订单操作 | 失败后重试、重复和乱序结果、伪造状态拒绝、重复消息去重、纯文本回显、争议与回复、旧码和跨单拒绝、并发核销仅一次成功、送达及暂停账户清屏通过。 |
| `npm run test:paypal` | 4 组离线测试通过。覆盖配置不全、生产模式、金额及币种不符、外部引用不符、恶意跳转、请求防重、授权核验、超时后重查及无效回执。不调用外部 API。 |
| 三语界面与生产隔离 | 独立模拟响应下 21 次界面操作，320、390、768、1440 像素无横向溢出。临时生产构建显式开启开发开关，账户页仍跳转控制台，沙箱查询、发布、确认和支付均返回 404。 |
| 全新验证库 | `prisma migrate deploy`、`prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script --exit-code` 通过。直接调用 CLI 的首次种子命令未找到本地 tsx，补入 npm 工具路径后重建临时实例，`prisma db seed` 成功，18 张应用表，3 笔虚构订单，0 条测试支付。 |
| 本机开发环境 | 仅在本机独立草稿库运行 `npm run db:drafts:deploy`。迁移数由 4 变为 5，账户映射 3、草稿 2、已分享行程 0、订单 0，数据行数均未变化。未跟踪的本机配置启用无资金沙箱，账户页和登录页返回 200，匿名沙箱请求返回 401 且禁止缓存。 |

## 复审和限制

Reviewer/Historian 发现四项问题，均已修复。订单写入后再按数据库时钟检查日期。当前页面直接清空过期会话，跨标签广播仅作补充。消息与争议输入会拒绝本订单签发过的明码。密码和验证码登录后也可直接看到沙箱。补充了暂停账户、旧码粘贴及跨单回归。

未执行云端支付、真实交接、客服裁决或生产迁移。未公开启用 P1。后续由项目负责人提供测试应用配置、币种和测试金额后，再执行 PayPal Sandbox 的真实测试买家授权与回执联调。仅为开发演练，尚无正式运营所需的收款人核验、退款、取消、占用释放、案件处理权限、通知和留存策略。
