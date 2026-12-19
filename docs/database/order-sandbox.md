# 订单开发沙箱

入口是[本机账户页](http://127.0.0.1:3000/account)。沙箱使用开发身份和独立本地 PostgreSQL，公开演示不读取这些数据。只用虚构行程和物品，勿输入真实行程、地址、联系方式、证件或银行卡资料。

## 配置与启动

先完成[开发账户配置](private-accounts.md)。沙箱与账户草稿使用同一个开发库，不能使用会重建数据的验证库。保留已有的环境变量，在本机未跟踪的 `.env.local` 设置开关。

```dotenv
CARRYLINK_ORDER_SANDBOX=enabled
CARRYLINK_SANDBOX_PAYMENTS=local
```

拉取代码后按需生成 Prisma 客户端，向本机专用草稿库应用增量迁移。下列命令从仓库根目录执行。数据库已经更新时无需重复迁移。更改环境变量后重启开发服务。

```sh
npm run db:generate
npm run db:drafts:deploy
NEXT_TRACE_SPAN_THRESHOLD_MS=2147483647 npm run dev -- --port 3000
```

设 `CARRYLINK_ORDER_SANDBOX=disabled` 并重启可关闭界面和接口，保留已有测试数据。生产构建与非回环主机始终关闭。

## 用两个账户演练

1. 在两个独立浏览器配置文件中各登录一位测试用户。两个普通标签页共享 Cookie。需要同时看到双方时，请使用独立配置文件。
2. 旅客保存一份未来的虚构行程，例如慕尼黑至上海、可用 3 kg 和 12 L。滚动到「订单沙箱」，点击「将行程加入沙箱」。其他测试者可通过匹配的需求看到路线、日期、剩余容量和行程标识。未选择的草稿保持私有。
3. 寄件人保存一份同方向需求，例如 2 kg 和 8 L，最晚到达日应不早于该行程到达日。点击「搜索匹配行程」。系统比较城市、日期、剩余重量及体积，排除自己的行程。按到达日、出发日和行程标识排序，最多展示 50 条。草稿只有日历日期，沙箱用 UTC 日历日比较。没有验证实际航班时间、可携带性或物品能否装入。
4. 寄件人核对后确认并发起请求。旅客可以查看物品描述、尺寸、路线和期限，无法查看私有区域字段。此时没有订单或容量占用。旅客点击刷新，核对同一份约定并确认。成功后双方可以查看测试订单。刷新读取另一方的新记录。
5. 修改草稿会使旧提议失效。旅客修改行程后要重新加入沙箱。已有承诺的行程不能通过编辑草稿重置容量。已确认订单保留原始快照。沙箱不执行取消、超时释放、退款或放款。
6. 使用下方无资金模拟或显式配置 PayPal Sandbox。实物进度、支付进度和纠纷各自记录，任何付款结果都不会自动完成交接。
7. 演练取件时由寄件人生成一次性码，旅客当面输入。演练送达时由旅客发码、寄件人核销。码仅在签发响应中出现，刷新丢失后可重新签发，原码随即失效。核销后不可重放。不要将码发到聊天中。两步均为测试凭证，未核实真实收件人。
8. 双方可以发送纯文本消息，发起测试争议并补充回复。报告后保留争议状态。没有客服通知、附件、仲裁、赔偿或自动资金处理。

## 本地模拟与 PayPal Sandbox

默认 `local` 模式只创建本地测试记录。寄件人可以模拟失败、重试、成功。此模式没有任何外部支付请求或金额。以下四项由项目负责人自行填写，不要在对话或版本控制里分享凭据。先在 [PayPal 开发者控制台](https://developer.paypal.com/dashboard/applications/sandbox) 选择测试应用，使用测试商家与独立的测试买家。

| 变量 | 本机用途 |
| --- | --- |
| `PAYPAL_SANDBOX_CLIENT_ID` | 测试应用标识 |
| `PAYPAL_SANDBOX_CLIENT_SECRET` | 仅服务端使用的测试密钥 |
| `PAYPAL_SANDBOX_AMOUNT` | 指定测试金额的正十进制字符串，没有默认值、自动换算或舍入 |
| `PAYPAL_SANDBOX_CURRENCY` | [PayPal 支持的币种](https://developer.paypal.com/api/codes/currency/)，使用大写代码 |

仅在准备好对接外部测试服务后改为 `CARRYLINK_SANDBOX_PAYMENTS=paypal` 并重启。缺少任意一项或格式不合法会显示未配置，禁止新建付款。已开始的支付尝试绑定原来的模式和测试金额。不要在同一笔尝试中途更换配置。

寄件人先发起测试支付，再点击获取授权链接。服务端使用 [OAuth](https://developer.paypal.com/api/rest/authentication/) 和 [Orders v2 创建订单](https://developer.paypal.com/api/orders/v2/orders-create/)。在 PayPal Sandbox 确认后回到订单，点击核实支付。服务端主动查询，核对订单、唯一购买单元、尝试标识、金额和币种。只有得到授权才会调用[测试扣款接口](https://developer.paypal.com/api/orders/v2/orders-capture/)，最后重新查询确认。浏览器回跳参数不会改变支付结果。遇到超时保留待核实状态，重查同一笔尝试，创建和扣款各自使用稳定的[幂等请求标识](https://developer.paypal.com/api/rest/reference/idempotency/)。

本次只完成离线契约验证。未使用外部商户测试账户或测试凭据，尚未验证服务商实际回跳、授权和扣款。没有公网 Webhook、异步对账、退款或生产支付配置。

## 自动验收

- `npm run test:paypal` 只使用脚本内注入的响应，不读取本地支付密钥。
- 按[独立 Auth 要求](private-accounts.md#使用官方-supabase-auth-的本机验收)准备可执行文件、PostgreSQL 17 与 Chrome，先停止同一仓库的开发服务。运行 `CARRYLINK_AUTH_BIN=/absolute/path/to/auth npm run test:orders`。脚本新建并清理一次性数据库、三个虚构身份与本机邮件接收器。它不会向托管账户发送邮件或发起 PayPal 请求。
- 详见[架构决定](../decisions/ADR-009-local-order-sandbox.md)、[平台研究](../research/2026-12-17-order-platforms.md)与[验收记录](../progress/2026-12-17-p1-order-sandbox.md)。
