# UDG 音乐比赛网站：账号 / 排行榜 / 题包 + 管理台 / 人机兜底 / 好友与邀请版方案（v4.7）

> 目标：两个人打开网页（移动优先），通过人机校验，用昵称 + 密码登录或注册并填写资料，立即匹配；无人时等待超时自动匹配人机，打完 10 题看胜负，可查看排行榜、在独立资料页编辑资料、搜索/添加好友、查看对方战绩、邀请在线好友对局；真人局结算后可继续聊天并在同一房间再战，对局中也可直接点对手头像加好友，首页可听管理员维护的网易云完整歌曲，最后分享海报。
> 原则：单页用户前端（社交功能使用独立 History 路由，不打断对局 WebSocket）+ 独立管理台、单进程后端、SQLite 存账号/战绩/好友关系/对局历史/音乐人名册与头像；队列、房间、题包、在线状态与邀请仍在内存，先跑通再扩展。

## 1. 范围

**做：**

- Altcha 人机校验后，入口提供「登录 / 注册」两个页签：登录只填昵称 + 密码；注册需填写昵称、密码、年龄、性别（男 / 女 / 其他 / 保密）、微信号（选填），注册成功立即登录。不再区分游客与注册入口。
- 登录仅校验已有账号，账号不存在或密码错误统一提示「账号不存在或密码错误」；注册时昵称重复提示「昵称已被注册，请直接登录或更换昵称」。`/api/enter` 未传 `mode` 时保留旧的自动登录/注册兼容逻辑。
- 登录后入口页显示账号摘要、属地、个人中心、好友、排行榜、退出登录、分享按钮。
- 按公网 IP 离线识别中国省份；识别不到显示「未知」。
- 双人实时匹配；单人等待超过 `BOT_AFTER_MS`（默认 10 秒）自动匹配人机，取消匹配后不会触发人机；对局页左对手、右自己；微信号以 `wechat:xxx` 展示在各自年龄/性别/属地下一行（完整显示不省略、未填写不显示），点击或触摸整行复制微信号。
- 页面实时显示「在线（真实在线连接数 + 10）」与匹配中人数；+10 仅在前端展示，服务端广播和统计仍为真实在线数。一方断线/主动离场时，留场者直接判胜并正常结算（MVP 不做断线重连）。
- 每题 10 秒，听 10 秒试听片段，4 个歌名选项；先答对 +10，后答对 +6，答错/超时 0；10 题后结算。
- 独立资料页 `/profile`（完整页面，不弹窗、不自动聚焦输入框，打开时只读展示资料与战绩，点击「编辑资料」才编辑）；好友页 `/friends`（我的好友 / 搜索玩家 / 好友申请），他人资料页 `/user/:id`（公开资料、战绩、好友关系），三个地址都保留同一个对局 WebSocket 连接。
- 好友：按昵称搜索已注册用户，发送/接受/拒绝好友申请（互为反向申请时自动成为好友），好友列表显示在线/空闲/对战中/离线状态；接口不返回其他人的微信号。
- 在线邀请：仅好友可邀请，目标必须在线且空闲；邀请有效 30 秒（`INVITE_TTL_MS`），对方同意后双方直接进入同一房间，拒绝/取消/超时/状态变化时通知双方关闭邀请；发起方在排队、对局或已有待处理邀请时不能发起。
- 好友对局（在线邀请）直接以空房间开局，不发送 `match:found`；属于正常真人局，结束后可进入赛后阶段并计入战绩。
- 真人局 10 题正常结束后保留房间进入赛后阶段：双方可继续聊天，任意一方可发起「再来一局」，对方接受后在同一房间重置比分/题目并从第 1 题开始第 2 局；任意一方离开或断开时清理其再战邀请，另一方保留只读历史房间（聊天/再战禁用、不自动弹结算），直到最后一人退出/断线或房间空闲超过 `POSTGAME_IDLE_MS`（默认 5 分钟，发消息重置计时）才删除。
- 人机局 10 题正常结束后同样保留房间进入赛后阶段：玩家可继续发消息，人机不回消息；`BOT_POSTGAME_WAIT_MS`（默认 10 秒）内玩家点击「再来一局」即向人机发起再战邀请，人机在 `BOT_REMATCH_ACCEPT_MS`（默认 600 毫秒）后自动接受并在同一房间开始下一局；超过 10 秒未发起再战邀请时人机自动离开，玩家留在只读历史房间（聊天禁用、保留历史、不自动弹结算），房间随空闲超时清理。人机中途离场判负仍立即清理房间。
- 对局页面不新增常驻好友条：点击对手头像打开小型好友气泡（头像下方/侧边），显示关系状态与「添加好友」按钮；真人调用真实好友接口，人机保持相同按钮并在本地显示「等待验证」，不绕过真实用户接口。
- 音乐人名册运行时以 SQLite `artists` 表为准：`artists-seed.js` 只在空库时首次导入 80 位种子音乐人（线上经管理台维护后约 95 位）；每局 10 位不同音乐人、每位 1 首歌（从该歌手热门歌曲前 5 首可用歌曲中随机抽取）；后台预生成题包，洗牌袋避免近期重复。
- 独立管理台 `/admin.html`：管理员登录后粘贴网易云歌手分享文本/主页链接即可导入歌手，自动写入头像与简介元数据，支持删除与刷新头像；头像同时展示在管理台和用户端名册（缺图回退首字）。旧 `POST /api/artists` 已关闭。
- 入口页可查看音乐人名册（含头像），仅支持浏览；用户端以卡片大页展示头像、名字、网易云 ID、别名、歌曲数量与专辑数量，并提供跳转网易云音乐人专页的链接，不提供移除按钮；移动端每行显示两张卡片，缩短页面长度。
- 首页背景音乐由首页音乐维护台 `/songs` 或主管理台 `/admin.html` 的「首页音乐」页签维护（最多 20 首，仅接受可完整播放且时长 ≥ 90 秒的网易云歌曲）；`/songs` 不再绑定音乐人，独立歌曲维护账号与主管理员都可直接登录。入口导航下方、登录卡片上方放置始终可见的**扁平黑白灰像素风 MP3 播放器**，支持随机起始、完整播放、播放/暂停、上一首/下一首、歌曲列表、20 段像素进度条与时间、10 格音量条、MP3 栏内 `SFX` 音效开关、播放失败自动切歌；用户主动播放后切换排行榜/名册/好友/反馈/资料等页面**不暂停**，仅匹配进入对局时自动暂停、返回首页自动续播；没有已启用歌曲时显示 `EMPTY` 空态，仍不隐藏播放器。
- 顶栏「音乐」「音效」按钮已移除、入场/ENTER 与「先过这一关」提示已移除、人机校验采用扁平浅色主题，登录/注册/开始匹配顺序保持在 MP3 下方不变；音效开关位于 MP3 播放栏内（`SFX` / `OFF`），音效使用 Web Audio API 实时合成短音效（无外部音频文件），覆盖点击、匹配、答题、结算、邀请、消息、复制等关键事件；首页音乐与游戏歌曲使用独立播放器，音效不阻塞或替换答题歌曲。
- 首页音乐维护台 `/songs` 使用独立账号 `SONG_ADMIN_USERNAME` / `SONG_ADMIN_PASSWORD`，主管理员账号也可直接登录；只维护首页背景音乐（添加/启停/删除，不绑定音乐人），不能访问用户管理、反馈管理与人机设置。
- 答题页文字聊天：对手消息靠左、自己的消息靠右。
- 结算以浮层显示在答题页上方，展示双方总分、每题对错与得分、昵称与微信号；「继续聊天」会收起浮层并保留房间/聊天/查看结算入口；真人可发起再战（`rematch:*` 协议），同房间进入下一局；人机正常结束也可在 10 秒内发起再战，由人机自动接受；对手离开时关闭聊天/再战但保留只读历史，不自动弹结算；人机等待 10 秒后离开且保持中性提示「对方已离开」。结算后计入排行榜（场次、胜场、胜率）。
- 底部和结算页可生成带本站二维码的 PNG 分享海报。
- 单页原生前端，大量交互和展示放前端。

**不做：**

  - 找回密码、注销账号、用户头像上传、邮箱/手机验证。
- 游客模式、自定义房间、群聊、屏蔽/拉黑、删除好友界面（数据模型保留关系，后续再加）。
- 表情、图片、语音聊天。
- 断线重连、掉线恢复。
- 完整歌曲播放、高音质。
- 微信小程序、Redis、多实例（后续再加）。

## 2. 技术选型

- **Node.js 22+**：使用内置 `node:sqlite`；MFC 4.42.1 也要求 Node 22+。本机全局默认 Node 20，需要切换或使用 `.tmp/node22` 便携版。
- **后端**：Express（静态托管 + HTTP API）+ `ws`（原生 WebSocket，JSON 协议）。
- **前端**：用户端 `public/index.html` + `public/app.js` + `public/style.css`；管理台 `public/admin.html` + `public/admin.js` + `public/admin.css`；原生 JS，无构建工具。
- **账号与名册存储**：SQLite（`data/udg.sqlite`），表 `users` 保存昵称、scrypt 密码哈希与盐、年龄、性别、微信号、属地、场次、胜场、时间戳；`friend_requests` 保存好友申请（pending/accepted/declined，防重复与状态校验）、`friendships` 保存好友关系、`match_history` 保存每局每人的对手/比分/胜负/是否离场（用于战绩与近期状态）；表 `artists` 保存音乐人名册（名称、网易云歌手 ID、来源、提交者、头像、别名、简介、元数据状态、歌曲数量、状态与时间戳，删除为 `status='deleted'` 软删除）。战绩统计在结算时更新 `users.games_played/wins`，排行榜仍然只看历史累计。
- **会话**：`HttpOnly` 签名 Cookie `udg_user`（HMAC-SHA256，默认 30 天）；Altcha 通行证 Cookie `udg_pass`（30 分钟）；管理员使用独立签名 Cookie `udg_admin`（默认 8 小时）。
- **属地**：`geoip-lite` 离线库；`TRUST_PROXY=true` 时从 `X-Forwarded-For` 最右侧取有效客户端 IP（用于属地和 WebSocket 单 IP 连接限制）；`REGION_OVERRIDE` 用于联调。该开关只应在可信反向代理后开启，且游戏服务不能直接暴露公网。
- **音乐源**：`@mf-creations/neteasecloudmusicapi@4.42.1`，本机独立进程 `127.0.0.1:3456`；只由游戏服调用，前端不直连。
- **人机校验**：Altcha 工作量证明（`altcha-lib` 服务端校验 + 本地化的 `altcha` 组件）；开发环境可跳过。
- **状态**：匹配队列、房间、计时、题包在内存；用户与战绩在 SQLite。
- **部署**：本机 `node server.js`；公网用 Nginx 反向代理并配置 HTTPS/WSS。

## 3. 架构

```text
浏览器（用户端单页原生 JS，无构建）          管理台（/admin.html，独立登录）
Altcha 校验 → 登录/注册页签 → 匹配等待 → 答题 → 揭晓 → 结算        粘贴分享文本/短链 → 解析网易云歌手 → 入库/头像/删除
                    │  原生 WebSocket（JSON）+ REST（账号/资料/排行榜/分享）
                    ▼
游戏服：Node 22 + Express + ws（单进程）
Altcha │ 账号/资料 API │ 队列 │ 房间 │ 计时+判分 │ 聊天限频 │ 预生成题包 │ 管理台 API
SQLite（users：账号+资料+属地+场次/胜场；artists：名册+头像+元数据+软删除）  内存：queue[] + rooms Map + packs[]
                    │  HTTP 127.0.0.1:3456（仅服务端调用）
                    ▼
MFC 网易云 API（本机独立进程，Node 22）
/artist/detail、/search → /artist/top/song → /song/url/v1?level=standard（404 时回退 /song/url?br=128000）→ 试听 URL
                    │
                    ▼
游戏服音频探测（Range GET 开头 128KB，校验状态/类型/字节，缓存+并发限制）
                    │
                    ▼
浏览器 Audio 直接播放音频 URL
```

- 前端只拿选项文本和音频 URL，不拿正确答案。
- 游戏服持有全部房间状态、正确答案和计时；客户端时间只用于展示。
- WebSocket 升级时校验登录 Cookie；未登录直接 401。
- 进入匹配时服务端从账号库读取最新资料；客户端不能通过 `queue:join` 伪造昵称、年龄或微信号。

## 4. 目录结构

```text
udgproject/
├─ server.js          # Express 静态托管 + Altcha/账号/资料/排行榜/分享 API + WebSocket 升级
├─ auth.js            # SQLite 用户表、scrypt、会话、资料、属地、排行榜
├─ validation.js      # 昵称/密码/资料校验
├─ game.js            # 匹配队列、房间、计时、判分、聊天、结算入榜
├─ packs.js           # 题包后台预生成、洗牌袋、取包
├─ questions.js       # 出题、干扰项、候选题
├─ music.js           # 调 MFC、歌手解析与缓存、歌曲过滤、URL 缓存
├─ config.js          # 配置与音乐人种子加载
├─ artists.js         # 音乐人名册 SQLite 表、种子同步、提交校验与统计
├─ artists-seed.js    # 初始 80 位音乐人种子
├─ artist-link.js     # 网易云分享文本/短链/主页解析与域名白名单
├─ package.json
├─ public/
│  ├─ index.html      # 入口/登录注册/账号摘要/匹配/答题/结算/弹窗
│  ├─ app.js
│  ├─ style.css
│  ├─ admin.html      # 独立管理台（/admin.html）
│  ├─ admin.js
│  ├─ admin.css
│  ├─ vendor/         # 本地化的 Altcha 组件脚本
│  └─ fusion-pixel-*.woff2 + 字体许可证
├─ data/udg.sqlite    # 运行时生成
├─ test/              # scoring / roster / admin / integration / ui-smoke 等
└─ docs/
```

## 5. 一局流程

1. **验证**：打开页面，Altcha 通过后 `POST /api/verify`，服务端校验并设置 `httpOnly` 签名 Cookie `udg_pass`，有效期 30 分钟。
2. **登录/注册**：入口默认显示登录页签（仅昵称、密码），切到注册页签才显示年龄、性别、微信号（选填），提交 `POST /api/enter` 并带 `mode: "login" | "register"`。登录只校验已有账号；注册校验资料并创建新用户，成功后直接设置 `udg_user` Cookie 并立即进入已登录状态。属地由服务端根据 IP 解析并写入/更新。
3. **入口页**：显示账号摘要、属地、场次/胜场/胜率；可修改资料、查看排行榜、退出登录、分享。点「开始匹配」进入队列。
4. **匹配**：WebSocket 发 `queue:join`（空载荷，服务端从登录态读取资料）；队列为空回 `queue:waiting`（带 `count` 与 `botAfterMs`），已有等待者则从题包管理器取一包并建房，给双方发 `match:found`；等待达到 `BOT_AFTER_MS` 仍无人时自动创建人机对手并开局，取消匹配会清除人机定时器。连接/断开、入队/离队时向所有在线连接广播 `presence`（`online`、`matching`）。前端 `setOnlineCount(realOnline)` 显示 `realOnline + 10`，控制台/服务端仍为真实在线数。
5. **题包**：后台启动时预生成题包，目标 3 包；每包 10 位不同音乐人、每位从热门歌曲前 5 首可用歌曲中随机抽 1 首；匹配时 `takePack()` 直接取用，取走后异步补包。洗牌袋按当前名册轮转，避免近期重复；生成题包时会跳过已标记的坏歌。通过接口新增音乐人入库后会清理缓存并补充题包。
6. **准备**：服务端解析当前题的可播放 URL（`getPlayableSongUrl` → Range 探测：状态/类型/字节/开头校验，并解析时长确认至少覆盖 `clipStart + clipSeconds`；失败强制刷新同曲一次，仍失败则标记坏歌并从候补替换，受候选数和 8 秒预算限制），再发 `question:prepare` 带音频 URL、`attempt`、起始偏移、片段时长和 `waitMs`。客户端预加载，只有真正可播放（`readyState >= 3`）且时长足够时才回 `question:ready`（带 `attempt`）。服务端等**所有真人**都 ready 才广播 `question:start`，绝不因等待超时而强制开题。看门狗超过 `PREPARE_WAIT_MS`（默认 8 秒）、客户端 `audio_error`、解码失败或时长不足时，服务端清空本轮 ready、发 `question:retry`、强制刷新链接并重新探测，再发新的 `question:prepare`；旧 `attempt` 的 ready/报错被忽略。最多 `PREPARE_MAX_ROUNDS`（默认 3）轮仍失败才结束本局。下一题在进入当前题时后台预取。
7. **作答**：客户端在 `startAt` 后播放 10 秒片段并显示倒计时；点击选项发 `answer`；服务端记录答案和到达时间，先回 `answer:ack`，并立即回只给作答者的 `answer:result`（本人对错、本题得分、当前分数、是否还在等对手）。答对和答错都立即反馈，不等待另一方，也不下发正确答案或歌曲完整元数据。
8. **揭晓**：两人都答完或 10 秒到，服务端发 `question:complete`（正确答案/歌曲、双方选择、本题得分、累计比分、`timedOut`）；`REVEAL_MS`（默认 2.5 秒）后进入下一题。`answer:result` 只用于个人即时反馈，完整揭晓仍只发一次。
9. **结束**：第 10 题揭晓后发 `game:end`（双方得分、胜负、题目回顾、`recorded`、`forfeit`、`reason`、`round`、`postgame`、`chatAvailable`、`rematchAvailable`、`rematchTtlMs`、`opponentIsBot`、`opponentId`）。服务端调用 `auth.recordGame` 给登录玩家记录一场并写入历史，胜者加一胜（平局只加场次），并返回 `recorded`。真人对手断线/主动离场时留场者直接判胜（`forfeit:true`）；人机没有账号，本身不计入排行榜，但真人正常完成的人机局仍计入该真人的场次/胜率。正常结束的真人局保留房间进入赛后阶段（`postgame:true`）；人机正常结束同样保留房间进入赛后阶段并等待再战邀请（`postgame:true`），等待超时后人机自动离开；一方离开后另一方仍只读保留房间，直到其离开/断线或空闲超时（`POSTGAME_IDLE_MS`）才清理；离场局（包括人机中途离场判负）立即清理房间并释放玩家（`postgame:false`）。
10. **赛后聊天**：进入赛后阶段后，双方仍通过 `chat:send` 正常聊天；`chatAvailable` 标明是否可聊。人机局玩家可继续发消息，人机不回复，仅回显玩家自己的消息。一方发送 `postgame:leave`（或断线）后，离开者退出房间并收到 `postgame:left`；另一方收到 `postgame:closed {reason:'opponent_left', chatAvailable:false}`，聊天和再战立即禁用（继续发送聊天会收到 `CHAT_UNAVAILABLE`）。人机房超过 `BOT_POSTGAME_WAIT_MS` 未发起再战邀请时，服务端自动将人机移出房间，玩家收到相同的 `postgame:closed`。此时房间仅保留未离开的一方，前端不自动弹出结算，聊天区保留历史并禁用，提供「查看结算」「再来一局」与返回首页；房间保持到其发送 `postgame:leave`、断线或空闲超过 `POSTGAME_IDLE_MS`（默认 5 分钟，聊天会重置空闲计时）。空闲超时服务端广播 `postgame:expired` 并删除房间，前端回首页提示。
11. **再战**：真人局赛后任意一方可发 `rematch:invite`，服务端以 30 秒（`REMATCH_TTL_MS`）有效期广播 `rematch:sent` / `rematch:invited`（`fromId` 为发起方用户 ID）；对方可 `rematch:respond {accept:true|false}`，也可 `rematch:cancel`，超时得到 `rematch:expired`；任何结果通过 `rematch:cancelled/declined/expired` 等通知双方。人机局赛后玩家发 `rematch:invite` 后，服务端清除人机退出定时器并在 `BOT_REMATCH_ACCEPT_MS` 后自动接受；人机不会拒绝或取消。接受后服务端在同一房间重置分数、题号、ready、作答和计时状态并发 `rematch:started {roomId, round, total}`，双方客户端重置界面后进入下一局；人机房保留人机对手并重新执行 10 秒等待规则。再战邀请随一方离开清理，房间保留给未离开的一方只读查看直至离开/断线或空闲超时。
12. **分享**：点击底部或结算页的「分享」按钮，前端请求 `GET /api/share` 获取本站首页二维码，用 Canvas 合成 900×1200 PNG 海报；桌面端触发下载，手机端也可长按预览图保存。

## 6. HTTP API

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/health` | 服务与统计（房间、题包、用户、在线/匹配中人数） |
| GET | `/api/me` | 当前用户、属地、人机校验状态、`presence:{online,matching}` |
| POST | `/api/enter` | 登录或注册（需有效 `udg_pass`）；`mode: "login" | "register"`，不传为兼容的自动模式；显式登录失败不静默注册，显式注册成功立即下发会话 Cookie |
| GET | `/api/profile` | 当前登录用户的资料、战绩、好友关系与在线状态（独立资料页只读加载） |
| PATCH / POST | `/api/profile` | 修改昵称、年龄、性别、微信号（需登录） |
| GET | `/api/friends` | 好友列表（含在线状态）与待处理好友申请 |
| GET | `/api/users/search?q=` | 按昵称搜索用户，返回公开资料与关系状态，不返回微信号 |
| GET | `/api/users/:id` | 查看其他用户公开资料、战绩与好友关系 |
| POST | `/api/friends/requests` | 发送好友申请（双方已有反向申请时自动通过） |
| POST | `/api/friends/requests/:id/accept` / `decline` | 同意或拒绝好友申请 |
| GET | `/api/leaderboard` | 排行榜（`leaderboard`、`minGames`、`currentUser`） |
| POST | `/api/logout` | 清除 `udg_user` Cookie |
| GET | `/api/artists` | 当前音乐人名册（含 HTTPS 头像、别名、简介与 `stats:{total,seed,user}`） |
| POST | `/api/artists` | 旧普通用户提交入口已关闭，返回 403 `ADMIN_REQUIRED` |
| GET | `/api/admin/me` | 当前管理员登录状态 |
| POST | `/api/admin/login` | 管理员登录（账号由环境变量配置）；成功下发 `udg_admin` |
| POST | `/api/admin/logout` | 管理员退出 |
| GET | `/api/admin/artists` | 管理员名册列表与统计 |
| POST | `/api/admin/artists` | 管理员导入歌手，可传整段分享文本、`163cn.tv` 短链、主页链接或歌手名 |
| DELETE | `/api/admin/artists/:id` | 管理员软删除歌手并从名册/缓存与题包中移除 |
| POST | `/api/admin/artists/refresh` | 强制刷新全部歌手头像/摘要元数据 |
| GET | `/api/home-bgm` | 已启用的首页背景音乐列表（最多 20 首，含歌曲元数据、封面与随机起始索引；不直接暴露播放地址） |
| GET | `/api/home-bgm/:id` | 获取指定已启用首页歌曲的完整播放地址（服务端探测并缓存，不截断 10 秒） |
| POST | `/api/song-admin/login` / `logout` | 首页音乐维护台登录 / 退出：独立歌曲维护账号或主管理员账号均可直接登录（独立账号需环境变量启用） |
| GET | `/api/song-admin/me` | 当前歌曲维护台或主管理员会话 |
| GET / POST | `/api/admin/songs` | 歌曲维护台曲库列表 / 添加歌曲（支持 `artistIds`；不维护首页音乐） |
| POST | `/api/admin/songs/:id/artists` | 调整歌曲所属音乐人 |
| DELETE | `/api/admin/songs/:id` | 从本站曲库删除歌曲 |
| GET / POST | `/api/admin/home-bgm` | 首页音乐维护台账号或主管理员读取首页音乐列表 / 识别并添加首页音乐（≥90 秒、可完整播放、最多 20 首） |
| PATCH / DELETE | `/api/admin/home-bgm/:id` | 首页音乐维护台账号或主管理员启用/停用或删除首页音乐 |
| GET / POST | `/api/admin/users` / `/api/admin/feedback` | 主管理员用户管理 / 问题反馈管理 |
| GET / PUT | `/api/admin/settings/bot` | 读取 / 保存人机难度预设 |
| GET | `/api/share` | 返回 `{ok, url, qr}`，二维码指向首页 |
| GET | `/api/altcha/challenge` | 生成 Altcha 挑战 |
| POST | `/api/verify` | 校验 Altcha，签发 `udg_pass` |

## 7. WebSocket 消息

| 方向 | 事件 | 载荷 | 说明 |
| --- | --- | --- | --- |
| C→S | `queue:join` | `{}` | 入队；资料来自账号库 |
| C→S | `queue:cancel` | — | 取消匹配 |
| C→S | `question:ready` | `{index, attempt}` | 音频真正可播放且时长足够；服务端只接受当前 `attempt` |
| C→S | `question:audio_error` | `{index, attempt, reason}` | 客户端准备阶段加载/解码/时长失败，请求自动刷新并重试 |
| C→S | `answer` | `{index, optionId}` | 每题只能提交一次 |
| C→S | `chat:send` | `{text}` | 文字聊天 |
| S→C | `queue:waiting` | `{count, botAfterMs}` | 等待中；`botAfterMs` 后无人将匹配人机 |
| S→C | `match:found` | `{opponent: {id, nickname, age, gender, region, wechat?, isBot?}, opponentIsBot, total}` | 匹配成功；`wechat` 仅在对手填写时下发；好友邀请开局不会发此事件 |
| S→C | `question:retry` | `{index, attempt, reason, message}` | 本轮准备失败/超时，客户端取消旧音频与计时；随后会重新收到 `question:prepare` |
| S→C | `question:prepare` | `{index, total, attempt, audio, clipStart, clipSeconds, waitMs}` | 预加载音频；同一题重试时 `attempt` 递增 |
| S→C | `question:start` | `{index, attempt, total, options: [{id, text}], startAt, durationMs}` | 只含选项，不含正确答案；仅在所有真人 ready 后发出 |
| S→C | `answer:ack` | `{index}` | 确认收到答案 |
| S→C | `answer:result` | `{index, optionId, correct, delta, yourScore, waitingForOpponent}` | 只发给作答者的即时对错/得分反馈，不含正确答案 |
| S→C | `question:complete` | `{index, total, correctOptionId, correctText, song, yourChoice, opponentChoice, yourDelta, opponentDelta, yourScore, opponentScore, youCorrect, opponentCorrect, timedOut}` | 本题唯一揭晓事件 |
| S→C | `game:end` | `{yourScore, opponentScore, winner, summary, total, recorded, forfeit, reason, round, opponentId, opponentIsBot, postgame, chatAvailable, rematchAvailable, rematchTtlMs}` | 最终结算；真人和人机正常结束均为 `postgame:true`（人机等待 `BOT_POSTGAME_WAIT_MS` 后离开）；离场局 `postgame:false` 且立即解散 |
| C→S | `postgame:leave` | `{}` | 赛后主动离开；另一方收到 `postgame:closed` |
| S→C | `postgame:closed` | `{reason, chatAvailable:false}` | 对手已离开，赛后聊天与再战不可用；未离开方保留只读历史房间，可查看结算/返回/重新匹配 |
| S→C | `postgame:expired` | `{}` | 赛后房间空闲超过 `POSTGAME_IDLE_MS`，服务端已删除房间；前端回首页并提示 |
| C→S | `rematch:invite` | `{}` | 赛后发起同房间再战邀请；人机房由人机自动接受 |
| C→S | `rematch:respond` | `{accept:boolean}` | 接受或拒绝对手再战邀请 |
| C→S | `rematch:cancel` | `{}` | 取消自己发出的再战邀请 |
| S→C | `rematch:sent` / `rematch:invited` | `{expiresAt}` / `{fromId, expiresAt}` | 再战邀请已发出 / 收到再战邀请；`fromId` 为发起方用户 ID |
| S→C | `rematch:cancelled` / `rematch:declined` / `rematch:expired` | `{...}` | 再战邀请取消 / 被拒绝 / 超时失效 |
| S→C | `rematch:started` | `{roomId, round, total}` | 对手接受，同房间进入下一局；前端重置双方显示与题目状态 |
| S→C | `presence` | `{online, matching}` | 在线人数/匹配中人数实时广播 |
| S→C | `chat:message` | `{from, text, at}` | `from` 为 `you` 或 `opponent` |
| S→C | `opponent:left` | `{message}` | 兼容保留的旧事件；当前对局中离场统一通过 `game:end`（`forfeit:true`、`reason:'forfeit'`）结算 |
| S→C | `error` | `{code, message}` | 通用错误 |

约定：

- 所有消息为 JSON：`{ "type": "answer", "payload": { ... } }`。
- `winner` 为 `you`、`opponent`、`draw`。
- 作答阶段先发 `answer:ack`，再发只给作答者的 `answer:result`；不发送正确答案或歌曲完整元数据，`question:complete` 才下发完整答案。微信号仅在对手主动填写时下发给本局对手，自己的微信号由前端从当前资料读取并展示。
- `question:prepare` / `question:start` / `question:ready` / `question:audio_error` 使用同一个每题重试递增的 `attempt`；客户端与服务端都拒绝旧 `attempt`，避免上一轮迟到的 ready 或报错误开题。

## 8. 抽题与判分

**配置默认值（`config.js`）：**

```js
QUESTION_COUNT = 10
OPTION_COUNT = 4
ANSWER_MS = 10000
REVEAL_MS = 2500
PREPARE_WAIT_MS = 8000
PREPARE_MAX_ROUNDS = 3
FIRST_CORRECT = 10
LATER_CORRECT = 6
CLIP_START_SECONDS = 8
CLIP_SECONDS = 10
PACK_TARGET = 3
ADMIN_USERNAME = 'admin'
ADMIN_PASSWORD = '...'
ADMIN_COOKIE_SECONDS = 8 * 60 * 60
ARTIST_METADATA_BACKFILL = true
```

**音乐人名册与题包：**

- `artists-seed.js` 的 `ARTIST_POOL` 只负责空库首次导入 80 位初始音乐人，运行时与前端一律以 SQLite `artists` 表为准；删除使用软删除，重启不会回灌已删除的种子。已删除行不占用名称：管理员重新导入时，同 ID 恢复原行，同名不同 ID 复用该已删除行并写入新歌手资料；若同名不同 ID 条目仍在册，则提示先删除旧条目再导入。
- 管理台默认入口 `/admin.html`，管理员账号由环境变量 `ADMIN_USERNAME` / `ADMIN_PASSWORD` 配置；管理员 Cookie `udg_admin` 与用户 Cookie 隔离，普通用户不能访问管理员接口。
- 管理员导入时，后端从整段文本中提取 URL，或直接使用 `163cn.tv` 短链/主页链接：只允许 `163cn.tv`、`music.163.com`、`y.music.163.com` 等网易云域名并限制重定向次数；解析歌手 `id` 后调用 MFC `/artist/detail` 获取名称、头像、别名、简介，并校验至少有可用歌曲，再写入 SQLite；重复歌手返回 409，非法/非网易云链接返回 400。头像地址统一升级为 HTTPS；名册接口和管理台均返回头像。缺图时管理台与用户端都回退显示名称首字。
- 启动时若 `ARTIST_METADATA_BACKFILL=true`（默认），后台为缺少头像/元数据的歌手补齐；也可在管理台点「刷新头像」强制刷新。补全失败不影响启动或既有名册。每次名册增删或刷新后都会清理歌曲/题包/URL 缓存并补充题包。
- 种子和导入项都固定绑定网易云歌手 ID；同名歌手（如 Taco 固定为 Human Register 的 `35169519`）不会仅凭名字选第一个搜索结果。旧的普通用户 `POST /api/artists` 已关闭；公开名册接口只读。
- 每位音乐人的歌曲列表缓存 30 分钟；过滤掉 Live、现场、伴奏、纯音乐、翻唱、Remix/DJ 等；按歌名去重。按网易云 `/artist/top/song` 的热门顺序，过滤后最多保留 `ARTIST_HOT_SONG_LIMIT`（默认 5）首可用歌曲；不足 5 首则保留全部可用歌曲。题包从这位歌手保留的候选中随机抽 1 首。
- 每包 10 位不同歌手、每位 1 首；每题再配 3 首干扰歌名：优先同歌手其他歌，不够再跨歌手；选项文本去重后打乱。
- 题包在后台异步预生成，默认保留 3 包；匹配时取包，取走后按空闲/失败节流补包。洗牌袋保证当前名册在连续多局中均匀出现，不连续重复。
- 某首歌取不到播放链接时，从候补歌曲中换题；仍失败则结束本局并提示重新匹配。

**判分：**

- 先答对 +10，后答对 +6；答错或超时 0。
- 以服务端收到 `answer` 的时间为准，不用客户端时间。
- 双方都答完或 10 秒到立即发 `question:complete` 揭晓；双方都答对时先到者 +10，后到者 +6。真人作答后立即通过 `answer:result` 得到自己的对错与得分，但完整揭晓仍等双方都答完或超时；真人先答对时，人机会在 `BOT_FOLLOW_UP_MS` 后尝试追答（按 `BOT_ACCURACY`）。
- 每人每题只能提交一次；只接受当前题、当前选项。
- 10 题满分 100；同分判平。
- 服务端 `setTimeout` 是权威计时，客户端倒计时只用于展示。

**异常：**

- 队列中断线：移出队列。
- 房间中断线/主动离场：调用 `endGame({forfeitBy})`，留场者判胜并收到 `game:end`（`forfeit:true`、`reason:'forfeit'`）；MVP 不做断线重连。离场局结束后立即删除房间；正常结束的人机房在 10 秒等待期内保留，超时移出人机后玩家留在只读历史房间，直到其离开/断线或空闲超时。
- 人机兜底：`queue:join` 后等待超过 `BOT_AFTER_MS` 且玩家仍在队列/连接正常时创建人机；`queue:cancel` 清除定时器，不触发人机；人机没有账号、本身不计入排行榜（真人的对局仍正常记录），在线人数不统计人机连接。人机正常结束后等待 `BOT_POSTGAME_WAIT_MS`（默认 10 秒），玩家可发消息但人机不回；玩家在等待期内发 `rematch:invite` 则人机在 `BOT_REMATCH_ACCEPT_MS`（默认 600ms）后自动接受并重开同一房间；超时则人机自动离开并发送 `postgame:closed`，玩家留在只读历史房间直至离开/断线或空闲超时。
- 音频探测失败：服务端强制刷新同曲 URL 重试一次；仍失败则标记坏歌，并优先从同歌手、其次从候补池换题（单题最多 4 个候选/8 秒预算）。探测会重新 GET 取回响应并校验状态码、Content-Type、开头字节和时长；本地缓存只用于减少重复探测，不会用旧结果直接跳过发题前复检。
- 浏览器音频加载/解码/时长失败或服务端看门狗超时：服务端清空本轮 ready、发 `question:retry`，强制刷新链接并重新探测后重新发 `question:prepare`；重试期间绝不把坏题交给客户端开答。
- 重试次数上限：单题最多 `PREPARE_MAX_ROUNDS`（默认 3）轮准备；达到上限仍有人未就绪或探测持续失败时，向双方返回 `AUDIO_FAILED` 并结束本局，提示重新匹配，而不是带着坏题继续。

## 9. 账号、资料、属地与排行榜

- **昵称**：1–12 字符，唯一（不区分大小写）；显式登录时账号不存在或密码错误统一提示「账号不存在或密码错误」；显式注册时昵称重复提示「昵称已被注册，请直接登录或更换昵称」；旧自动模式仍兼容「昵称重复或密码错误」。
- **密码**：4–64 字符；`crypto.scrypt`（N=16384, r=8, p=1）+ 16 字节随机盐；校验使用 `timingSafeEqual`。
- **年龄**：1–120 整数；**性别**：男 / 女 / 其他 / 保密；**微信号**：选填，最多 40 字符，去除首尾空白，控制字符拒绝。
- **资料更新**：登录后可修改昵称、年龄、性别、微信号；昵称与其他用户冲突提示「昵称已被使用」。更新后的资料会在下一局匹配时使用。
- **属地**：`geoip-lite` 离线解析；先处理本机/内网/保留地址，再查库取国家或中国省份；`REGION_OVERRIDE` 优先；`TRUST_PROXY=true` 时从 `X-Forwarded-For` 取最右侧有效客户端 IP，非法值回退 TCP 来源地址。已知本机测试结果：223.5.5.5→浙江、202.96.128.86→广东、119.29.29.29→北京、8.8.8.8→美国；本机/内网 IP 无法定位，显示「未知」。
- **排行榜**：`users.games_played`、`users.wins`；排序按综合分 `胜率 × 局数 ÷ (局数 + LEADERBOARD_SAMPLE_WEIGHT)` 降序，默认样本权重 `2`；同分再按场次降序、胜场降序、昵称升序；返回 `winRate` 与 `rankScore`。默认至少 1 场、最多 50 人；平局双方都加场次、不加胜场。示例：1 局 1 胜 → 33.3，10 局 9 胜 → 75，50 局 45 胜 → 86.5，100 局 55 胜 → 53.9。
- **Cookie**：`udg_user` 为 `base64url(payload).HMAC-SHA256`，含 uid/iat/exp；`httpOnly`、`SameSite=Lax`，生产 `Secure`。退出登录只清浏览器 Cookie（无状态会话）。
- **Altcha**：`GET /api/altcha/challenge` 发挑战，前端组件提交 payload，`POST /api/verify` 校验；通过后签发 `udg_pass` Cookie，`/api/enter` 需要它；开发环境可设 `DEV_SKIP_CAPTCHA=true`。

## 10. 前端

- 页面区块：入口（Altcha + 登录/注册表单）、登录后账号摘要、独立资料页、好友/搜索/申请页、他人资料页、匹配等待、答题（左对手/右自己 + 题目/选项 + 聊天）、单题揭晓（覆盖层）、结算浮层（答题页保持在后台，便于继续聊天和再战）、弹窗（排行榜/分享/对局邀请/对手头像好友气泡）。路由：`/`、`/profile`、`/friends`、`/user/:id`；直接刷新这些地址都由服务端回退到 `public/index.html` 并由前端初始化当前登录态。
- 匹配等待页：使用像素风收音机循环动图 `public/assets/queue-search.gif`（160×160、24 帧透明背景，由 `.tmp/make-queue-gif.js` 生成），以 `image-rendering: pixelated` 显示，替代旧 CD 图标和虚线圆环。
- 入口页字段：默认登录页签只有昵称、密码；注册页签同时显示年龄、性别、微信号（选填）；自动识别的属地只读显示。登录与注册用独立页签区分，注册成功直接进入已登录状态；切换页签会清空表单错误提示。
- `app.js` 状态机：`boot → 未登录/已登录 → 独立资料/好友/他人资料 → queue → game → result`；通过 `/api/me` 恢复登录态，`/api/profile` 获取资料与战绩，`/api/friends` 获取好友列表/申请，History API 切换地址并用 popstate 响应浏览器前进/后退；`handleRoute` 在未登录时回退入口。资料页启动时使用只读视图，不 focus 昵称/年龄文本框，避免打开即弹输入法；编辑按钮才展开表单。好友页/他人资料页的输入框不会在页面加载时自动聚焦，用户主动点击搜索后才处理输入。
- 游戏页：左栏对手卡片（昵称、属地、年龄/性别，下一行 `wechat:xxx`），右栏自己卡片；聊天消息按来源左/右排列；微信号只在填写时渲染，完整显示不省略，点击或触摸整行复制微信号（无独立复制按钮或说明文字）。点击对手头像打开小型好友气泡（不占对局布局）：真人读取关系并发送真实好友申请/显示好友状态；人机维持同一按钮与本地「等待验证」状态。结算浮层盖在游戏页上，提供「继续聊天」「查看结算」「再来一局」；真人和人机正常结束都提供赛后聊天（人机不回复）；人机等待 10 秒后离开时前端按普通对手离开处理：聊天区只读并保留历史、不自动弹结算、提示「对方已离开」；`postgame:expired` 时回首页提示。只有 `postgame:false`（离场）时无赛后聊天按钮，按首页直接回到入口。
- 音频：整个会话只创建一个 `Audio` 元素并复用。第一次真实点击「开始匹配」时，在同一手势调用栈中用 10ms 静音 WAV 调用 `play()` 解锁，成功与否都会继续匹配；后续题目只替换 `src`、重新绑定 handlers，不再新建播放器。`prepareAudio` 等待元数据/`canplay` 并校验总时长覆盖 `clipStart + clipSeconds`；若移动端预加载一直不就绪，则 200–700ms 兜底先回 `question:ready`，由播放驱动加载。收到 `question:start` 后在起跑点设置 `currentTime = clipStart` 并 `play()`（准备阶段绝不提前播放）；10 秒到或揭晓时暂停、清空 handlers 但保留元素。`play()` 被拦截显示「点击播放」并置 `audioUnlocked=false`；准备阶段加载/解码/时长异常上报 `question:audio_error`（带 `attempt`）触发服务端刷新重试；收到 `question:retry` 立即停止并清空旧计时、显示准备中。
- 自动播放：浏览器可能拦截无用户手势的 `play()`；首次点击解锁后复用同一元素可减少每题点击，若仍被拒绝则显示「点击播放」按钮，计时仍以服务端为准。
- 倒计时：仅展示；根据 `startAt` 和 `durationMs` 计算。
- 聊天：`textContent` 渲染，禁止 `innerHTML`；输入长度 1–100；自动滚动。
- 分享：`GET /api/share` 返回 `{ok, url, qr}`；前端 Canvas 绘制海报，`canvas.toBlob` 生成 PNG；关闭弹窗时释放 Object URL。
- 不把密码写入 `localStorage`；登录态依赖 Cookie。

## 11. 安全与异常

- `question:start` 不包含正确答案；`answer` 后返回 `answer:ack` 与只含本人结果的 `answer:result`，不含正确选项；正确答案只在 `question:complete` 揭晓时下发。
- 校验所有消息字段、长度、类型；非法消息丢弃并返回 `error`。好友申请/在线邀请只在已登录且通过 `/ws` 建立连接的会话中处理；`invite:send` 的目标 ID 必须为当前用户的好友，`invite:accept` 仅在目标空闲且邀请仍在有效期内匹配房间；`safePublicProfile` 会移除 `wechat` 等隐私字段，搜索/他人资料接口只返回公开资料与战绩。邀请过期用定时器通知双方 `invite:closed`；玩家断开、入队、开始对局时清理/撤销相关邀请。
- 聊天：每 2 秒 1 条、每位玩家每局 1000 条；基础控制字符过滤；上线前替换正式敏感词库。
- 分享二维码只包含本站首页地址，不携带昵称、微信号或战绩；服务端校验 `PUBLIC_BASE_URL` 必须是 `http(s)://` 地址。
- Cookie 签名密钥、Altcha 密钥、音乐源配置全部放环境变量。
- 限制单条消息大小（16KB）和单 IP 连接数（30）；连接计数使用 `getClientIp(req, config)`，`TRUST_PROXY=true` 时按代理传入的真实客户端 IP 计数。上线前应增加 `/api/enter` 登录限流与账号级风控。
- 错误处理：匹配取消、对手掉线、音频失败、WebSocket 断开、超时。
- 已知取舍：退出登录不维护服务端黑名单；无找回密码；微信号会展示给本局对手并持久化在 SQLite。

## 12. 部署

- 本地：
  - `npm install`
  - 终端 1：启动 MFC（3456）
  - 终端 2：`npm run start:game`（3000）
  - 浏览器打开 `http://localhost:3000`，用两个不同浏览器/无痕窗口测试。
- 环境变量见 README；公网部署设置 `PUBLIC_BASE_URL`（如 `https://your-domain.com`）以生成可被手机访问的分享二维码；未设置时按请求的 `X-Forwarded-Proto` / `Host` 推断。
- 公网：Node 22+ + pm2 + Caddy 反向代理；HTTPS/WSS；Cookie 加 `Secure`；设置 `TRUST_PROXY=true`，并确保代理覆盖/追加 `X-Forwarded-For`、游戏服务只监听回环或内网；MFC 只监听本机，不开放公网。多级代理（CDN + Nginx）时最右侧地址可能不是终端用户，需要配置真实 IP 头或调整信任跳数。
- SQLite 数据库默认 `data/udg.sqlite`，部署时持久化该目录并备份。
- 1 万人目标不在本期：后续加 Redis、多实例、负载均衡和 CDN；当前代码把队列/房间/题包/音乐缓存封装成接口，便于替换。

## 13. 开发顺序与工作量

| 阶段 | 内容 | 预估 |
| --- | --- | --- |
| P0 | 初始化项目、Node 22、MFC 启动脚本、配置、页面骨架 | 0.5 天 |
| P1 | 后端核心：WS 协议、匹配、房间、抽题、MFC 调用、计时、判分 | 1–1.5 天 |
| P2 | 前端：入口/资料、匹配、答题、音频、倒计时、揭晓、结算、聊天 | 1–1.5 天 |
| P3 | Altcha、异常处理、限频、单元测试、双客户端联调 | 0.5–1 天 |
| P4 | 账号/资料/属地/排行榜/题包预生成 | 1–1.5 天 |
| P5 | 本地/公网部署、文档 | 0.5 天 |

**测试：**

- `test/scoring.js`：确定性判分、先后答对、答错、超时、平局、结算。
- `test/audio-probe.js`：音频探测状态/类型/字节、缓存/并发、坏歌替换与浏览器报错重试。
- `test/audio-prepare.js`：双方 ready 才开题、看门狗超时自动重试、旧 `attempt` 防护、客户端 `audio_error` 强制刷新、重试上限后终止本局。
- `test/leaderboard.js`：综合分计算、排序与零局排除。
- `test/proxy-ip.js`：可信代理真实 IP、单 IP 30 连接、地区解析。
- `test/postgame-room.js`：通过。覆盖一方离开保留房间、最后一人离开删房、掉线/认输只读赛后、聊天重置空闲计时、空闲超时通知并删房、人机房可发言但无自动回复、人机 10 秒离开后保留历史并随空闲清理。
- `test/integration.js`：真实 Altcha + 两个 WebSocket 客户端自动打多局，覆盖显式登录/注册模式、重复注册拒绝、缺失资料校验、错误提示、旧自动模式兼容、资料更新、属地、排行榜、排队/取消、10 题、聊天限频、结算入榜、退出登录；并覆盖独立资料、昵称搜索不泄露微信号、好友申请/接受及实时好友事件、好友列表在线/空闲状态、查看好友资料与战绩、非好友不能邀请、在线邀请/拒绝/接受后双方进入同一对局；新增好友局结束后再战双局（再战邀请/取消/拒绝/过期/接受、同房间 0:0 重置、第二局 10 题与战绩累计）、赛后继续聊天、`postgame:leave` 关闭另一方赛后聊天、一方离开后另一方保留只读历史房间并禁止继续聊天/再战。
- `test/artists-roster.js`：名册种子、删除项、Taco 正确 ID、热门前五抽取与名称/ID 唯一性。
- `test/admin.js`：管理员登录/退出、普通用户隔离、分享文本与短链解析、头像元数据入库、重复 409、非法链接 400、软删除与缓存清理。
- `test/admin-ui.js`：管理台 DOM 登录、名册头像渲染、粘贴分享文本导入、删除与退出。
- `test/bot-presence.js`：真实在线人数/匹配中人数、取消匹配不触发人机、单人等待后自动匹配人机、作答后立即返回个人对错/得分且与最终揭晓一致、完整答案不提前泄露、人机追答、先/后手计分、离场判负、人机不计排行榜；新增人机正常结束后进入赛后（可发消息但只回显不回复、等待 `BOT_POSTGAME_WAIT_MS` 后收到 `postgame:closed`（只读历史保留、可离开重新排队）、`rematch:invite` 后自动接受并同房间开始第 2 局）。
- `test/ui-smoke.js`：jsdom + mock WebSocket/Canvas/Audio，覆盖入口登录/注册页签切换、登录只显示昵称密码、注册全字段、注册后立即登录、独立资料页默认只读且不聚焦输入框/展开编辑后保存、战绩、好友页签/搜索/申请/查看他人战绩/添加好友/在线邀请与拒绝/收到邀请弹窗、资料持久化、排行榜弹窗与综合分、游戏页左右布局、年龄/性别/地区下一行的微信号与点击复制、在线人数（真实值 + 10）更新、首次点击解锁音频与跨题复用同一 `Audio`、作答后个人即时反馈（含答错立即提示）、完整答案不提前揭晓、`question:complete` 即时揭晓、左右聊天、结果浮层、继续聊天/查看结算切换、对手头像好友气泡与添加好友、再战邀请取消/拒绝/接受及第二局界面重置、对手离开后只读历史聊天且不自动弹结算、空闲超时回首页提示、分享海报与下载。
- 手工测试：两个浏览器实际听音频、看倒计时、检查移动端布局与弹窗（当前环境桌面会话不可用；本轮已用无头 Chrome 验证等待页 GIF 动画、像素化显示和资源加载）。

## 14. 默认约定

- 题目：听 10 秒音频，4 个歌名选 1 个；10 题。
- 出题范围：SQLite 音乐人名册（空库首次导入 80 位种子，之后由管理员在 `/admin.html` 通过分享文本/链接维护，线上当前约 95 位），每局 10 位不同音乐人、每位从热门歌曲前 5 首可用歌曲中随机 1 首；用户不选。
- 歌曲过滤：排除 Live/现场/伴奏/纯音乐/翻唱/Remix/DJ 等；歌名去重；允许合作歌曲。
- 计分：先答对 +10，后答对 +6，错/超时 0；同分平。
- 赛后/再战：真人和人机 10 题正常结束都保留房间进入赛后；真人再战 `REMATCH_TTL_MS` 默认 30000，人机等待 `BOT_POSTGAME_WAIT_MS` 默认 10000、自动接受延迟 `BOT_REMATCH_ACCEPT_MS` 默认 600；一方离开后另一方保留只读历史房间，最后一人退出/断线或空闲超过 `POSTGAME_IDLE_MS` 默认 300000（发消息重置）才清理；再战仍在同一房间和同一 WebSocket 连接，重置后从第 1 题开始；离场局立即清理。
- 10 秒片段：从试听第 8 秒开始，播放 10 秒。
- 账号：登录 / 注册双页签；登录只需昵称 + 密码，注册需补全年龄、性别（微信号选填）并注册后自动登录；无游客模式。
- 性别：男 / 女 / 其他 / 保密；年龄 1–120。
- 微信号：选填，持久化；仅填写时在对局页和结算页展示给双方；对局页显示在年龄/性别/地区下一行，点击或触摸整行复制。
- 属地：IP 离线识别中国省份，识别不到显示「未知」。
- 排行榜：场次、胜场、胜率；平局双方各记一场、不记胜。
- 聊天：每条最多 100 字符、每 2 秒 1 条、每位玩家每局最多 1000 条。
- 分享：底部与结算页按钮打开弹窗，生成 900×1200 PNG 海报；二维码指向本站首页，可由用户保存或长按保存。
- 验证码：Altcha。
- 目标端：移动优先，桌面 Chrome/Edge 兼容。
- 音乐源：MFC 非官方接口，先内测；公开上线前确认授权/替代曲源。

## 15. v4.7 新增：问题反馈 / 本站曲库 / 首页背景音乐 / 人机难度 / 音效

- **问题反馈**：新增 `feedback` 表与 `/api/feedback`、`/api/feedback/mine`、`/api/feedback/:id`（DELETE）及主管理员 `/api/admin/feedback*`；前端独立页面 `/feedback`，支持分类（问题/建议/音乐人）、5–1000 字、每用户每分钟最多 3 条、查看管理员回复、删除自己的反馈。主管理台新增页签可按状态/类型筛选、回复和删除。
- **本站曲库**：新增 `songs`、`song_artists` 表与 `library.js`；`/api/admin/songs*` 支持从网易云分享文本/链接/短链/歌曲 ID 读取歌曲信息后入库、指定多个名册音乐人、调整归属与删除；`/api/artists/:id/songs` 优先返回已指定给该音乐人的本站歌曲，否则回退网易云热歌。音乐人出题候选同样优先使用本站曲库歌曲。
- **首页背景音乐**：新增 `home_bgm_songs` 表及 `library.js` 方法；`/api/home-bgm` 返回已启用歌曲（最多 20 首）与随机起始索引，`/api/home-bgm/:id` 返回经服务端严格探测的完整播放地址（不截断 10 秒）。首页音乐维护台账号与主管理员均可通过 `/api/admin/home-bgm*` 用网易云歌曲分享文本/链接/短链/歌曲 ID 添加，服务端解析 `/song/detail`（兼容 `duration` 与 `dt`）并要求可完整播放且时长 ≥ 90 秒，重复歌曲不重复添加，可启用/停用/删除。`/api/song-admin/login` 同时接受独立歌曲维护账号与主管理员账号，并分别下发对应 Cookie。
- **首页播放器与音效**：入口页导航为「排行榜 / 音乐人名册 / 好友 / 问题反馈」四列单行（桌面与手机一致），原规则速览、顶部「音乐」「音效」开关以及「入场 / ENTER」「先过这一关」提示均已移除，人机校验改为扁平浅色主题，登录/注册/开始匹配顺序保持在 MP3 下方不变。扁平黑白灰像素风 MP3 播放器位于导航下方、登录卡片上方，保留像素边框/像素心/20 段进度/10 格音量与大号播放键，改为纯黑白灰配色与无立体凸起的扁平外形，并在控制栏内提供 `SFX` 音效开关；支持随机起始、播放/暂停、上一首/下一首、歌曲列表弹窗、完整播放与失败自动切歌；空列表显示 `EMPTY`，播放器始终占位显示。用户主动播放后切到排行榜/名册/好友/反馈/资料等页面不暂停，仅匹配进入对局自动暂停、返回首页自动续播；本地保存音效开关与音量偏好。音效由 Web Audio API 实时合成（`playSfx`、`SFX_TONES`），默认开启、可关闭，覆盖点击、匹配、答对/答错、胜负、邀请、消息、复制等关键事件，不阻塞或替换答题歌曲。
- **首页音乐维护台**：`/songs` 页面与 `/api/song-admin/*` 支持环境变量 `SONG_ADMIN_USERNAME` / `SONG_ADMIN_PASSWORD` 的独立账号（两者未配置时关闭独立账号登录），主管理员也可直接登录；页面只调用 `/api/song-admin/me|login|logout` 与 `/api/admin/home-bgm*`，不再调用名册/曲库接口、不绑定音乐人。独立歌曲维护账号仍可使用旧曲库接口维护 `songs`/`song_artists`，但不能访问用户管理、反馈管理与人机设置。
- **问题反馈提示**：反馈页新增“除了在这里反馈，也可以加微信 `PA1NK1LLER-` 直接反馈”的提示。
- **用户管理与人机难度**：主管理台新增「用户管理」「问题反馈」「人机难度」页签；用户列表展示资料、场次/胜场与实时在线/游戏中/离线状态，不返回密码；人机难度保存到 SQLite `app_settings.bot_difficulty`（简单 45%/3.5–9 秒、普通 65%/2.5–7.5 秒、困难 85%/1.3–5.2 秒），只影响超时补位人机的答对概率与延迟，不改变计分、题数或真人匹配。
- **本地验证**：`test/library-admin.js` 覆盖独立歌曲维护账号与主管理员维护首页音乐、`/api/song-admin/login` 主管理员直登、≥90 秒校验、启停/删除、反馈闭环、用户管理与人机设置；`test/songs-ui.js` 覆盖 `/songs` 只调用首页音乐接口、无艺人绑定、添加/搜索/启停/删除与退出；`test/admin-ui.js` 覆盖首页音乐页签增删/启停与用户/反馈/人机页签；`test/home-audio-ui.js` 与 `test/home-audio-empty.js` 覆盖扁平黑白灰 MP3 布局、始终显示、空态、音量、进度、切页不暂停与音效开关；`test/bgm-screen.js` 覆盖各切页场景不暂停与仅对局暂停/自动续播；`test/ui-smoke.js` 覆盖新导航、独立名册（无「查看歌曲」展开）与反馈页微信提示。真实 Chrome 在本地 3100 验证桌面/手机四列单行导航、无规则/入场提示、顶栏按钮移除、扁平黑白灰 MP3、空态与真实网易云歌曲播放、`/songs` 主管理台链接、无艺人绑定、主管理员直登、通过页面添加歌曲并清理；截图见 `.tmp/pw/home-music-check/` 与 `design/friends-profile/screenshots/flat-home-*.png`。未部署生产。

- **音乐人名册样式修复**：移除 `public/style.css` 文件尾部重复拼接的早期「Music artist roster」样式块（原 5069–5211 行，含白底黑框 34vh 内滚动 `.artists-list` 等），只保留其中仍在使用的 `.sr-only` 到通用区；`/artists` 列表恢复 `background:transparent; border:0; max-height:none; overflow:visible` 的无框整页滚动（桌面与手机卡片原有像素边框保留）。同时移除前端「查看歌曲」按钮及 `artistSongLine`/`toggleArtistSongs`/`renderArtistSongs`/`artistSongsCache`、对应 `.artist-songs*` 样式与 `test/ui-smoke.js` 歌曲展开断言（改为断言不出现「查看歌曲」与 `.artist-songs*`）。`server.js` 的 `GET /api/artists/:id/songs` 与 `library.getArtistLocalSongs` 保留（`test/library-admin.js` 仍验证该接口，`music.getArtistSongs` 仍被题包生成使用）。缓存版本升至 `style.css?v=23`、`app.js?v=25`。未部署生产。
