# CarryLink 网站进度与下一阶段计划

2026-12-15 · **演示改进完成，独立复审通过，项目负责人已授权发布本次展示版。**

## Task goal

用户要求核查网站、制定下一步计划并推进完成。Implementation Engineer 独占应用、测试和本记录的写入，Research Architect 只读核查，Reviewer/Historian 独立评审。任务分支 `codex/demo-journeys` 基于已通过 GitHub 核对的 [main 23fbfd1](https://github.com/HaoWangOct/carrylink-web/commit/23fbfd193c5d4f550ab66c84285b90da42602106)。原分支 `docs/english-showcase` 文件树与该基线相同。所有先前未提交的数据库工作均保留在原工作区。

本轮验收目标为访客能进入旅客和寄件流程，账户停用或初次请求异常时不展示凭据表单，本地账户模拟正常。样例日期随刷新更新，全部行程可浏览，详情能把输入带入需求，避免为本人行程发起需求。覆盖三语、窄屏、服务端首屏、返回导航与订单回归。范围限现有演示。

12 月 15 日后续授权明确要求提交至 GitHub、合并到 main、触发 Vercel 自动部署并验证正式域名。发布补丁经独立复审，32 个文件与已验证内容一致，授权后仅更新本记录及 ADR-006 的发布说明。部署与合并结果以 GitHub PR、对应提交的 Vercel 状态和线上实测为准。

## Implementation summary

| 核查对象 | 进入任务时的证据 | 本轮交付与边界 |
| --- | --- | --- |
| [线上站点](https://carrylink-web.vercel.app/) | 发布前只读检查首页和 `/matches` 均为 HTTP 200，`/api/auth/demo` GET 为预期的 503 | 本表仅记录发布前基线。新版本还需通过正式域名的功能验收 |
| 首页与账户 | 主入口指向停用的注册页，异常响应可能显示输入框 | 公开模式提供“体验演示”双角色入口，直接访问账户页也可创建行程或需求。无需探测已停用的 API。本地模式保留注册、验证码、登录、资料演示，初次检查失败可重试 |
| 行程与匹配 | 9 月固定日期，查看全部默认筛掉四条中的两条，详情按钮直接创建需求 | 样例从请求当日 UTC 加三天起排，客户端导航期间固定。浏览全部已发布行程与按条件匹配分开。详情展示路线、时间、容量和未报价提示，保留重量与体积，截止日取所选行程到达日 |
| 搜索与订单 | 首页预览可展示无效输入，排序后仍标为最佳 | 同步现有表单限制，展示具体日期、重量、体积比较，首项按排序条件标记。本人行程可回控制台，不能在寄件搜索中匹配自己。演示订单仍只存内存快照，刷新清空 |
| 数据库 | 原工作树含 PostgreSQL、Prisma、迁移、种子和诊断页，主分支无此部分 | 保留独立实验。工作区默认 `/database-trips` 返回 404，隔离展示版构建没有此路由。未连接实例或重跑数据库验证，未将本地持久化作为线上能力 |

## Next steps

建议以“登录后可以跨刷新保存本人行程草稿”为下一项产品验收目标。先完成可以独立验证的本地准备，再引入获批的身份与数据处理方案。下表为实施顺序和退出条件，未获授权的生产动作继续保留。

| 顺序 | 负责人与依赖 | 可验收结果 |
| --- | --- | --- |
| 0 · 演示发布 | Implementation Engineer、Reviewer/Historian。项目负责人已批准 | 仅选择本次展示版文件，排除下列数据库实验。核对预览构建，复验线上访客双路径、三语、禁用账户接口与回滚点 |
| 1 · 独立核验数据层 | 工程与评审单独处理已有数据库实验。只用明确标识、可丢弃的本地测试库 | 校验诊断页与客户端的环境及目标约束。验证全新迁移、可重复种子、并发容量冲突与回滚。公开展示版继续无数据库依赖 |
| 2 · 身份和本人草稿 | 项目负责人先确认 H3、H5，设计补齐登录恢复及草稿。工程实现获批的服务端身份映射、所有权校验和私密资料隔离 | A 登录保存草稿，刷新和重新登录后可读。B 不能读写 A 的草稿。匿名访客仅能看获准公开的数据。无真实发布与扣款 |
| 3 · 可发布行程、需求和匹配 | H1、H3、H5。项目负责人确认路线、准入、时区、有效期和匹配含义 | 发布、修改、暂停与搜索一致。过期或失效数据不产生可确认的旧匹配。双方验证及三语回归通过 |
| 4 · 双方确认、预留和履约 | H1–H5 相关决策齐备后按订单、支付沙箱、交接和争议分批实现 | 重复请求不重复下单、并发不超卖、取消释放符合获批规则。沙箱回调重放、对账、退款、交接凭证、纠纷审计和运营处置均可复验 |
| 5 · 有限试运营 | 项目负责人及相关专业负责人明确批准 | 预发布环境、监控、脱敏、恢复演练、客服值班、发布及回滚记录齐备。生产数据库操作交由获授权的人执行 |

### 人工决策清单

依据[原决策表](../architecture/architecture.md#human-decision-gates)。以下各项均待决定，尚无批准人、日期或批准证据。每项批准后须在相应任务记录和 ADR 登记决定、批准人、日期和证据链接。技术评审不能代替批准。

| 编号 | 责任方 | 必须明确的事项 | 受阻范围 |
| --- | --- | --- | --- |
| H3 | 项目负责人、隐私与身份顾问 | 登录服务、账户恢复、数据地区、采集目的、访问、保留和删除 | 真实账户与个人数据 |
| H5 | 项目负责人 | 首发范围、语言、托管预算、排序展示与运营人力 | 正式架构、产品验收与发布 |
| H1 | 项目负责人、法律与海关顾问 | 经营主体、中德各方向准入、物品和申报责任 | 真实发布和接受 |
| H4 | 项目负责人、法律与保险顾问 | 双方承诺、取消、交接证据、责任、纠纷处置权限 | 订单状态和履约 |
| H2 | 项目负责人、支付机构与财务法律顾问 | 支付收款、币种、费用、精度、退款和拒付 | 报价、扣款和结算 |
| H6 | 项目负责人、法律顾问 | 如拟复用第三方源码，逐项核对许可 | 本轮未引入外部代码 |

## Files changed

- `src/app/layout.tsx`、`src/server/auth/mode.ts`、`src/server/auth/adapter.ts`、`src/app/api/auth/demo/route.ts`、`src/components/auth/demo-mode.tsx` 负责请求日期、账户模式与原有回环主机判断。
- `src/components/navigation.tsx`、`src/components/footer.tsx`、`src/components/auth/frame.tsx`、`src/components/auth/provider.tsx`、`src/content/auth-copy.ts` 负责访客入口、状态校验与恢复。
- `src/content/sample-trips.ts`、`src/content/search-types.ts`、`src/mock/marketplace.ts`、`src/mock/provider.tsx` 负责样例日历、匹配筛选和参数交接。
- `src/components/home/home-interactions.tsx`、`src/components/home/matching-preview.tsx`、`src/components/home/route-search.tsx`、`src/components/home/trip-card.tsx`、`src/components/home/upcoming-trips.tsx`、`src/components/preview-dialog.tsx` 负责首页、跳转及行程详情。
- `src/components/flows/listing-form.tsx`、`src/components/flows/matches.tsx`、`src/components/flows/match-reasons.tsx`、`src/content/flow-copy.ts`、`src/content/ui-copy.ts` 负责表单、浏览全部、解释和三语文案，移除废弃的预览与示例报价路径。
- `scripts/check-auth.mjs`、`scripts/check-browser.mjs`、`scripts/check-corrections.mjs` 扩展浏览器检查。
- `README.md`、`docs/architecture/roadmap.md`、`docs/decisions/ADR-006-demo-request-context.md`、`docs/progress/2026-12-15-demo-journeys.md` 更新现状、实施方案和验收记录。

原有工作排除清单包括 `.env.example`、`.gitignore`、`docs/technical-debt.md`、`package.json`、`package-lock.json`、`compose.yaml`、`prisma.config.ts`、`prisma/`、`docs/database/`、本地 ADR-004、9 月 12 日与 10 月 11 日的本地任务记录、`scripts/check-database*.ts`、`scripts/database-target.ts`、`src/app/database-trips/`、`src/server/db/`、`src/server/trips/`。未安装依赖。

已单独导出 `artifacts/carrylink-demo-journeys.patch`，以 `23fbfd1` 为基线。在独立的 `git archive HEAD` 副本中执行 `git apply --check --whitespace=error` 后应用，逐文件核对本轮内容。补丁不包含原工作区的数据库改动或测试截图。

## Tests

| 命令或检查 | 结果 |
| --- | --- |
| `npm run lint`、`npm run typecheck`、`npm run build`、`git diff --check` | PASS。工作区构建包含原有诊断路由 |
| 隔离目录用 `git archive HEAD` 加本次应用与测试文件，按原锁文件核对并复用本机已安装依赖，执行 `npm run lint`、`npm run typecheck`、`npm run build` | PASS。无数据库实验。首次构建受沙箱内部端口限制，移开失败缓存后在允许的环境重跑成功。未执行联网全新安装 |
| `node scripts/check-auth-server.mjs` | PASS。模拟提供方、资料隔离、错误次数、冷却、过期与会话轮换 |
| `npm run start -- --port 3301`、`CARRYLINK_AUTH_MODE=demo npm run start -- --port 3300` | 分别使用公开默认配置与仅限本机的模拟配置。获准使用本机 Chrome，全部使用虚构输入 |
| `BASE_URL=http://127.0.0.1:3301 npm run test:browser` | PASS 7 组。主流程、键盘交互、暂停恢复、本人行程、双侧订单与刷新 |
| `BASE_URL=http://127.0.0.1:3301 node scripts/check-corrections.mjs` | PASS 8 组。无脚本首屏、日期和搜索、无效输入、详情、全部行程、长文本、编辑恢复和已有订单 |
| `UNAVAILABLE_BASE_URL=http://127.0.0.1:3301 node scripts/check-auth.mjs` | PASS 7 组。三语注册登录、真实 60 秒冷却、会话隔离、公开入口、停用与异常响应、重试。首轮断言误计 Next 路由播报，改为检查账户主区域后重跑 |
| `node --import tsx --input-type=module` 临时断言 | PASS。2026 年末跨年、2028 闰日、2027 非闰年、非法日期回退、暂停排除与匹配。使用本机已有 tsx，Node 26 输出模块 API 弃用提示，该工具非展示版依赖 |

本地报告位于忽略的 `artifacts/browser-results.json`、`artifacts/corrections-results.json`、`artifacts/auth-browser-results.json`。覆盖 1440、768、390、320 px。部分全页截图有重复拼接，另以 390 px 中文单屏截图及 DOM 检查核实一处页头和四张不同位置的行程卡片。见 `artifacts/guest-trip-zh.png`、`artifacts/guest-trips-zh.png`、`artifacts/guest-account-zh.png`。

## Decisions

沿用 [ADR-002](../decisions/ADR-002-frontend-mock-interactions.md)、[ADR-003](../decisions/ADR-003-account-onboarding.md)、[ADR-005](../decisions/ADR-005-showcase-hosting.md)。[ADR-006](../decisions/ADR-006-demo-request-context.md) 记录本次展示版采用的请求时渲染及其成本。UTC 偏移、32 kg 和 200 L 等仅用于演示。未修改收费、准入、身份验证或真实订单规则。

| 设计覆盖 | 参考与缺口 |
| --- | --- |
| 首页、导航、双角色面板、卡片 | [Figma Make](https://www.figma.com/make/UlMimbPJrGzAYss4ohiJyd/) 历史节点 `0:1` 和仓库已有样式。访客主入口改指向双角色面板 |
| 行程详情、全部行程与匹配 | 复用现有对话框、摘要和筛选控件。未取得独立详情设计稿，增加未报价提示和直接行动按钮 |
| 账户异常、草稿、交易与后台 | 账户沿用既有卡片。真实身份恢复、持久草稿、交接与纠纷页面仍需设计确认。未核对远端 Figma 像素一致性 |

## Known limitations

现有演示只用内存，不具备真实身份、持久预订、付款、交接或争议处理能力。相同链接可保留显式搜索条件，另一天重新打开时样例库存可能不同。浏览器回归仅覆盖本机 Chrome，未验证真机、Safari 或辅助读屏设备。数据库、生产身份服务和支付不在发布范围内。

## Review

Reviewer/Historian 独立复审 **PASS**。核对源代码及三份本轮报告，独立重跑账户服务端测试和 `git diff --check`。浏览器与构建由 Implementation Engineer 执行。初审发现的无效输入仍展示匹配，以及 POST 混合错误和状态可能导致误跳转，均已修复并增加回归。此前[前端 R1–R5](2026-09-10.md) 与[本地账户演示](2026-09-11-account-onboarding.md) 的待复审项在本记录关闭。旧记录保留历史状态。此结论仅限演示范围。
