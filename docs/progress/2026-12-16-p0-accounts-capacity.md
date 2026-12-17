# CarryLink P0 · 并发容量与个人草稿

最新进度见[首次登录与发布](#首次登录与发布)。前文的待办和授权范围描述各阶段完成时的状态。

## Task goal

2026-12-16。项目负责人要求独立验证数据库、并发容量控制与一致性，接入真实账户并持久化个人行程和需求，同时调研开源旅行和比价网站。用户在本次对话明确选择 Supabase Auth 开发项目、安装官方 SDK 并由本人提供配置。使用虚构测试数据，不操作生产库，不上线。

分支 `codex/p0-accounts-capacity` 基于 main `73ce15b`，沿用工作区已有的未提交 PostgreSQL 基础。Implementation Engineer 独占应用、测试、迁移、ADR 及本记录。Research Architect 仅写独立调研文档。Reviewer/Historian 只读复审。

验收包括全新本地库重复部署与种子、真实并发争抢和回滚核对、服务端验证身份、两类本人草稿刷新及重新登录可读、跨账户访问拒绝、旧版本写入拒绝、公开演示不受影响。

## Implementation summary

- 数据库 P0 已完成本地独立验证。在全新 PostgreSQL 17.11 实例中分别建立一次性验证库、个人草稿库和账户测试库。服务端、命令行和种子均有目标限制。草稿库与验证库名称互斥。
- 容量事务在串行化隔离下检查当前匹配及版本、重量和体积。仅对可重试的事务冲突重试整笔操作，最多五次。预留写入后用数据库时钟检查实际存储的有效期，失败整笔回滚。新增复合外键防止容量、行程、匹配及需求错配。独立 SQL 巡检核对明细、计数、关联订单及参与方。
- 账户 P0 完成开发实现、本地契约与官方独立 Auth 服务验收，托管项目待联调。启用开发模式后可从导航进入 `/account`，使用 Supabase 邮箱注册、验证码确认、密码登录、会话续期及本机退出。服务端调用 getUser 验证身份，按签发方和主体标识映射用户。个人行程和需求以日期、克、立方厘米、毫米保存。列表和更新按本人限定，拒绝旧版本和跨账户编辑，同一编辑窗口的重试不会再次插入。退出开始时各标签页隐藏私有内容，失败后可重试。
- [开源调研](../research/2026-12-16-travel-comparison.md)覆盖 QloApps、12306 教学项目、Lulan、PriceBuddy、Open Prices、Heisse Preise。落地了按所有者限制操作、真实并发争抢后清点库存、组合筛选核对具体 ID、分开校验重量和体积。没有复制第三方代码、抓取价格或引入交易规则。

## Files changed

本次在已有未提交数据库工作之上迭代，原来的 Compose、初始迁移及历史文件保留。

| 范围 | 文件 |
| --- | --- |
| 入口与依赖 | `.env.example`、`README.md`、`package.json`、`package-lock.json`、`prisma.drafts.config.ts` |
| 数据模型 | `prisma/schema.prisma`、`prisma/seed.ts`、`prisma/migrations/migration_lock.toml`、`20261216010000_reservation_integrity/migration.sql`、`20261216020000_private_listing_drafts/migration.sql` |
| 数据访问 | `scripts/database-target.ts`、`src/server/db/{client,transaction}.ts`、`src/server/trips/create-capacity-reservation.ts`、`src/app/database-trips/page.tsx` |
| 身份及草稿 | `src/server/auth/{mode,adapter,supabase}.ts`、`src/app/api/account/route.ts`、`src/auth/drafts.ts`、`src/server/drafts/repository.ts` |
| 界面 | `src/app/{layout,(account)/layout,account/page}.tsx`、`src/components/navigation.tsx`、`src/components/auth/{demo-mode,private-account,draft-editor}.tsx`、`src/content/private-copy.ts` |
| 测试 | `scripts/{check-database,check-database-corrections,check-concurrency,check-account}.ts` |
| 记录 | `docs/database/{README,schema,local-development,indexing,data-classification,private-accounts}.md`、ADR-007/008、开源调研及本记录 |

## Tests

以下检查于 2026-12-16 在本地执行，仅用虚构资料。数据库客户端使用单独的受保护环境配置。测试完成后停止专用 PostgreSQL、Next 和身份模拟服务。

| 命令或检查 | 结果 |
| --- | --- |
| `npm run db:generate`、`node_modules/.bin/prisma validate` | 通过 |
| `npm run db:migrate:deploy`、`npm run db:drafts:deploy` | 新库各应用四份迁移，重复执行无待迁移项 |
| `node_modules/.bin/prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script --exit-code` | 最终无差异 |
| `npm run db:seed`、`npm run db:check:corrections` | 重建、日期、报价约束、危险目标拒绝通过。仅测试非法目标的 reset 拒绝，未执行有效 reset |
| `npm run db:check` | 指定约束错误、主键冲突回滚、余量、六组组合查询具体 ID 与顺序均通过 |
| `npm run db:check:concurrency` | 最终版连续三轮通过，补充查询测试后再次通过。以 pg_stat_activity 断言所有写者同时在等待锁 |
| `npm run test:account` | Next dev、官方 SDK、真实 Chrome 和独立 PG 数据库通过。仅上游 Auth 为回环 HTTP 模拟。覆盖注册确认、口令错误、重载与新浏览器登录、过期续期、草稿、并发编辑、重试去重、双账户隔离、暂停用户、会话撤销、多标签页断网退出和三语窄屏 |
| `node scripts/check-auth-server.mjs`、`npm run lint`、`npm run typecheck`、`npm run build`、`git diff --check` | 通过。Node 26.8 下 tsx 提示 DEP0205，不影响退出状态 |
| `BASE_URL=http://127.0.0.1:3361 npm run test:browser`、同一 BASE_URL 下 `node scripts/check-corrections.mjs` | 正式构建中分别 7 组和 8 组通过。即使显式指定 supabase 模式并开启数据库演示开关，私有 API 和数据库页仍返回 404，账户页 307 转到控制台 |
| `BASE_URL=http://127.0.0.1:3362 node scripts/check-auth.mjs` | 显式开启本机 demo 的正式构建 6 组通过，包括 60 秒重新发送倒计时。未设置可选 UNAVAILABLE_BASE_URL，另测专用关闭状态 |
| 独立开发服务与 Chrome，端口 3363 | 缺少 Supabase 配置时两个账户接口均返回 503，不出现凭证输入框。服务端上海至柏林查询返回 1 条可用 5 kg 的行程，错误日期不返回行程 |

### 并发复验结果

| 条件 | 同时请求 | 成功 | 拒绝 |
| --- | ---: | ---: | ---: |
| 仅重量限制 | 6 | 1 | 5 |
| 仅体积限制 | 6 | 1 | 5 |
| 两笔刚好用满 | 2 | 2 | 0 |
| 同一匹配重复提交 | 2 | 1 | 1 |
| 同一需求争抢两趟行程 | 2 | 1 | 1 |

另验无效时间、匹配过期、等待锁期间过期、旧版本、关闭容量及两个复合外键。每轮后核对有效明细和计数，账户测试库清理后用户、草稿均为 0。验证库保留 5 位虚构用户、3 条行程、6 条需求、3 条预留及 3 笔订单。

### 发现及修复

- 早期迁移差异检查发现 Prisma 关系和 SQL 不一致，调整新迁移和模型后在全新库重跑。初版并发脚本的 Promise 类型错误已修复。
- 首次竞争意外报已过期。应用和数据库直接读时一致，但适配器将时刻读快了 8 小时。种子和服务连接固定 UTC，独立 pg 读取落库时刻验证，并在写入后判断过期。
- 首次账户脚本在路由切换完成前填入了上一个表单，增加等待目标路径。关闭模式下原有布局吞掉账户页跳转，将该页移至独立路由，并重跑生成器消除开发缓存里的旧路径。
- 多标签页退出、语言重置和重复创建问题见下方复审。本次未向外部服务发送注册邮件，未创建付费资源。

## Decisions

- 2026-12-16 项目所有者在本次对话明确选择“使用 Supabase Auth 开发项目，安装官方 SDK 并由我提供项目配置”。该授权仅覆盖开发功能及虚构测试资料。[ADR-008](../decisions/ADR-008-supabase-private-drafts.md)记录其与原 [ADR-003](../decisions/ADR-003-account-onboarding.md) 的关系。数据暂存独立本地 PostgreSQL，保留公开演示独立性。
- [ADR-007](../decisions/ADR-007-capacity-integrity.md)记录本地容量完整性方案。沿用 [ADR-004](../decisions/ADR-004-local-postgresql-foundation.md) 的验证库隔离。未更改发布、匹配、额度释放、收费、身份审核或订单生命周期。
- [Figma Make 历史参考](https://www.figma.com/make/UlMimbPJrGzAYss4ohiJyd/) 节点 `0:1`。没有独立个人草稿或 Supabase 认证页设计稿。开发界面沿用原品牌、表单、路线选择和三语组件，新增私有草稿双栏列表、移动端单栏及开发提示，待设计复核。

## Known limitations

未获得托管 Supabase 开发项目配置，托管项目登录、外部邮件及托管会话仍待验证。官方独立 Auth 服务的本机验证见文末。退出请求未送达时，已打开页面会隐藏草稿，服务端会话仍可能有效，需重试。创建防重仅适用于相同的创建标识。数据库测试证明了指定场景的正确性，无法据此估算生产吞吐。已关联订单执行一致性巡检，尚无覆盖全部订单相关性的数据库强制约束。未实现自动释放过期占位。H1–H5 生产决策仍待负责人批准。未操作生产库、推送、合并或部署此次 P0 改动。

## Next steps

1. 按[开发账户配置说明](../database/private-accounts.md)接入所有者提供的 Supabase 开发项目和两个测试身份。在同一项目验证邮箱验证码、注销、令牌更新、跨浏览器持久化及隔离。
2. 确认托管、访问控制、保留与删除等方案。根据批准的释放与订单规则扩展数据库约束、对账和并发验收。
3. 后续搜索验证可增加同值排序、不可用候选、到达期限及可比条件解释。生产启用和部署另行确认。

## Review

Reviewer/Historian 只读初审和复审。初审指出目标隔离、宽泛异常判断、丢失时区偏移、等待期间过期和复合键错误映射，已修复。账户复审指出退出失败暴露旧内容、广播触发本页重载及创建重试重复，已修复并加入浏览器断言。最终本地源码复审通过。复审人员独立检查代码、断言和差异，实际数据库与浏览器命令由 Implementation Engineer 执行。文档收尾已补齐 17 张表和配置说明。

## 续办范围

项目负责人要求仅完成剩余项。Supabase 插件已连通，当前可见组织下没有项目，本地也没有托管配置。沿用上文已完成的数据库、并发、界面与开源调研结果。Implementation Engineer 负责补充真实 Supabase Auth 服务验收，Reviewer/Historian 只读复审。沿用 ADR-008，开发环境使用虚构账号。新增验收目标为实际服务签发并确认邮箱验证码、验证会话更新与撤销，以及两名已确认用户的私有草稿隔离。托管项目的创建费用及区域需由所有者确认。

### 本次新增实现与验证

- 复用上一轮本地 P0 实现与验收记录，未重跑并发、公开演示、模拟账户或开源调研。Supabase 连接可用，项目列表为空。未创建托管资源、修改生产数据库或向外部发送邮件。
- 新增 `scripts/check-account-supabase.ts`、`scripts/supabase-test/{local,mail,provider}.ts`，更新 `package.json`、[本机配置文档](../database/private-accounts.md)、[ADR-008 验收说明](../decisions/ADR-008-supabase-private-drafts.md)和本记录。没有新增 npm 依赖或更改生产页面。
- 采用[官方 Supabase Auth v2.199.0](https://github.com/supabase/auth/releases/tag/v2.199.0) 的 Darwin ARM64 压缩包。直连下载发生 HTTP/2 传输失败，经 GitHub 附件接口分段补齐。执行前核对发布摘要 `e7badf9d61a3d666a814b3da8923cf19a6581707bdbee39f35988c05724b67b0`。二进制和临时集群均在仓库外。
- 第一次启动发现官方迁移引用 postgres 角色。临时实例创建不可登录的同名角色后，首次注册仍因默认查找路径缺少 auth schema 而失败。仅在该临时 Auth 库指定 schema 搜索路径，未改动既有数据库或第三方代码。
- `npm run test:account:supabase` 通过。独立 Auth 服务生成验证码并通过回环 SMTP 投递。真实 Chrome 完成注册，数据库中两位虚构用户的邮箱均已确认。重用验证码被拒绝，SDK 刷新请求成功。账户 B 看不到 A 的草稿且越权编辑返回 409。A 退出后 B 仍可读取自己的工作区，双方退出后 `auth.sessions` 记录为零。重启 Next 后在新浏览器上下文中用 A 登录，两类草稿与退出前逐项一致，最后退出再次确认会话清空。
- Reviewer/Historian 只读复审通过。已按复审意见限定浏览器继承的环境、隐藏表单失败时的输入值、分层清理并处理中断。在最终版上验证新验收脚本，定向模拟 SIGINT 后专属临时目录残留为 0。运行 `node_modules/.bin/tsc --noEmit --pretty false`、`node_modules/.bin/eslint scripts/check-account-supabase.ts scripts/supabase-test --max-warnings 0` 及 `git diff --check` 通过。
- 当前唯一的账户联调缺口是托管开发项目与外部邮箱投递。需要所有者指定项目或确认创建范围。没有执行付费开通、公开发布、GitHub 合并或 Vercel 部署。未改变原有生产决策边界。

## 托管开发项目联调

2026-12-16 项目所有者在本次对话明确同意在当前 Supabase 组织创建免费的 carrylink-dev，地区选德国法兰克福，并完成云端联调验证。计费工具返回每月 0 美元，项目建在 eu-central-1。此授权限开发项目和虚构测试身份。沿用 ADR-008 的本地草稿存储和生产限制。Implementation Engineer 负责应用、配置与验证，Research Architect 只读核对默认模板，Reviewer/Historian 只读复审。验收目标为实际云端登录、隔离、退出、恢复和默认邮件链接回调。

### 2026-12-17 开发项目与账户

- 项目所有者另行授权“允许向当前 Supabase 组织所有者邮箱发送一封注册确认邮件，并由我点击确认链接”。仅用于本次开发验证。[ADR-008](../decisions/ADR-008-supabase-private-drafts.md)记录授权和范围。没有扩大到其他地址、重发、代替用户点击或设置账户密码。
- 已核对开发项目为 `ACTIVE_HEALTHY`，启用邮箱和注册，要求邮箱确认。项目公开表和应用迁移为空。开发项目只托管身份。独立的本地 PostgreSQL 17 草稿库已应用四份迁移，配置和数据目录均被 Git 忽略。未进行生产库操作。
- 云端两名虚构用户由项目控制台预先确认，无需邮件。使用 Chrome 通过应用登录 A，保存一份行程和一份需求，退出后 B 看到空列表，再登录 A 恢复两份草稿。两名用户均有登录记录，退出后云端会话数为 0。本地只读清点确认两类草稿各 1 份。令牌续期与进程重启恢复由独立 Auth 环境验证，未将它们计作云端验收。
- 托管项目采用默认邮件模板和两个精确回调地址，配置见[本机说明](../database/private-accounts.md)。保留数字码及密码方式。新增无密码注册与登录，只有注册允许建号。确认页清理地址栏参数，向同源接口提交一次性授权码，由服务端 SDK 使用 HttpOnly 验证器换取会话并验证身份。沿用上文 Figma 参考与三语表单。没有独立的邮件确认页设计稿。
- 文件涉及 `src/app/api/account/route.ts`、`src/app/account/confirm/page.tsx`、`src/components/auth/{confirm-email,private-account}.tsx`、`src/content/private-copy.ts`、`next.config.ts`、`scripts/check-account-supabase.ts`、`scripts/supabase-test/{mail,provider}.ts`、本机说明、ADR-008 和本记录。

### 回调验证与复审

- `CARRYLINK_AUTH_BIN=/absolute/path/to/auth npm run test:account:supabase -- --link-only` 在本机 Auth v2.199.0 与 Chrome 通过。SMTP 仅投递到本机接收器。初次断言同时命中 Next 路由通知，已限定到主内容。已有账户的邮件登录还需为本机 Auth 配置 recovery 验证路径，补充后通过。覆盖短码返回 422、清除回调参数、未知邮箱登录不建号、两种注册、同一浏览器新标签页登录、拒绝重复链接、已有账户再次登录并返回相同主体。
- `node_modules/.bin/tsc --noEmit --pretty false`、`node_modules/.bin/eslint scripts/check-account-supabase.ts scripts/supabase-test src/app/api/account/route.ts src/app/account/confirm src/components/auth/confirm-email.tsx src/components/auth/private-account.tsx src/content/private-copy.ts src/server/auth/supabase.ts next.config.ts --max-warnings 0`、`npm run build` 和 `git diff --check` 通过。另在临时回环端口运行生产构建，强制设置 Supabase 模式时新回调页与三种邮件操作均返回 404。未重复运行已完成的并发、市场演示和数字码全量回归。
- Reviewer/Historian 指出完全关闭请求来源可能导致同源检查失败。已将交换请求设为只携带来源，并保留页面级不传来源策略。标签页通知失败不再阻断跳转。定向只读复审无新增阻断，已补齐复审建议的链接拒绝和重复登录断言。开发服务过滤回调路径，并从启动时限制 Next 跟踪记录。未记录邮箱、密码、邮件链接或会话凭证。

### 所有者注册验证

发信前云端只有两个虚构账户。通过同一台 Mac 上的 Chrome 和一次性回环页面，使用官方 SSR SDK 按应用相同的 PKCE 和 Cookie 设置发起一次免密码注册。临时页面在响应后关闭服务。Supabase 接受请求并记录一封注册确认邮件。未读取收件箱或代替用户打开链接。

云端确认一个非测试邮箱已完成确认。该账户未出现登录时间和会话，已签发的授权码超过[官方说明的五分钟交换期限](https://supabase.com/docs/guides/auth/sessions/pkce-flow)。本机未观察到该用户的工作区映射。现有证据无法判断实际打开邮件的设备或未完成跳转的原因。未重发邮件，未读取授权码。最终只读复审确认本机链接验收脚本和文档一致，未发现阻断。

**后续**　保留本机开发服务与草稿库。该账户只需重新登录，无需再次注册。所有者可在本机 Chrome 的[登录页](http://127.0.0.1:3000/login)选择「使用邮件链接」自行登录。代理如需另发登录邮件须另获授权。登录成功以托管会话及应用工作区实际可用为准。草稿未迁入云端，本轮未推送 GitHub、合并或部署 Vercel。

## 首次登录与发布

2026-12-17，项目所有者在本次对话明确授权向同一邮箱另发一封登录邮件，由本人在发起请求的 Chrome 中点击，并要求推送 GitHub 和部署 Vercel。沿用此前指定的 `main` 自动部署流程。Implementation Engineer 负责登录核验和发版，Reviewer/Historian 只读检查提交内容和生产边界。

- **首次登录通过。** 发送前，已确认的开发账户无登录记录、无会话。使用官方 SDK 发起一次登录，禁用自动注册。云端随后显示已登录并存在一个会话。本机 `POST /api/account`、`GET /account` 与 `GET /api/account` 均返回 200。只读清点确认该项目在本地的账户映射由 2 个增加到 3 个。既有行程和需求草稿仍各 1 份。没有读取个人草稿正文或代点链接。
- **发布准备。** 复审发现历史记录含本机用户名，已在 `2026-09-12-local-postgresql-foundation.md` 中改为占位符。`.gitignore` 排除 Vercel 本地状态。`prisma.config.ts` 仅在生成客户端时省略数据库配置。实际数据库命令仍校验环境及目标。更新[账户文档](../database/private-accounts.md)、[ADR-008](../decisions/ADR-008-supabase-private-drafts.md)和本记录。
- **验证。** 从 Git 暂存区将文件导出到空目录，确认没有本机环境文件和数据目录。带不可用的占位数据库地址运行 `npm ci --prefer-offline --no-audit --no-fund` 成功，客户端生成不依赖数据库。对同一目标执行生产模式下的 `prisma validate` 按预期被拒绝。`npm run lint`、`npm run typecheck`、`npm run build` 和 `git diff --cached --check` 通过。依赖安装提示 ESLint 9 已弃用，本轮未升级工具链。
- **发布范围。** 本次推送包含数据库基础、并发验证、开发账户、私有草稿及研究记录。Vercel 对外提供公开演示，真实认证及草稿仍限本机开发。没有授权生产数据库变更或真实资料上线。以 GitHub 合并记录、Vercel 对应提交状态和正式域名浏览器验收确认发布结果。

### 正式站点验收

[PR #5](https://github.com/HaoWangOct/carrylink-web/pull/5) 的预览构建成功，预览页面需要 Vercel 登录。干净生产构建在本机通过 7 组浏览器检查。合并提交 [091f0ea](https://github.com/HaoWangOct/carrylink-web/commit/091f0eae22c5f79a481c39013d87238648f5939e) 的 [Vercel 部署](https://vercel.com/carrylink/carrylink-web/FBKyN8JJ9zX63d9wbDzmb64fg5Qr) 成功，[正式站点](https://carrylink-web.vercel.app/) 首页静态资源摘要随之更新。首页、控制台、发布行程、发布需求及匹配页均返回 200。账户页返回 307 并指向演示控制台，私有 API、确认回调和数据库演示页均返回 404。

使用正式域名作为 `BASE_URL` 运行 `node scripts/check-corrections.mjs`，8 组通过。`node scripts/check-browser.mjs` 首次在需求表单重新进入时等待物品字段超时。对照复现发现，旧表单与控制台存在同名导航链接，立即点击时仍停留在旧表单第 2 步，下一步便进入第 3 步。依次等待控制台标题、新表单标题与路线字段后，重新进入第 2 步时保留了原有物品。

本次后续改动限定在 `scripts/check-browser.mjs` 和本记录。Reviewer/Historian 比对确认原有断言及操作顺序未变，应用与数据库均未修改。定向 ESLint 通过。再次以正式域名运行浏览器脚本，7 组全部通过，覆盖三语、320 至 1440 像素布局、双角色流程、草稿恢复和模拟订单。两套脚本总计通过 15 组。真实账户公开启用及生产数据托管仍需单独决策。
