# UDG 听歌抢答 · 账号 / 排行榜 / 预生成题包版

双人实时听歌识曲 MVP：**Altcha 人机校验 → 登录 / 注册 → 立即匹配（等待超时自动匹配人机）→ 10 题听歌 4 选 1 → 结算**。登录只需昵称 + 密码；注册需补全年龄、性别、微信号（可选），成功后立即登录。支持实时在线人数、独立资料页、按用户名搜索好友、查看对方战绩、好友申请/在线邀请、问题反馈、首页网易云完整歌曲背景音乐与独立音效开关，以及按公网 IP 自动识别省份、局数与胜率综合排行榜、对局内左右聊天和带本站二维码的分享海报。站方可通过主管理台 `/admin.html` 维护音乐人名册、用户、反馈、人机难度与首页背景音乐，也可通过独立维护台 `/songs` 专门维护首页背景音乐。

> 当前仓库既是本地联调版本，也用于公网部署（部署到服务器前请先确认环境变量与 HTTPS 配置）。音乐来自第三方 MFC 网易云 API，多数歌曲只有 30/45 秒试听片段。

## 环境要求

- **Node.js 22+**（本机 PATH 默认是 Node 20，`node:sqlite` 和 MFC 都需要 22+）
- npm（依赖已安装，可跳过 `npm install`）
- SQLite 使用 Node 内置 `node:sqlite`，**不需要单独安装数据库**
- 音乐 API 和游戏服务都是本机进程

本机默认 Node 20，运行时先切到工作区里的 Node 22。PowerShell 示例：

```powershell
$env:PATH = "D:\IdeaProjects\udgproject\.tmp\node22\node-v22.20.0-win-x64;$env:PATH"
node -v   # 应显示 v22.x
```

## 启动

推荐开两个终端（都在项目根目录）：

```powershell
# 终端 A：启动 MFC 网易云 API，默认 http://127.0.0.1:3456
npm run start:music

# 终端 B：启动游戏服务，默认 http://127.0.0.1:3000
npm run start:game
```

也可以一条命令同时启动两个进程：

```powershell
npm run dev
```

然后打开 <http://127.0.0.1:3000>，用两个不同浏览器（或普通窗口 + 无痕窗口）各完成一次人机校验、填资料并点「开始匹配」。

### 局域网 / 手机访问

- 游戏服务默认只监听 `127.0.0.1`，同一局域网的其他设备无法连接；需要监听所有网卡时用 `HOST=0.0.0.0`（仅 IPv4）或 `HOST=::`（同时兼容 IPv4 与 IPv6）启动，然后手机访问 `http://<电脑局域网IP>:3100/`。
- 如果仍无法连接，检查电脑 Windows 防火墙是否放行了 Node 或入站 TCP `3100`（专用网络），并确认路由器没有开启 AP 隔离。
- Altcha 浏览器组件依赖 Web Crypto，只能在 HTTPS 或 localhost 等安全上下文工作；纯 HTTP 局域网测试可临时加 `DEV_SKIP_CAPTCHA=true`（前端会自动跳过校验），正式上线请使用 HTTPS 并关闭该开关。

本机当前已有一组联调服务在运行：

- MFC：<http://127.0.0.1:3456>
- 游戏服务：<http://127.0.0.1:3100>（启动参数 `PORT=3100 MUSIC_API_BASE=http://127.0.0.1:3456 TRUST_PROXY=true npm run start:game`）

> `TRUST_PROXY=true` 只应在游戏服务位于可信反向代理之后时开启；如果直接暴露给公网，保持默认 `false`。

### 香港 / 海外服务器部署 MFC

- `music-server.js` 会在启动前自动创建空的 `anonymous_token` 临时文件，避免 systemd 干净环境下 MFC 因缺少该文件而退出。
- 在中国大陆以外的服务器上，建议同时设置 `ENABLE_RANDOM_CN_IP=true`：MFC 的部分歌曲 URL 接口会按请求来源地区返回空链接，开启后 `music-server.js` 会初始化随机国内 IP 并随请求发送 `X-Real-IP` / `X-Forwarded-For` 头，减少地区风控（仍不保证所有歌曲可用，正式运营需确认授权）。
- 服务器安全组需放行 TCP `80`（以及 HTTPS 的 `443`）；游戏服务和 MFC 只监听回环地址，由 Nginx 统一反代。

## 已实现

### 账号与资料

- **登录 / 注册双入口**：人机校验通过后在「登录 / 注册」两个页签间切换。登录只显示昵称 + 密码，账号不存在或密码错误时统一提示「账号不存在或密码错误」；注册显示昵称 + 密码 + 年龄 + 性别 + 微信号（选填），成功后直接下发会话 Cookie 并立即登录，重复昵称提示「昵称已被注册」。`/api/enter` 仍兼容未传 `mode` 的旧自动登录/注册调用。
- **密码安全**：密码使用 Node `crypto.scrypt` + 随机盐哈希后存入 SQLite，不保存明文；密码长度 4–64 字符。
- **会话**：`HttpOnly` 签名 Cookie `udg_user`，默认 30 天；WebSocket 只接受已登录用户。
- **独立个人资料页**：`/profile` 是单独页面（也可从入口页「个人中心」进入），不再使用弹窗。打开时只显示当前资料与战绩，不聚焦任何输入框、不主动弹出输入法；点击「编辑资料」后才展开表单，可修改昵称、年龄、性别、微信号，昵称冲突会提示「昵称已被使用」。`/api/profile` 同时提供 `GET`。
- **好友**：`/friends` 页签包含「我的好友 / 搜索玩家 / 好友申请」。可按昵称搜索已注册用户，查看对方资料与最近战绩，发送好友申请、同意或拒绝申请；互为好友后列表显示对方在线/空闲/对战中/离线状态。接口不返回其他用户的微信号等隐私字段。
- **在线邀请**：仅好友之间可邀请，且对方必须实时在线并处于空闲状态；对方离线、匹配中或对局中会被拒绝并提示原因。邀请 30 秒内有效（`INVITE_TTL_MS`），对方接受后双方立即进入同一对局；拒绝、取消、超时、离线或状态变化都会实时通知双方关闭邀请弹层。邀请/接受方正在对局、匹配或已有待处理邀请时不能重复发起。**好友邀请从空房间直接开局，不触发 `match:found`，并属于正常真人局。**
- **属地**：使用 `geoip-lite` 离线库根据请求 IP 自动识别中国省份（如「浙江」），无需外部接口；本机 `127.0.0.1` 或识别不到的 IP 显示「未知」。已登录用户每次打开页面会刷新属地。
- **排行榜**：记录每位用户的场次、胜场和胜率，并用**局数与胜率综合分**排序：`综合分 = 胜率 × 局数 ÷ (局数 + 样本权重)`，默认样本权重 `2`（可用 `LEADERBOARD_SAMPLE_WEIGHT` 调整）。分数越高排名越前；同分再按局数、胜场、昵称排序。这样 1 局 100% 的综合分为 33.3，不会压过 10 局 90%（75）或多局高胜率玩家；排行榜同时展示局数、胜率和综合分。平局双方都记一场，但都不记胜场；排行榜最多返回 50 人，默认至少打过 1 场才上榜。

### 对局

- **匹配**：单队列即时配对，支持取消；取消后不会触发人机。等待超过 `BOT_AFTER_MS`（默认 10 秒）仍无人时自动匹配人机并继续对局；真人对手掉线/主动离场时，留场者直接判胜并正常结算。对手信息包含昵称、年龄、性别、属地、微信号（仅填写时展示）；人机本身没有账号，不计入排行榜；真人正常完成的人机局仍计入该真人的场次/胜率。**正常结束的真人局和单人正常结束的人机局都保留房间进入赛后阶段；一方离开后，另一方仍保留只读历史房间（聊天与再战禁用、不自动弹结算），最后一人离开/断线或房间空闲超过 `POSTGAME_IDLE_MS`（默认 5 分钟，发消息会重置计时）才删除；人机房若玩家在 `BOT_POSTGAME_WAIT_MS`（默认 10 秒）内没有发起再战邀请，人机自动离开；中途离场仍立即清理房间。**
- **在线人数**：已登录用户通过 WebSocket 连接后，页面顶部实时显示「在线（真实在线数 + 10）」和匹配中人数；显示用的 +10 只在前端做，服务端广播、`/api/health` 和测试中的在线数仍为真实连接数。连接/断开、入队/离队都会广播更新。
- **音乐人与题包**：`artists-seed.js` 只负责首次空库初始化（种子 80 位音乐人；线上名册经管理台维护后约 95 位），运行时名册与头像以 SQLite `artists` 表为准，删除采用软删除，重启不会回灌种子。管理员在 `/admin.html` 使用独立账号登录后，可粘贴网易云分享文本或主页链接（如 `https://163cn.tv/...` 短链）新增音乐人，自动解析歌手 ID、写入 HTTPS 头像与简介元数据，并支持删除歌手和手动刷新头像；被删除的条目不会占用名称，重新导入时同 ID 恢复原条目、同名不同 ID 直接替换已删除的占位条目；若同名且不同 ID 的歌手仍在册，会提示先删除旧条目再导入。用户端「音乐人名册」以卡片大页展示头像（缺图时显示首字）、名字、网易云 ID、别名、歌曲数量与专辑数量，并通过“网易云音乐人专页”链接跳转，不提供移除入口；移动端每行显示两张卡片，缩短页面长度。每局从名册中随机抽 **10 位不同音乐人**；每位歌手按网易云热门顺序过滤后保留前 5 首可用歌曲（`ARTIST_HOT_SONG_LIMIT`，不足 5 首用全部可用歌曲），再随机抽 1 首出题；后台预生成题包（默认目标 3 包、内存队列），匹配时直接取用；使用洗牌袋避免同一音乐人在近期题包中连续出现。选项为 4 个歌名，优先同音乐人其他歌做干扰项；正确答案只在服务端。名册每项固定绑定网易云歌手 ID；同名歌手（如 Taco 固定为 Human Register 的 `35169519`）不会仅凭名字选第一个搜索结果。名册变更后自动清理缓存并补充题包。
- **答题**：每题 10 秒，先答对 +10、后答对 +6；答错或超时 0；只有答对的人得分。双方客户端音频都准备完成后服务端才统一下发 `question:start`；作答后服务端立即返回 `answer:ack` 和只给作答者的 `answer:result`（本人对错、本题得分、当前分数、是否还在等对手），答对/答错都不用等另一方；正确选项、双方选择和最终比分仍只在双方都答完或 10 秒到后的 `question:complete` 揭晓，避免通过聊天泄露答案。揭晓后等待 `REVEAL_MS`（默认 2.5 秒）进入下一题；10 题后结算，同分平局。
- **音频**：从试听 URL 的第 8 秒播放 10 秒；自动播放被拦截时显示「点击播放」。前端整局只保留一个 `Audio` 元素，在第一次真实点击「开始匹配」时用静音 WAV 尝试解锁，后续题目只替换 `src`、复用同一元素，避免每题重新申请自动播放权限；若系统仍拦截，则保留「点击播放」兜底。服务端发题前做 Range 探测（验证 200/206、音频 Content-Type、开头字节，并尝试解析时长，确认至少覆盖 8s+10s）；探测失败会强制刷新链接并重试一次，仍失败则标记坏歌并从候补换题。`question:prepare` 带 `attempt` 序号；客户端等待元数据/`canplay` 并校验总时长足够，若移动端预加载始终不就绪，则用 200–700ms 的兜底窗口先回 `question:ready`，由 `play()` 驱动加载。服务端等所有真人就绪后才发 `question:start`；等待超过 `PREPARE_WAIT_MS`（默认 8 秒）、客户端报错、解码失败、时长不足或加载超时，都会清空本轮的 ready 状态、强制刷新链接并重新发题；客户端会通过 `question:retry` 取消旧音频与旧计时。最多自动重试 `PREPARE_MAX_ROUNDS`（默认 3）轮，仍失败才终止本局。
- **聊天**：对局内随时可发；每条最多 100 字符、每 2 秒 1 条、每位玩家每局最多 1000 条；基础控制字符过滤，暂无敏感词库。对局页对手消息靠左、自己的消息靠右。**真人局和人机局正常结束后都进入赛后阶段，玩家可继续聊天直到对手离开；人机不回复聊天。对手离开后聊天输入禁用并提示，未离开的一方仍可打开结算或自行返回首页；离场判负的对局没有赛后聊天。**
- **游戏页布局**：左侧对手、右侧自己；双方信息含昵称、属地、年龄/性别；微信号以 `wechat:xxx` 展示在各自年龄/性别/属地下一行，完整显示不省略、未填写不显示；点击或触摸整行即可复制微信号（没有额外按钮或说明文字）。
- **结算、再战与分享**：10 题结束后结算以浮层盖在答题页上，显示双方总分、每题对错与得分、双方昵称与微信号；选择「继续聊天」会收起浮层但保留房间、聊天和「查看结算」入口。真人局赛后可由任意一方发起再战邀请，另一方接受后**在同一房间**重置比分和题目进入第 2 局（`rematch:started {round, total}` 会重置双方界面），拒绝、取消或超时不会影响尚未离开的玩家继续聊天；人机局赛后玩家点击「再来一局」即向人机发起邀请，人机在 `BOT_REMATCH_ACCEPT_MS`（默认 600 毫秒）后自动接受并在同一房间开始下一局，开始前仍可取消；若 `BOT_POSTGAME_WAIT_MS`（默认 10 秒）内未发起邀请，人机自动离开，聊天关闭并提示「对方已离开」，玩家可返回首页或重新匹配。一方离开后其本人返回首页并清理其再战邀请，另一方仍留在房间只读查看聊天历史：聊天与再战禁用、不自动弹结算，可点击「查看结算」「再来一局」或返回首页；房间空闲超过 `POSTGAME_IDLE_MS`（默认 5 分钟，发消息重置计时）会自动关闭并提示。页面底部和结算页可生成 900×1200 PNG 海报（邀请海报或比分海报，含本站首页二维码），支持下载或长按保存。
- **问题反馈**：登录后可从入口页「问题反馈」进入独立页面 `/feedback`，选择问题/建议/音乐人并提交 5–1000 字反馈，可查看自己的全部反馈、管理员回复并删除自己的反馈；同一用户每分钟最多提交 3 条。主管理台「问题反馈」页签可按状态/类型筛选、回复或删除反馈，用户端会显示回复内容。
- **首页音乐维护台 `/songs`**：使用独立账号 `SONG_ADMIN_USERNAME` / `SONG_ADMIN_PASSWORD` 登录（两者未配置时入口关闭），主管理员账号也可在 `/songs` 直接登录。该页面只维护首页背景音乐，**不再绑定音乐人**，也不调用名册/曲库接口。粘贴网易云歌曲分享文本、链接、短链或歌曲 ID 即可识别歌曲；服务端通过 `/song/detail` 校验并复用音频探测，只接受可完整播放且时长至少 90 秒的歌曲，最多 20 首，重复歌曲不会重复添加，可启用/停用或删除。独立歌曲维护账号与主管理员均可访问 `GET/POST /api/admin/home-bgm`、`PATCH/DELETE /api/admin/home-bgm/:id`。
- **首页背景音乐**：由 `/songs` 首页音乐维护台或主管理台 `/admin.html` 的「首页音乐」页签维护（最多 20 首）。首页导航下方、登录卡片上方放置**始终可见的扁平黑白灰像素风 MP3 播放器**：随机起始、显示歌名/歌手、播放/暂停、上一首/下一首、歌曲列表弹窗、20 段像素进度条与时间、10 格音量条（可点击或方向键调节）、MP3 栏内 `SFX` 音效开关、完整播放（不截断 10 秒）；播放地址由 `/api/home-bgm/:id` 返回，曲目失败会自动尝试下一首并提示。用户主动播放后切换排行榜/音乐人名册/好友/问题反馈/个人资料等页面**不暂停**，仅匹配进入对局时自动暂停，返回首页自动续播；音量偏好保存在本地。曲库为空时播放器不隐藏，显示 `EMPTY` 空态。
- **音效**：使用 Web Audio API 实时合成短音效（无额外音频文件），覆盖点击、匹配、答对/答错、胜负、邀请、消息、复制等关键事件；音效开关位于首页 MP3 播放栏（`SFX` / `OFF`），独立于背景音乐播放键，偏好保存在本地。浏览器自动播放限制下需先有用户手势，音效不会阻塞或替换答题歌曲。

### 界面

- 移动优先单列布局，像素字体、Y2K 窗口元素与酸性色电子嘻哈视觉；登录后入口页显示账号摘要、属地、个人中心、好友、排行榜和分享按钮。
- 匹配等待页使用像素风收音机循环动图 `public/assets/queue-search.gif`（160×160、24 帧透明背景，由 `.tmp/make-queue-gif.js` 生成），以 `image-rendering: pixelated` 显示，替代旧的 CD 图标与虚线圆环。
- 资料页、好友页、他人资料页使用完整页面（独立地址 `/profile`、`/friends`、`/user/:id`），仍保留单页内的对局 WebSocket，因此可随时收到好友申请与在线邀请；对局页为左对手 / 右自己的双栏卡片，点击对手头像打开小型好友气泡（不占对局版面），弹窗只保留排行榜、分享海报与对局邀请。对局内可直接添加真人或人机好友：真人调用真实接口并实时显示等待/已是好友/自己的状态；人机保持相同按钮与本地「等待验证」状态，不绕过真实用户接口。
- 入口页导航为「排行榜 / 音乐人名册 / 好友 / 问题反馈」，桌面与手机均保持四列单行；顶栏「音乐」「音效」按钮已移除，原规则速览（10 题 / 10 秒 / 先答对 +10）与「入场 / ENTER」「先过这一关」提示已移除，人机校验改为扁平浅色样式，登录/注册/开始匹配顺序保持在 MP3 下方不变。音乐人名册为独立页面 `/artists`，列表无外框、不限高、随整页一直下拉（桌面与手机卡片保持原有像素边框），卡片仅展示资料与「网易云音乐人专页 ↗」链接，不再有「查看歌曲」展开按钮；扁平黑白灰像素风 MP3 播放器位于导航下方、登录卡片上方，空列表时仍占位显示。管理台顶部有「音乐人名册 / 用户管理 / 问题反馈 / 人机难度 / 首页音乐」五个页签；`/songs` 仅维护首页背景音乐，不绑定音乐人。问题反馈页提示也可以加微信 `PA1NK1LLER-` 直接反馈。

## API 一览

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/health` | 服务健康检查，含房间/题包/用户统计 |
| GET | `/api/me` | 当前登录用户、属地、人机校验状态、实时在线/匹配中人数 |
| POST | `/api/enter` | 登录或注册（`mode: login / register`，不传时为兼容的自动模式）；需先通过 Altcha 校验 |
| GET | `/api/profile` | 当前登录用户的资料、战绩、好友关系与在线状态 |
| PATCH / POST | `/api/profile` | 修改当前用户资料 |
| GET | `/api/friends` | 好友列表（含在线状态）与待处理好友申请 |
| GET | `/api/users/search?q=` | 按昵称搜索用户（返回关系状态，不返回微信号） |
| GET | `/api/users/:id` | 查看其他用户公开资料、战绩与好友关系 |
| POST | `/api/friends/requests` | 发送好友申请（双方已有反向申请时会自动通过） |
| POST | `/api/friends/requests/:id/accept` | 同意好友申请 |
| POST | `/api/friends/requests/:id/decline` | 拒绝好友申请 |
| GET | `/api/leaderboard` | 排行榜 |
| POST | `/api/logout` | 清除登录 Cookie |
| GET | `/api/artists` | 当前音乐人名册（含头像、来源与总数统计） |
| GET | `/api/artists/:id/songs` | 音乐人歌曲列表：本站曲库已指定歌曲优先，否则回退网易云热歌 |
| GET | `/api/home-bgm` | 已启用的首页背景音乐列表（最多 20 首，含歌曲元数据、封面与随机起始索引；播放地址不直接暴露） |
| GET | `/api/home-bgm/:id` | 获取指定已启用首页歌曲的完整播放地址（服务端探测并缓存，不截断 10 秒） |
| GET / POST | `/api/feedback/mine`、`/api/feedback` | 当前用户的反馈列表 / 提交反馈 |
| DELETE | `/api/feedback/:id` | 删除自己的反馈 |
| POST | `/api/artists` | 旧增加接口已关闭（统一返回 403 `ADMIN_REQUIRED`）；请使用 `/api/admin/artists` |
| POST | `/api/admin/login` | 管理员登录（账号由环境变量配置） |
| GET | `/api/admin/me` | 当前管理员登录状态 |
| POST | `/api/admin/logout` | 管理员退出 |
| GET | `/api/admin/artists` | 管理员名册列表（含头像、元数据状态与统计） |
| POST | `/api/admin/artists` | 管理员导入歌手：`input/text/link/name` 可传整段分享文本、短链或主页链接 |
| DELETE | `/api/admin/artists/:id` | 管理员软删除歌手 |
| POST | `/api/admin/artists/refresh` | 管理员强制刷新全部歌手元数据 |
| POST | `/api/song-admin/login` / `/api/song-admin/logout` | 首页音乐维护台登录 / 退出：独立歌曲维护账号或主管理员账号均可直接登录（独立账号需环境变量启用） |
| GET | `/api/song-admin/me` | 当前歌曲维护台或主管理员会话 |
| GET / POST | `/api/admin/songs` | 歌曲维护台曲库列表 / 添加歌曲（支持 `artistIds`；不再维护首页背景音乐） |
| POST | `/api/admin/songs/:id/artists` | 调整歌曲所属音乐人 |
| DELETE | `/api/admin/songs/:id` | 从本站曲库删除歌曲 |
| GET / POST | `/api/admin/home-bgm` | 首页音乐维护台账号或主管理员读取首页音乐列表 / 识别并添加首页音乐（≥90 秒、可完整播放、最多 20 首） |
| PATCH / DELETE | `/api/admin/home-bgm/:id` | 首页音乐维护台账号或主管理员启用/停用或删除首页音乐 |
| GET | `/api/admin/users` | 主管理员查看用户、资料与实时在线/游戏中/离线状态（不返回密码） |
| GET | `/api/admin/feedback` | 主管理员查看反馈与待处理/已回复统计 |
| POST / DELETE | `/api/admin/feedback/:id/reply`、`/api/admin/feedback/:id` | 回复 / 删除反馈 |
| GET / PUT | `/api/admin/settings/bot` | 读取 / 保存人机难度预设（easy / normal / hard） |
| GET | `/api/share` | 分享二维码 |
| GET | `/api/altcha/challenge` | 获取 Altcha 挑战 |
| POST | `/api/verify` | 校验 Altcha 并签发通行证 Cookie |
| WebSocket | `/ws` | 对局协议（需登录 Cookie）；含 `friend:updated`、`friend:request`、`invite:*`、`rematch:invite/accept/decline/cancel/expired`、`postgame:leave/closed` 等社交/邀请/赛后事件 |

## 测试

```powershell
npm run test:scoring       # 确定性计分测试：先答对 +10、后答对 +6、答错 0、结算胜负
npm run test:roster        # 音乐人名册种子与热门前五抽取
npm run test:admin         # 管理员登录隔离、分享文本/短链导入、头像入库、软删除与退出
npm run test:admin-ui      # 管理台页面 DOM：登录、名册、用户管理、问题反馈回复、人机难度、首页音乐增删/启停、退出
npm run test:library-admin # 歌曲维护台权限（含首页音乐维护与主管理员直登）、歌曲入库/音乐人归属、首页音乐添加与≥90 秒校验/启停/删除、反馈闭环、用户管理与人机设置
npm run test:songs-ui      # 首页音乐维护台页面 DOM：登录、只调用首页音乐接口、添加无艺人绑定、搜索、启停、删除与退出
npm run test:audio         # 音频探测：状态码/类型/字节/时长校验、缓存/合并/并发、坏歌替换与浏览器报错重试
npm run test:prepare       # 音频准备协议：双方 ready 才开题、超时重试、旧 attempt 防护、重试上限
npm run test:proxy         # 可信代理真实 IP：X-Forwarded-For、单 IP 30 连接、地区解析
npm run test:integration   # 真实 Altcha + 两个 WebSocket 客户端完整对局（含好友邀请、再战第二局、赛后聊天/离开、资料与排行榜）
npm run test:bot           # 人机兜底、在线人数、取消匹配不触发人机、离场判负、即时揭晓、人机赛后聊天/10 秒离开/再战自动接受
npm run test:home-audio    # 首页音乐 UI：扁平黑白灰 MP3 始终显示、随机起始/完整播放、上一首/下一首/列表弹窗、20 段进度/10 格音量、空态、切页不暂停/对局暂停、音效开关与本地偏好
npm run test:ui            # jsdom 前端冒烟：登录注册、资料/好友、问题反馈、独立名册（无歌曲展开）、游戏页、结算浮层与继续聊天、再战邀请、分享海报
npm test                   # 依次运行全部测试
```

注意：`test/integration.js` 会自己启动一个临时游戏服务（使用 `.tmp/` 下的临时 SQLite 数据库）并连接本机 3456 的 MFC；如果 3456 未启动，它也会尝试启动 MFC。测试会消耗真实 MFC 请求并等待完整的 10 题流程。

本次已实际验证：

- `test/scoring.js`：通过，覆盖先后答对、答错、超时、平局和结算。
- `test/audio-probe.js`：通过。覆盖 206/200、音频/octet-stream、无 Content-Length、重定向、HTML/JSON 错误响应、短内容、超时、慢响应；验证缓存、force、in-flight 合并、并发上限，以及探测失败/浏览器 `audio_error` 后的坏歌替换。
- `test/audio-prepare.js`：通过。覆盖双方都 ready 才发 `question:start`、服务端看门狗超时后重新探测并只接受新 `attempt` 的 ready、客户端 `audio_error` 后强制刷新并重试、旧 `attempt` 的上报无效，以及重试达到 `PREPARE_MAX_ROUNDS` 后终止本局。
- `test/proxy-ip.js`：通过。使用本地反向代理覆盖 `X-Forwarded-For`，验证代理传递的真实 IP 用于 WebSocket 单 IP 30 连接限制和省份解析：客户端 A 前 30 个通过、第 31 个被 1013 关闭；同一代理下客户端 B 独立获得 30 个连接；关闭后额度释放；`223.5.5.5` 解析为浙江。
- `test/postgame-room.js`：通过。覆盖一方离开保留房间、最后一人离开删房、掉线/认输只读赛后、聊天重置空闲计时、空闲超时通知并删房、人机房可发言但无自动回复、人机 10 秒离开后保留历史并随空闲清理。
- `test/integration.js`：通过。覆盖真实 Altcha 求解、未登录 WebSocket 401、显式登录/注册模式、重复注册拒绝、缺失资料校验、密码错误提示、自动模式兼容、资料修改、属地注入、排行榜初始为空、排队/取消、双人匹配、10 题、聊天限频、结算计入排行榜与胜率、退出登录等；并验证独立资料、昵称搜索不泄露微信号、好友申请/接受及 WebSocket 好友事件、好友在线状态、查看好友资料与战绩、非好友不能邀请、在线邀请/拒绝/接受后进入同一对局、好友再战第二局（双方在同一房间、比分从 0:0 重置、计入两场）、再战邀请取消/拒绝/过期、赛后继续聊天、一方离开后通知并禁止继续聊天。
- `test/bot-presence.js`：通过。覆盖 `/api/health` 与 `/api/me` 的在线人数、匹配队列人数、取消匹配不触发人机、单人等待超过阈值后自动匹配人机、作答后立即返回个人 `answer:result`（正确/错误都与最终揭晓一致）、人机追答、先/后手计分、双方作答后即时揭晓、离场判负、人机本身不进入排行榜（真人场次正常记录）、人机赛后聊天只回显不回复、等待 `BOT_POSTGAME_WAIT_MS` 后自动离开（玩家保留只读历史房间并禁用聊天）、10 秒内邀请再战人机自动接受并复用同一房间开始第 2 局。
- `test/ui-smoke.js`：通过。覆盖登录/注册页签切换、登录只显示昵称密码、注册全字段与注册后立即登录、独立资料页默认只读/不聚焦输入框/展开编辑后取消或保存、个人战绩、好友页签/搜索/申请/查看他人战绩/添加好友/在线邀请与拒绝/收到邀请弹窗、排行榜弹窗与综合分、游戏页对手左/自己右布局、年龄/性别/地区下一行的微信号及点击复制、真实在线人数 +10 的显示、首次点击解锁音频与跨题复用同一个 `Audio` 元素、作答后个人即时反馈（含答错立即提示）、完整答案不提前揭晓、`question:complete` 即时揭晓、左右聊天、结果浮层、继续聊天与查看结算切换、对手头像好友气泡与添加好友、再战邀请/取消/拒绝/接受及第二局界面重置、人机好友按钮本地等待状态、人机赛后聊天/邀请再战/10 秒后离开与中性提示、对手离开后只读历史聊天且不自动弹结算、空闲超时回首页提示、分享海报与下载、退出后重新登录。
- `test/home-audio-ui.js`：通过。覆盖首页四列单行导航、规则/入场提示已移除、顶栏音乐与音效按钮已移除、浅色人机校验、扁平黑白灰 MP3 位于导航下方且紧邻入口卡片、空态不隐藏、20 段进度与 10 格音量、随机起始、播放/暂停、上一首/下一首、列表弹窗、点当前歌曲不反向暂停、完整播放（不截断 10 秒）、切到名册页不暂停/返回首页续播、播放失败自动切下一首、MP3 栏音效开关与本地偏好。
- `test/home-audio-empty.js`：通过。覆盖没有已启用首页音乐时 MP3 仍显示 `EMPTY` 占位、按钮禁用、进度与音量像素段仍渲染。
- `test/bgm-screen.js`：通过。覆盖切到首页/队列/名册/反馈/资料/好友/用户页背景音乐不暂停，仅进入对局自动暂停并保留续播意图，离开对局后自动恢复。
- `test/admin-ui.js` / `test/library-admin.js` / `test/songs-ui.js`：通过。覆盖主管理台首页音乐页签添加/重复拒绝/时长不足拒绝/启用停用/删除；独立歌曲维护账号与主管理员均可维护首页背景音乐（主管理员可直接从 `/songs` 登录）；`/songs` 首页音乐维护台只调用首页音乐接口、无音乐人绑定、添加/搜索/启停/删除与退出；并回归名册、用户、反馈、人机难度、曲库入库与音乐人归属。
- `test/leaderboard.js`：通过。验证综合分 `胜率 × 局数 ÷ (局数 + 2)` 的计算、零局排除、1 局 100%（33.3）排在 10 局 90%（75）之后，以及 `winRate` 仍同步返回。
- **最新验证（首页扁平黑白灰 MP3 + 首页音乐维护台 + 反馈提示 + 音效）**：`scoring`、`leaderboard`、`artists-roster`、`admin`、`admin-ui`、`library-admin`、`songs-ui`、`audio-probe`、`audio-prepare`、`proxy-ip`、`postgame-room`、`integration`、`bot-presence`、`home-audio-ui`、`home-audio-empty`、`bgm-screen`、`ui-smoke` 全部通过（Node.js 22.20，17 套）；本机 MFC 的 `/song/url/v1` 返回 404 时，`music.js` 自动回退到 `/song/url`（128kbps），线上仍优先使用 `/song/url/v1`。首页音乐识别兼容网易云 `/song/detail` 的 `duration` 与 `dt` 字段，并要求可完整播放且时长 ≥ 90 秒。
- **管理员后台与名册**：通过。管理台 URL 为 `/admin.html`；测试覆盖管理员登录/退出、普通用户与管理员会话隔离、粘贴分享文本或短链解析、重复导入 409、非法域名 400、导入后歌手头像写入 SQLite 并在管理台和用户端渲染、删除后从名册移除、旧普通用户提交接口返回 `POST /api/artists` 403；本地与公网名册头像接口可读取；名册种子校验覆盖删除项、新增项、Taco 正确 ID、热门前五随机抽取与名称/ID 唯一性。
- **真实浏览器验证（赛后只读改造前的基线）**：使用独立本地测试库与服务（`127.0.0.1:3200`）+ 真实 Chrome 跑完了完整社交/对局流程：注册登录、独立资料页（打开与展开编辑均不聚焦输入框）、好友搜索/申请/通过、在线邀请/接受、局内微信号真实剪贴板复制、好友气泡、真人双人 10 题 + 赛后聊天、同房再战第二局、离开后禁聊、资料与好友页战绩、人机同按钮/局内与赛后聊天只回显不回复/10 秒内未发再战邀请则人机自动离开/10 秒内邀请再战则自动接受并在同房间开始第二局、移动端资料/好友/名册。共 **60 项检查全部通过**，生成 **30 张**真实浏览器截图与 `output/playwright/real-e2e/report.json`（3 条初始登录探测的预期 409 控制台记录，无页面异常、无 WS 错误）。`design/friends-profile/screenshots/` 也已用更新后的静态预览重新生成。生产站点未改动。
- **真实浏览器验证（首页扁平黑白灰 MP3 / 首页音乐维护台）**：在本地 3100（`0.0.0.0:3100`，`DEV_SKIP_CAPTCHA=true`，使用本地真实 SQLite 与本地 MFC）使用真实 Chrome 验证：桌面与 390px 手机导航均四列单行、无横向溢出、无规则/入场提示、顶栏音乐与音效按钮已移除、扁平黑白灰 MP3 在导航下方且空列表仍显示 `EMPTY`，登录与开始匹配仍在 MP3 下方；`/songs` 的「主管理台」链接指向 `/admin.html`、页面无艺人选择器、主管理员可直接登录；通过页面添加真实网易云歌曲「起风了」（5:26）成功，首页列表切歌后显示 `PLAY` 与「正在播放 · 点击暂停」，验证后删除临时歌曲并恢复本机原有首页音乐。真实浏览器截图见 `.tmp/pw/home-music-check/` 与 `design/friends-profile/screenshots/flat-home-*.png`。未部署生产。
- **匹配等待页动图（本轮）**：真实 Chrome 检查 `http://127.0.0.1:3100` 的等待页：`queue-search.gif` 自然尺寸 160×160、以 `image-rendering: pixelated` 显示为 168×168，两个时间点截图不同（动画生效），无资源加载失败；`public/index.html` 与 `public/style.css` 已切到新动图，旧 CD/虚线圆环已移除。

## 配置

复制 `.env.example` 为 `.env` 后按需修改；项目自带极简 `.env` 读取，不依赖 dotenv。常用项：

| 变量 | 默认 | 说明 |
| --- | --- | --- |
| `HOST` / `PORT` | `127.0.0.1` / `3000` | 游戏服务监听地址 |
| `MUSIC_API_BASE` | `http://127.0.0.1:3456` | MFC 音乐 API 地址 |
| `ALTCHA_HMAC_KEY` | 开发默认值 | **上线必须改** |
| `SESSION_SECRET` | 开发默认值 | **上线必须改** |
| `COOKIE_SECURE` | `false` | HTTPS 部署时设为 `true` |
| `DEV_SKIP_CAPTCHA` | `false` | 仅开发调试可跳过校验 |
| `DB_PATH` | `data/udg.sqlite` | SQLite 数据库路径 |
| `USER_COOKIE_SECONDS` | `2592000`（30 天） | 登录 Cookie 有效期 |
| `PASSWORD_MIN` / `PASSWORD_MAX` | `4` / `64` | 密码长度 |
| `TRUST_PROXY` | `false` | 位于可信反向代理后时设为 `true`。HTTP 地区解析和 WebSocket 单 IP 连接限制都会读取 `X-Forwarded-For` 最右侧地址；仅信任代理覆盖/追加的真实地址，禁止在直连公网时开启 |
| `REGION_OVERRIDE` | 空 | 强制属地（联调/测试用），例如 `浙江` |
| `LEADERBOARD_LIMIT` / `LEADERBOARD_MIN_GAMES` | `50` / `1` | 排行榜条数与上榜最少场次 |
| `LEADERBOARD_SAMPLE_WEIGHT` | `2` | 综合分样本权重：`胜率 × 局数 ÷ (局数 + 权重)`；权重越大越偏向多局样本 |
| `PACK_TARGET` | `3` | 内存中预生成题包目标数量 |
| `PACK_REFILL_IDLE_MS` / `PACK_RETRY_MS` | `15000` / `5000` | 题包补充的节流与失败重试间隔 |
| `ARTIST_CATALOG_TTL_MS` | `1800000`（30 分钟） | 歌手歌曲缓存时长 |
| `ARTIST_HOT_SONG_LIMIT` | `5` | 每位歌手保留的热门前 N 首可用歌曲，题包从中随机抽 1 首 |
| `QUESTION_COUNT` / `OPTION_COUNT` | `10` / `4` | 题数与选项数 |
| `ANSWER_MS` / `REVEAL_MS` | `10000` / `2500` | 作答时长 / 揭晓后进入下一题的停留时长 |
| `FIRST_CORRECT` / `LATER_CORRECT` | `10` / `6` | 先/后答对得分 |
| `CLIP_START_SECONDS` / `CLIP_SECONDS` | `8` / `10` | 试听片段起点与时长 |
| `AUDIO_PROBE_ENABLED` | `true` | 是否在准备题目时探测音频 URL；设为 `false` 可跳过（压测脚本默认关闭以保持历史口径） |
| `AUDIO_PROBE_TIMEOUT_MS` / `AUDIO_PROBE_BYTES` | `2500` / `131072` | 探测超时与读取字节数（Range 请求只读开头） |
| `AUDIO_PROBE_MIN_DURATION_SECONDS` | `18` | 探测时解析音频总时长并确认至少覆盖 8s 起点 + 10s 片段；无法解析时放行，由浏览器端二次校验 |
| `AUDIO_PROBE_CONCURRENCY` | `4` | 同时进行的音频探测数 |
| `AUDIO_PROBE_CACHE_TTL_MS` / `AUDIO_PROBE_NEGATIVE_TTL_MS` | `60000` / `60000` | 探测结果缓存与失败缓存时长 |
| `AUDIO_PREPARE_MAX_CANDIDATES` / `AUDIO_PREPARE_BUDGET_MS` | `4` / `8000` | 单题准备最多尝试的音频候选数/总预算 |
| `PREPARE_WAIT_MS` / `PREPARE_MAX_ROUNDS` | `8000` / `3` | 等待所有真人音频 ready 的看门狗时长 / 单题最多自动准备轮数（超时不会强制开题，而是重新探测并重发题） |
| `PREPARE_TIMEOUT_MS` | `1500` | 旧配置兼容项；新流程不再使用「到点强制开题」 |
| `PUBLIC_BASE_URL` | 空（按请求 Host 推断） | 分享二维码指向的站点根地址；公网部署时设为如 `https://your-domain.com` |
| `ADMIN_USERNAME` / `ADMIN_PASSWORD` | 见配置 | 管理台登录账号 |
| `SONG_ADMIN_USERNAME` / `SONG_ADMIN_PASSWORD` | 空（未启用） | 首页音乐维护台 `/songs` 的独立账号；两者都配置后才可用独立账号登录，主管理员也可用主管理员账号直接登录 |
| `ADMIN_COOKIE_SECONDS` | `28800` | 管理员会话有效期（秒） |
| `ARTIST_METADATA_BACKFILL` | `true` | 启动时后台补齐/刷新歌手头像与简介元数据（失败不影响启动） |
| `BOT_AFTER_MS` | `10000` | 单人排队等待多久后自动匹配人机；取消匹配会取消该兜底 |
| `BOT_ACCURACY` | `0.65` | 人机答题正确概率（0–1） |
| `BOT_ANSWER_MIN_MS` / `BOT_ANSWER_MAX_MS` | `2500` / `7500` | 人机作答延迟范围（毫秒） |
| `BOT_FOLLOW_UP_MS` | `1000` | 真人先答对后，人机补答的延迟（毫秒） |
| `BOT_POSTGAME_WAIT_MS` | `10000` | 人机正常结束后等待玩家发起再战邀请的时间（毫秒）；超时后人机自动离开，玩家留在只读历史房间 |
| `BOT_REMATCH_ACCEPT_MS` | `600` | 人机收到再战邀请后自动接受的延迟（毫秒） |
| `INVITE_TTL_MS` | `30000` | 好友在线邀请的有效期（毫秒）；超时后自动失效并通知双方 |
| `REMATCH_TTL_MS` | `30000` | 真人局赛后「再来一局」邀请的有效期（毫秒）；超时双方恢复可再邀请状态 |
| `POSTGAME_IDLE_MS` | `300000` | 赛后房间无人活动的自动清理时间（默认 5 分钟）；发消息会重置计时，最后一人退出/断线立即清理 |

初始音乐人种子在 [artists-seed.js](artists-seed.js) 中维护，只在 `artists` 表为空时导入 SQLite；之后名册以数据库为准。前端「音乐人名册」仅浏览；站方通过 `/admin.html` 登录管理台维护歌手、头像与链接，变更后自动清理缓存并补充题包。缓存：音乐人歌曲 30 分钟、歌曲 URL 5 分钟。

## 目录

- [server.js](server.js)：HTTP API、Altcha、Cookie、WebSocket 接入
- [library.js](library.js)：本站曲库、音乐人歌曲归属、首页背景音乐、问题反馈、人机难度设置与后台查询
- [auth.js](auth.js)：SQLite 用户表、密码哈希、会话、资料、属地识别、排行榜
- [validation.js](validation.js)：昵称/密码/资料校验
- [game.js](game.js)：队列、房间、人机兜底、在线人数、题目流程、即时揭晓、计分、聊天、离场判负、结算入榜、赛后聊天与同房间再战
- [packs.js](packs.js)：后台预生成题包队列
- [music.js](music.js)：MFC API 调用、歌手/歌曲解析、歌曲过滤、题目与首页背景音乐 URL 获取与缓存
- [artists.js](artists.js)：音乐人名册 SQLite 表、种子同步、提交校验与统计
- [artists-seed.js](artists-seed.js)：初始 80 位音乐人种子（名称 + 网易云歌手 ID；线上经管理台维护后约 95 位）
- [audio-probe.js](audio-probe.js)：音频 URL Range 探测、结果缓存/并发限制；支持首页背景音乐严格时长校验（≥90 秒）
- [questions.js](questions.js)：出题与干扰项、洗牌袋
- [config.js](config.js)：配置与音乐人种子加载
- [music-server.js](music-server.js)：启动 MFC 独立进程
- [scripts/dev.js](scripts/dev.js)：同时启动音乐与游戏服务
- [public/index.html](public/index.html)、[public/app.js](public/app.js)、[public/style.css](public/style.css)：用户端前端
- [public/admin.html](public/admin.html)、[public/admin.js](public/admin.js)、[public/admin.css](public/admin.css)：独立管理台（`/admin.html`）
- [public/songs.html](public/songs.html)、[public/songs.js](public/songs.js)：首页音乐维护台（`/songs`，仅维护首页背景音乐，不绑定音乐人）
- [public/assets/queue-search.gif](public/assets/queue-search.gif)：匹配等待页像素收音机循环动图
- [artist-link.js](artist-link.js)：网易云分享文本/短链/主页链接解析与域名白名单
- [test/scoring.js](test/scoring.js)、[test/artists-roster.js](test/artists-roster.js)、[test/admin.js](test/admin.js)、[test/admin-ui.js](test/admin-ui.js)、[test/library-admin.js](test/library-admin.js)、[test/songs-ui.js](test/songs-ui.js)、[test/audio-probe.js](test/audio-probe.js)、[test/audio-prepare.js](test/audio-prepare.js)、[test/leaderboard.js](test/leaderboard.js)、[test/proxy-ip.js](test/proxy-ip.js)、[test/integration.js](test/integration.js)、[test/bot-presence.js](test/bot-presence.js)、[test/home-audio-ui.js](test/home-audio-ui.js)、[test/home-audio-empty.js](test/home-audio-empty.js)、[test/bgm-screen.js](test/bgm-screen.js)、[test/ui-smoke.js](test/ui-smoke.js)：计分、名册、管理员导入/权限与 DOM、首页音乐维护台/首页音乐/反馈/用户/人机设置接口与 DOM、首页播放器空态/切页行为与音效、音频探测与准备协议、排行榜综合分、可信代理真实 IP、端到端、人机/在线人数/离场判负与前端冒烟测试
- [test/stress.js](test/stress.js)、[docs/stress-test-report.md](docs/stress-test-report.md)：压测脚本与报告（支持 `STRESS_TRUST_PROXY=true` 模拟代理传递真实 IP）
- [docs/design-and-architecture.md](docs/design-and-architecture.md)：方案文档
- [docs/mfc-api-test-report.md](docs/mfc-api-test-report.md)：MFC API 实测记录
- [design/friends-profile/](design/friends-profile/)：个人资料 / 好友 / 在线邀请的静态设计预览（`index.html`、`README.md`、`screenshots/`；演示数据并非真实用户，带“演示预览 · 非真实用户数据”提示条，已重新生成截图）

## 已知限制 / 上线前必须处理

1. **音乐版权与合规**：MFC 是第三方非官方项目，歌曲默认多为试听片段；正式运营前需确认音乐授权、平台条款与商用合规。不要把试听链接当作可商用音频源。
2. **反作弊**：题目和正确答案只在服务端；但当前没有处理「抓包听音频识别」「多开」等高级作弊。上线前建议加行为风控、答题时间异常检测与更严格的房间生命周期。
3. **Altcha 密钥**：默认值是开发占位符，上线必须替换为强随机值；同时建议加登录/注册限流。
4. **聊天审核**：当前没有敏感词库和举报/封禁体系；上线前接入内容安全。
5. **状态与扩容**：队列、房间、分数、题包、缓存都在单进程内存中；用户和战绩在 SQLite。只支持单实例；扩容到多实例需要 Redis + 粘性会话/共享状态。
6. **音频自动播放**：部分浏览器/无痕模式仍可能拦截；前端已改为首次点击时解锁并复用同一个 `Audio` 元素，减少后续题目的点击，仍保留「点击播放」降级。iOS/微信内置浏览器建议真机验证一次。
7. **微信号**：会展示给本局对手并随资料持久化在 SQLite；不填则不在对局页显示。当前没有找回密码/注销账号功能，请勿填写敏感信息。
8. **属地识别与真实 IP**：`geoip-lite` 是离线库，对 127.0.0.1、内网 IP 或库中缺失的 IP 显示「未知」；在反向代理后需设置 `TRUST_PROXY=true`。开启后，地区解析和 WebSocket 单 IP 连接限制（默认每 IP 30 个）都使用 `X-Forwarded-For` 最右侧地址；代理必须覆盖或追加真实客户端地址，且游戏服务应只监听回环/内网，不能直接暴露公网，否则客户端可伪造 IP 绕过连接限制并伪造属地。多级代理（如 CDN + Nginx）时最右侧可能不是终端用户，需要额外配置真实 IP 头或调整信任跳数。其包元数据要求 Node >=24，本机 Node 22.20 实测可加载并返回省份；如遇兼容问题可升级 Node 24。
9. **会话退出**：登录 Cookie 为无状态签名令牌，退出登录只清除浏览器 Cookie，不维护服务端黑名单；如需强制失效需轮换 `SESSION_SECRET` 或引入会话表。
10. **分享二维码地址**：公网部署必须设置 `PUBLIC_BASE_URL`；反代部署时项目也会读取 `X-Forwarded-Proto` 和 `Host`，但显式配置更稳妥。海报中的二维码只指向首页，不含个人资料或战绩参数。
11. **海报保存**：桌面端通过下载保存 PNG；部分手机浏览器不响应 `a.download`，可长按预览图保存。
12. **真实浏览器验证**：除接口和 jsdom 测试外，已在本地用 Playwright 驱动真实 Chrome 跑通双人真人局、邀请、好友、资料、再战、人机局和移动端视口，并生成 `output/playwright/real-e2e/` 截图与报告；测试环境使用独立测试库，不影响正式站点。上线前仍建议在目标手机和浏览器上做一次人工验收。
13. **人机兜底**：只在玩家单人等待超过 `BOT_AFTER_MS`（默认 10 秒）后触发；人机有自己的昵称/属地/答题节奏，但没有账号、本身不计入排行榜；真人完成的人机局仍按正常结算计入该真人的场次/胜率。人机局与真人局使用同一套计分、揭晓和赛后流程：正常结束后可继续聊天（人机不回复），`BOT_POSTGAME_WAIT_MS`（默认 10 秒）内未发起再战则人机自动离开并关闭聊天（玩家留在只读历史房间）；期间邀请再战则人机自动接受。页面顶部显示的是当前已登录 WebSocket 连接数（包含对局中用户）+ 10 的展示值，不是全站注册用户数；真实在线数以服务端广播和 `/api/health` 为准。
