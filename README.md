# dsh-stepplan-credits

DSH 只读插件：在左侧边栏下方展示阶跃星辰 Step Plan 套餐余量。宿主后端定时请求官方 API 并只在内存中缓存最新快照；前端只展示，不直连阶跃 API，也不接触 API Key。

## 功能

- 展示 `plan.name`、`plan.state`、已用/总额度进度、剩余 Credits、重置/到期时间与上次成功更新时间。
- 宿主默认每 60 秒轮询；卡片手动刷新有 5 秒冷却，并合并并发刷新请求。
- Key 未配置、401、限流、网络错误、10 秒超时与响应结构异常都有明确状态；失败时保留上次成功数据并标记为过期。
- 卡片右上角可最小化为仅含进度、百分比和 1x/2x 的紧凑条；设置按钮可输入、保存或清除 API Key，保存后立即刷新。Key 存入 DSH 凭据服务，不会返回浏览器。
- 按北京时间判断工作日 09:00–12:00、14:00–18:00 的 2x 高峰，其余时间为 1x。内置 2024–2026 年法定节假日与调休工作日数据。
- 无数据库、Token 统计、历史账本或浏览器直连请求。

## 安装

在 DSH 的 **Plugins → Add plugin** 中选择此仓库的本地目录，或使用插件管理器安装仓库地址。安装后启用 `dsh-stepplan-credits`。

推荐通过宿主环境变量提供 Key（不要提交到 Git）：

```powershell
$env:STEP_API_KEY = '你的 Step Plan API Key'
```

也可以在该插件的配置中设置 `apiKey`。插件配置 Schema 见 `index.js`。

```yaml
- insert:
    - id: dsh-stepplan-credits
      name: dsh-stepplan-credits
      config:
        apiKey: ${STEP_API_KEY} # 仅示意；请勿把真实 Key 提交到仓库
        endpoint: https://api.stepfun.com/step_plan/v1/usage
        pollIntervalSec: 60
        extraHolidays: []
        extraWorkdays: []
```

实际使用时优先点击卡片右上角设置按钮保存 Key；也可以只在本地用户配置中填写 `apiKey`，不要把真实凭据写入插件仓库。优先级为：卡片保存的 DSH 凭据记录 → 配置 `apiKey` → 宿主环境变量 `STEP_API_KEY`。`endpoint` 默认使用官方 HTTPS 地址；仅回环测试服务器允许 HTTP。

## 查询接口

插件通过 DSH Connection 注册一个经过宿主认证与 Host/Origin 检查的精确路由：

- `GET /api/stepplan-credits`：读取当前缓存快照，不触发网络请求。
- `POST /api/stepplan-credits`：手动触发一次刷新并返回快照；进行中的请求会被合并。

侧边栏通过相对 URL `api/stepplan-credits?op=...` 调用 DSH Connection 后面的精确 HTTP 路由，传入 `get` / `refresh` / `settings` / `saveKey` / `clearKey` 操作，复用 Web 与桌面已有的认证和传输，不自行拼接 Host 地址。设置操作仅由已认证的用户界面调用，没有暴露给 Agent 工具。

响应中的 Credits 总额、剩余和已用值均为十进制字符串，避免超过 JavaScript 安全整数后丢失精度。快照还包含 `status`、`stale`、`updatedAt`、`observedAt`、`plan`、`quota` 与 `peak`。

## 高峰日历

`lib/calendar.js` 内置 2024–2026 年数据，来源于 [holiday-cn](https://github.com/NateScarlet/holiday-cn)（MIT），其数据引用国务院放假通知。未内置的年份会按周一至周五估算，并在徽标提示中明确说明；可通过 `extraHolidays` 和 `extraWorkdays` 补充官方安排的日期。

徽标表示 Step 5 / Step 5 Preview 在 Step Plan 中的分时段扣减规则。历史套餐是否适用该规则以阶跃官方说明为准。

## 开发与验证

需要 Node.js 24 或更高版本。

```sh
npm install
npm run check
npm test
```

测试覆盖真实官方响应结构、大整数精度、多个额度桶、401/限流/超时/网络异常、缓存与手动刷新、轮询清理、北京时间边界、法定节假日与调休工作日。

## 隐私与安全

API Key 只从宿主配置或宿主环境读取，并仅用于向配置的 Step Plan endpoint 发送 `Authorization` 请求头。插件不记录 Key，不写入数据库，不保存历史用量，也不把 Key 返回给浏览器。禁用插件会停止轮询并移除查询路由与侧边栏卡片。
