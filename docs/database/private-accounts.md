# Supabase 开发账户与个人草稿

仅支持本机 `next dev`。身份由 Supabase Auth 开发项目管理，草稿保存在独立的本地 PostgreSQL 数据库。使用虚构资料和项目所有者可控制的测试邮箱。不要填入真实行程、个人地址、生产配置或管理员密钥。

## 配置步骤

1. 按[本地数据库指引](local-development.md)启动 PostgreSQL 17。创建独立数据库，例如使用 Compose 默认开发用户时运行 `docker compose exec postgres createdb -U carrylink_dev carrylink_drafts_dev`。它与可重建的 `carrylink_verify_*` 完全分开。已有的草稿库无需重建。
2. 在未纳入版本控制的 `.env.local` 设置下表中的值。保留原有变量，项目所有者在本机填写配置。项目地址和发布密钥来自同一个 Supabase 开发项目，参照[官方密钥说明](https://supabase.com/docs/guides/api/api-keys)。禁止使用生产项目、secret 或 service-role 密钥。
3. 确认开发项目启用邮箱认证，保留邮箱确认。将 `http://127.0.0.1:3000/account/confirm` 和 `http://localhost:3000/account/confirm` 加入 Supabase Auth 的 Redirect URLs。用固定地址，无需通配符。当前开发项目已配置这两项。
4. 仅在新建草稿库或有新迁移时运行 `npm run db:drafts:deploy`。用 `NEXT_TRACE_SPAN_THRESHOLD_MS=2147483647 npm run dev -- --port 3000` 启动，打开[我的草稿](http://127.0.0.1:3000/account)。如修改环境变量请重新启动。该数据库不运行 seed 或 reset。

| 变量 | 本地用途 |
| --- | --- |
| `CARRYLINK_AUTH_MODE` | 设为 `supabase`。默认开发模式为 `demo`。 |
| `SUPABASE_URL` | 项目根地址，形如 `https://<project-ref>.supabase.co`。 |
| `SUPABASE_PUBLISHABLE_KEY` | 只接受以 `sb_publishable_` 开头的项目发布密钥。 |
| `CARRYLINK_DRAFT_DATABASE_URL` | 本地 PostgreSQL 连接串，目标库名形如 `carrylink_drafts_dev`。主机限回环地址，唯一允许的 URL 查询选项为 `schema=public`。 |

## 邮件确认

- 在[注册页](http://127.0.0.1:3000/signup)可使用密码注册，或选择「使用邮件链接」免密码注册。返回用户可在[登录页](http://127.0.0.1:3000/login)使用邮件链接。登录操作禁止自动创建新身份。若开发模板使用 `{{ .Token }}`，可切换到数字码输入并用 [verifyOtp](https://supabase.com/docs/reference/javascript/auth-verifyotp) 验证。
- 默认确认邮件包含链接。请保持开发服务运行，在发起注册时的同一台电脑、浏览器配置文件及同一主机名下完成跳转。`localhost` 与 `127.0.0.1` 不共享 Cookie。请勿转发链接、粘贴地址栏内容或上传开发日志。回调页清除查询串，通过同源 POST 交换 [PKCE 授权码](https://supabase.com/docs/guides/auth/sessions/pkce-flow)。Next 请求日志排除回调路径，上述启动参数还会限制当前版本的本地 trace 记录。
- 看到「我的草稿」才表示登录完成。如果邮箱已确认但因切换设备或授权码失效而没有登录，可在原浏览器重新发起登录。发信受[默认 SMTP 的收件人和频率限制](https://supabase.com/docs/guides/auth/auth-smtp)。本次所有者授权的一封注册确认邮件和一封登录邮件均已使用，后续自动化验证使用本机邮件接收器。

## 验收路径

需要联调双方订单时，参照[订单沙箱说明](order-sandbox.md)开启独立开关。草稿默认私有，仅旅客显式加入的虚构行程版本进入沙箱搜索。公开站点的演示流程保持独立。

- 用测试账户 A 登录，保存一份行程和一份需求，刷新后核对城市、日期、物品和计量值。两个浏览器同时编辑同一版本时仅有一次提交成功，另一个窗口需重新加载。
- 退出，使用独立浏览器和账户 B 登录。B 的列表不包含 A 的内容。再次登录 A 后应读到之前的两条草稿。退出网络中断时界面会立即隐藏内容，请重试直到退出完成。
- 公开市场的 `/dashboard`、`/trips/new`、`/requests/new` 仍然使用临时演示数据。只有 `/account`、`/login` 和 `/signup` 中的开发账户工作区能保存个人草稿。草稿不会自动进入搜索、预留或订单。

## 使用官方 Supabase Auth 的本机验收

仅验证身份提供方与应用的真实交互时，运行 `npm run test:account:supabase`。此命令独立于托管项目，不需要云端密钥、现有数据库或 Docker。

1. 需要 PostgreSQL 17 的 `initdb`、`postgres`、`pg_isready` 以及 Chrome。先停止本仓库的其他 Next 开发服务。可用 `CHROME_PATH` 指定浏览器。
2. 从[官方稳定版 v2.199.0](https://github.com/supabase/auth/releases/tag/v2.199.0)选择匹配本机系统及架构的附件，核对发布方的 SHA-256 后解包。将 `CARRYLINK_AUTH_BIN` 设为该 `auth` 可执行文件的绝对路径。脚本会检查版本格式，来源与摘要仍须在执行前核实。
3. 在仓库根目录执行以下命令，替换路径。测试通过时能看到邮件验证、令牌更新、会话移除以及重启恢复三条结果。

```sh
CARRYLINK_AUTH_BIN=/absolute/path/to/auth npm run test:account:supabase
```

仅验证链接流程时，用以下命令替代上面的数字码测试。覆盖无效回调清理、未注册用户登录不建号、两种注册、同一浏览器新标签页确认、链接重放失败以及免密码再次登录。

```sh
CARRYLINK_AUTH_BIN=/absolute/path/to/auth npm run test:account:supabase -- --link-only
```

脚本创建一个临时 PostgreSQL 实例和两个空库，分别运行官方 Auth 自带迁移与应用的草稿迁移。它使用本地网关适配 [Auth 根路径](https://github.com/supabase/auth/blob/v2.199.0/internal/api/api.go)，真实验证码由 Auth 生成并通过 SMTP 投递给仅接收本次两个测试地址的内存接收器。短令牌寿命仅用于触发 SDK 自动更新，不代表上线设置。脚本完成后关闭服务并清理专属目录。该检查不涵盖托管项目的网关、外部邮箱投递或生产配置。

## 模拟身份接口的契约测试

使用与上文独立的 `carrylink_drafts_test_*` 数据库。将该库的本地连接串作为进程环境变量 `CARRYLINK_DRAFT_DATABASE_URL` 导出，运行 `npm run db:drafts:deploy`，再运行 `npm run test:account`。需要已安装的 Chrome，可用 `CHROME_PATH` 指定。先停止本仓库的其他 Next 开发服务器。脚本自行启动回环端口的临时 Next 服务及身份测试服务，覆盖子进程中的 Supabase 地址和密钥，清理本次测试用户与草稿。该测试不会验证托管项目或发送邮件。

## 边界

- 每个请求使用独立服务端客户端，通过 [getUser](https://supabase.com/docs/reference/javascript/auth-getuser) 取得身份。Cookie 仅限 `/api/account`，设置 HttpOnly 和 SameSite Strict，HTTPS 时设置 Secure。服务端校验来源、字段、主体、用户状态、所有者与版本。应用数据库不保存密码、验证码和会话。
- 缺少配置时返回不可用，开发账户不会转入演示认证。生产构建、非回环主机及未开启模式的私有接口均拒绝访问。测试服务只存在于测试脚本。
- 上线前仍需确认身份服务、数据区域、访问角色、保留与删除、会话撤销、找回密码、反滥用和真实邮件策略。此处未授权公开运营或生产迁移。

参见 [ADR-008](../decisions/ADR-008-supabase-private-drafts.md) 与[验证记录](../progress/2026-12-16-p0-accounts-capacity.md)。
