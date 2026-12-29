'use strict';

/**
 * 端到端联调脚本（需要 Node 22+）
 * 运行前确保 MFC 音乐接口在 MUSIC_API_BASE（默认 http://127.0.0.1:3456）可用；
 * 如果本机 3456 未启动，脚本会尝试自动启动 music-server.js。
 *
 * 覆盖：Altcha 真校验 → 签发 HttpOnly 通行证 → WS 鉴权 → 排队/取消 →
 * 双人匹配 → 10 题准备/作答/揭晓 → 聊天/限频 → 结算。
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const altchaV1 = require('altcha-lib/v1');
const WebSocket = require('ws');

const ROOT = path.resolve(__dirname, '..');
const TEST_DB = path.join(ROOT, '.tmp', 'test-integration.sqlite');
fs.mkdirSync(path.dirname(TEST_DB), { recursive: true });
for (const suffix of ['', '-wal', '-shm']) {
  try {
    fs.rmSync(TEST_DB + suffix, { force: true });
  } catch {
    // ignore
  }
}
process.env.DB_PATH = TEST_DB;
process.env.REGION_OVERRIDE = process.env.REGION_OVERRIDE || '浙江';
process.env.REVEAL_MS = process.env.REVEAL_MS || '700';
process.env.ANSWER_MS = process.env.ANSWER_MS || '3000';
process.env.PACK_TARGET = process.env.PACK_TARGET || '1';
process.env.REMATCH_TTL_MS = process.env.REMATCH_TTL_MS || '1200';
process.env.MUSIC_API_BASE = process.env.TEST_MUSIC_BASE || process.env.MUSIC_API_BASE || 'http://127.0.0.1:3456';
process.env.DEV_SKIP_CAPTCHA = 'false';
process.env.ARTIST_METADATA_BACKFILL = 'false';
process.env.ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'admin';
process.env.ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'test-admin-pass';

const config = require('../config');
const gameServer = require('../server');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForMusic(timeoutMs = 8000) {
  const url = `${config.MUSIC_API_BASE}/artist/top/song?id=6452`;
  const deadline = Date.now() + timeoutMs;
  let lastError = null;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
      if (res.ok) {
        const body = await res.json();
        if (Array.isArray(body.songs) && body.songs.length > 0) return true;
      }
      lastError = new Error(`HTTP ${res.status}`);
    } catch (error) {
      lastError = error;
    }
    await sleep(500);
  }
  throw new Error(`音乐接口不可用（${config.MUSIC_API_BASE}）：${lastError?.message || 'timeout'}`);
}

async function ensureMusic() {
  try {
    await waitForMusic(3000);
    return null;
  } catch {
    const base = new URL(config.MUSIC_API_BASE);
    const isLocal = base.hostname === '127.0.0.1' || base.hostname === 'localhost';
    if (!isLocal) throw new Error(`无法连接远程音乐接口：${config.MUSIC_API_BASE}`);
    console.log('[test] 本机音乐接口未启动，正在启动 music-server.js ...');
    const child = spawn(process.execPath, [path.join(ROOT, 'music-server.js')], {
      cwd: ROOT,
      env: { ...process.env, MUSIC_API_BASE: config.MUSIC_API_BASE },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    child.stdout.on('data', (chunk) => process.stdout.write(`[music] ${chunk}`));
    child.stderr.on('data', (chunk) => process.stderr.write(`[music:err] ${chunk}`));
    try {
      await waitForMusic(60000);
    } catch (error) {
      child.kill();
      throw error;
    }
    return child;
  }
}

function parseCookie(res) {
  const setCookie = res.headers.get('set-cookie') || '';
  const first = setCookie.split(';')[0];
  if (!first || !first.includes('=')) throw new Error('响应没有 Set-Cookie');
  return first;
}

async function passCaptcha(base) {
  const challengeRes = await fetch(`${base}/api/altcha/challenge`);
  assert.equal(challengeRes.status, 200, '获取 Altcha 挑战应返回 200');
  const challenge = await challengeRes.json();
  assert.equal(challenge.algorithm, 'SHA-256');
  assert.ok(challenge.challenge && challenge.salt && challenge.signature, '挑战字段完整');

  const { promise } = altchaV1.solveChallenge(
    challenge.challenge,
    challenge.salt,
    challenge.algorithm,
    challenge.maxnumber
  );
  const solution = await promise;
  assert.ok(solution && Number.isInteger(solution.number), 'Altcha 应能解出整数解');

  const payload = Buffer.from(JSON.stringify({ ...challenge, number: solution.number })).toString('base64');
  const verifyRes = await fetch(`${base}/api/verify`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ payload }),
  });
  assert.equal(verifyRes.status, 200, '正确的 Altcha payload 应通过校验');
  const verifyBody = await verifyRes.json();
  assert.equal(verifyBody.ok, true);
  const cookie = parseCookie(verifyRes);
  assert.match(cookie, /^udg_pass=/);
  return cookie;
}

async function apiJson(url, { method = 'GET', cookie, body } = {}) {
  const headers = { accept: 'application/json' };
  if (cookie) headers.cookie = cookie;
  if (body !== undefined) headers['content-type'] = 'application/json';
  const res = await fetch(url, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json = null;
  try {
    json = await res.json();
  } catch {
    // 非 JSON 响应由调用方按状态码判断
  }
  return { res, body: json };
}

async function enterAccount(base, passCookie, payload) {
  const { res, body } = await apiJson(`${base}/api/enter`, {
    method: 'POST',
    cookie: passCookie,
    body: payload,
  });
  let userCookie = null;
  if (res.ok) userCookie = parseCookie(res);
  return { res, body, userCookie };
}

function mergeCookies(...cookies) {
  return cookies.filter(Boolean).join('; ');
}

class Client {
  constructor(url, cookie) {
    this.events = [];
    this.waiters = [];
    this.closed = false;
    this.ws = new WebSocket(url, { headers: { Cookie: cookie } });
    this.openPromise = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('WebSocket 连接超时')), 5000);
      this.ws.once('open', () => {
        clearTimeout(timer);
        resolve();
      });
      this.ws.once('error', (error) => {
        clearTimeout(timer);
        reject(error);
      });
    });
    this.ws.on('message', (data) => this._onMessage(data));
    this.ws.on('close', () => {
      this.closed = true;
      for (const waiter of this.waiters.splice(0)) {
        clearTimeout(waiter.timer);
        waiter.reject(new Error(`WebSocket 已关闭，等待 ${waiter.type} 失败`));
      }
    });
  }

  async open() {
    await this.openPromise;
    return this;
  }

  send(type, payload = {}) {
    assert.equal(this.ws.readyState, WebSocket.OPEN, `发送 ${type} 时 WS 应处于打开状态`);
    this.ws.send(JSON.stringify({ type, payload }));
  }

  _onMessage(data) {
    let message;
    try {
      message = JSON.parse(data.toString());
    } catch {
      return;
    }
    const index = this.waiters.findIndex((waiter) => waiter.type === message.type && waiter.predicate(message.payload));
    if (index >= 0) {
      const [waiter] = this.waiters.splice(index, 1);
      clearTimeout(waiter.timer);
      waiter.resolve(message.payload);
      return;
    }
    this.events.push(message);
  }

  waitFor(type, predicate = () => true, timeoutMs = 20000) {
    const index = this.events.findIndex((event) => event.type === type && predicate(event.payload));
    if (index >= 0) {
      const [event] = this.events.splice(index, 1);
      return Promise.resolve(event.payload);
    }
    return new Promise((resolve, reject) => {
      const waiter = { type, predicate, resolve, reject, timer: null };
      waiter.timer = setTimeout(() => {
        const i = this.waiters.indexOf(waiter);
        if (i >= 0) this.waiters.splice(i, 1);
        const seen = this.events.map((event) => event.type).join(',');
        reject(new Error(`等待 ${type} 超时（已收到：${seen || '无'}）`));
      }, timeoutMs);
      this.waiters.push(waiter);
    });
  }

  hasEvent(type, predicate = () => true) {
    return this.events.some((event) => event.type === type && predicate(event.payload));
  }

  close() {
    if (!this.closed) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
    }
  }
}

async function expectWsRejected(url, headers = {}) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url, { headers });
    const timer = setTimeout(() => {
      ws.terminate();
      reject(new Error('未完成人机校验的 WS 连接没有被拒绝'));
    }, 5000);
    ws.once('unexpected-response', (req, res) => {
      clearTimeout(timer);
      res.resume();
      try {
        assert.equal(res.statusCode, 401);
        resolve();
      } catch (error) {
        reject(error);
      }
    });
    ws.once('open', () => {
      clearTimeout(timer);
      ws.close();
      reject(new Error('未完成人机校验的 WS 连接竟然打开了'));
    });
    ws.once('error', () => {
      // 401 由 unexpected-response 处理；这里只避免未处理的 error 事件
    });
  });
}

async function main() {
  let musicChild = null;
  const clients = [];
  let serverStarted = false;
  try {
    musicChild = await ensureMusic();
    await gameServer.start(0, '127.0.0.1');
    serverStarted = true;
    const port = gameServer.server.address().port;
    const base = `http://127.0.0.1:${port}`;
    const wsUrl = `ws://127.0.0.1:${port}/ws`;

    console.log(`[test] 游戏服务：${base}`);

    // 1. HTTP 健康检查
    const health = await (await fetch(`${base}/api/health`)).json();
    assert.equal(health.ok, true);
    assert.equal(health.service, 'udg-music-battle');
    assert.equal(config.CHAT_MAX_PER_GAME, 1000, '聊天每局上限应为 1000 条');

    // 1.1 分享接口：返回本站地址和二维码 PNG
    const shareRes = await fetch(`${base}/api/share`);
    assert.equal(shareRes.status, 200);
    const share = await shareRes.json();
    assert.equal(share.ok, true);
    assert.equal(share.url, `${base}/`);
    assert.match(share.qr, /^data:image\/png;base64,/);
    const sharePng = Buffer.from(share.qr.split(',')[1], 'base64');
    assert.deepEqual([...sharePng.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
    console.log('[test] 分享二维码接口通过');

    // 2. 错误/缺失的校验凭证不能通过
    const badVerify = await fetch(`${base}/api/verify`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ payload: 'not-a-valid-payload' }),
    });
    assert.equal(badVerify.status, 400);
    assert.equal((await badVerify.json()).ok, false);

    // 3. WS 必须携带有效通行证
    await expectWsRejected(wsUrl);
    const rejectPass = await passCaptcha(base);
    await expectWsRejected(wsUrl, { Cookie: rejectPass });
    console.log('[test] 未完成人机校验或未登录的 WS 已拒绝（401）');

    // 4. 真实 Altcha 求解并校验
    const pass1 = await passCaptcha(base);
    const pass2 = await passCaptcha(base);
    console.log('[test] Altcha 真校验通过并拿到 HttpOnly 通行证');

    // 4.1 没有通行证不能登录/注册
    const noPass = await enterAccount(base, '', {
      nickname: '无通行证',
      password: 'pass0000',
      age: 20,
      gender: '男',
    });
    assert.equal(noPass.res.status, 401);
    assert.equal(noPass.body.code, 'CAPTCHA_REQUIRED');

    // 4.2 新昵称自动注册；新用户必须补全年龄和性别
    const missingProfile = await enterAccount(base, pass1, {
      nickname: '缺资料',
      password: 'pass0000',
    });
    assert.equal(missingProfile.res.status, 400);
    assert.equal(missingProfile.body.code, 'INVALID_PROFILE');

    const p1Enter = await enterAccount(base, pass1, {
      nickname: '测试甲',
      password: 'pass1234',
      age: 20,
      gender: '男',
      wechat: 'wx_test_1',
    });
    assert.equal(p1Enter.res.status, 200);
    assert.equal(p1Enter.body.created, true);
    assert.equal(p1Enter.body.user.nickname, '测试甲');
    assert.equal(p1Enter.body.user.region, '浙江');
    assert.ok(p1Enter.userCookie, '注册后应下发用户 Cookie');
    let p1Cookie = p1Enter.userCookie;

    const p2Enter = await enterAccount(base, pass2, {
      nickname: '测试乙',
      password: 'pass5678',
      age: 22,
      gender: '女',
    });
    assert.equal(p2Enter.res.status, 200);
    assert.equal(p2Enter.body.created, true);
    assert.equal(p2Enter.body.user.region, '浙江');
    assert.equal(p2Enter.body.user.wechat, '');
    const p2Cookie = p2Enter.userCookie;
    assert.ok(p2Cookie);

    // 4.3 已存在昵称：错误密码统一提示；只填昵称+密码也能登录
    const wrongPassword = await enterAccount(base, pass1, {
      nickname: '测试甲',
      password: 'wrong-pass',
    });
    assert.equal(wrongPassword.res.status, 409);
    assert.equal(wrongPassword.body.error, '昵称重复或密码错误');

    const login = await enterAccount(base, pass1, {
      nickname: '测试甲',
      password: 'pass1234',
    });
    assert.equal(login.res.status, 200);
    assert.equal(login.body.created, false);
    assert.ok(login.userCookie);
    p1Cookie = login.userCookie;

    // 4.3.1 显式登录/注册模式：登录不会静默注册，注册不会把同名账号当登录
    const explicitLogin = await enterAccount(base, pass1, {
      mode: 'login',
      nickname: '测试甲',
      password: 'pass1234',
    });
    assert.equal(explicitLogin.res.status, 200);
    assert.equal(explicitLogin.body.created, false);
    const unknownLogin = await enterAccount(base, pass1, {
      mode: 'login',
      nickname: '不存在的账号',
      password: 'pass1234',
    });
    assert.equal(unknownLogin.res.status, 409);
    assert.equal(unknownLogin.body.error, '账号不存在或密码错误');
    const duplicateRegister = await enterAccount(base, pass1, {
      mode: 'register',
      nickname: '测试甲',
      password: 'pass1234',
      age: 20,
      gender: '男',
    });
    assert.equal(duplicateRegister.res.status, 409);
    assert.match(duplicateRegister.body.error, /昵称已被注册/);
    assert.equal(duplicateRegister.userCookie, null, '注册冲突不应下发登录 Cookie');
    const invalidRegister = await enterAccount(base, pass1, {
      mode: 'register',
      nickname: '显式注册',
      password: 'pass9999',
      wechat: 'wx_explicit',
    });
    assert.equal(invalidRegister.res.status, 400);
    assert.equal(invalidRegister.body.code, 'INVALID_PROFILE');
    const explicitRegister = await enterAccount(base, pass1, {
      mode: 'register',
      nickname: '显式注册',
      password: 'pass9999',
      age: 19,
      gender: '女',
      wechat: 'wx_explicit',
    });
    assert.equal(explicitRegister.res.status, 200);
    assert.equal(explicitRegister.body.created, true);
    assert.ok(explicitRegister.userCookie, '注册成功后直接下发 Cookie（立即登录）');
    const explicitRegisterLogin = await enterAccount(base, pass1, {
      mode: 'login',
      nickname: '显式注册',
      password: 'pass9999',
    });
    assert.equal(explicitRegisterLogin.res.status, 200);
    assert.equal(explicitRegisterLogin.body.created, false);
    console.log('[test] 显式登录/注册模式、重复注册与缺失资料校验通过');

    // 4.4 会话、资料编辑与排行榜接口
    const meBefore = await apiJson(`${base}/api/me`, { cookie: p1Cookie });
    assert.equal(meBefore.res.status, 200);
    assert.equal(meBefore.body.user.nickname, '测试甲');
    assert.equal(meBefore.body.pass, false);

    const profileUpdate = await apiJson(`${base}/api/profile`, {
      method: 'PATCH',
      cookie: p1Cookie,
      body: { nickname: '测试甲', age: 20, gender: '男', wechat: 'wx_updated' },
    });
    assert.equal(profileUpdate.res.status, 200);
    assert.equal(profileUpdate.body.user.wechat, 'wx_updated');

    const p2ProfileUpdate = await apiJson(`${base}/api/profile`, {
      method: 'PATCH',
      cookie: p2Cookie,
      body: { nickname: '测试乙', age: 23, gender: '女', wechat: '' },
    });
    assert.equal(p2ProfileUpdate.res.status, 200);
    assert.equal(p2ProfileUpdate.body.user.age, 23);

    // 4.5 音乐人名册：运行时读取 SQLite；普通用户只读；管理员登录后可导入/删除
    const rosterBefore = await apiJson(`${base}/api/artists`);
    assert.equal(rosterBefore.res.status, 200);
    assert.equal(rosterBefore.body.ok, true);
    assert.ok(Array.isArray(rosterBefore.body.artists));
    assert.ok(rosterBefore.body.artists.length >= 10, '音乐人名册应至少包含 10 位歌手');
    assert.equal(rosterBefore.body.artists.some((artist) => artist.name === '周杰伦'), false, '旧华语歌手种子应已清空');
    const rosterByName = new Map(rosterBefore.body.artists.map((artist) => [artist.name, artist]));
    assert.equal(rosterByName.has('Taco'), true, '新名册应包含 Taco');
    assert.equal(rosterByName.get('Taco').neteaseId, '35169519', 'Taco 必须绑定 Human Register 的正确网易云 ID');
    assert.equal(typeof rosterByName.get('Taco').avatar, 'string', '公开名册应返回头像字段');
    for (const name of ['Billionhappy', '5IVE5IVE', 'Arthurnevawakes']) {
      assert.equal(rosterByName.has(name), true, `新名册应包含 ${name}`);
    }
    for (const name of ['侯土鳖', 'Jackie', 'Kai', 'Berlin', 'Cloudboi', 'OK', 'Dazzle曹轩', '大D(DLyn)', 'billi0n', 'anemptycity空城', 'Etic']) {
      assert.equal(rosterByName.has(name), false, `名册不应包含已删除艺人 ${name}`);
    }

    // 普通用户不能再维护名册，也不能读取管理员名册接口。
    const artistWithoutLogin = await apiJson(`${base}/api/artists`, {
      method: 'POST',
      body: { name: '周杰伦' },
    });
    assert.equal(artistWithoutLogin.res.status, 403);
    assert.equal(artistWithoutLogin.body.code, 'ADMIN_REQUIRED');

    const adminRosterAsUser = await apiJson(`${base}/api/admin/artists`, { cookie: p1Cookie });
    assert.equal(adminRosterAsUser.res.status, 401);

    // 管理员登录：错误密码不通过，正确密码下发独立的管理员 Cookie。
    const badAdminLogin = await apiJson(`${base}/api/admin/login`, {
      method: 'POST',
      body: { username: config.ADMIN_USERNAME, password: 'definitely-wrong' },
    });
    assert.equal(badAdminLogin.res.status, 401);
    assert.equal(badAdminLogin.body.code, 'ADMIN_AUTH_FAILED');
    const adminLoginRes = await fetch(`${base}/api/admin/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ username: config.ADMIN_USERNAME, password: config.ADMIN_PASSWORD }),
    });
    assert.equal(adminLoginRes.status, 200);
    const adminLoginBody = await adminLoginRes.json();
    assert.equal(adminLoginBody.ok, true);
    assert.equal(adminLoginBody.admin.username, config.ADMIN_USERNAME);
    const adminCookie = parseCookie(adminLoginRes);
    assert.match(adminCookie, /^udg_admin=/);

    const adminMe = await apiJson(`${base}/api/admin/me`, { cookie: adminCookie });
    assert.equal(adminMe.res.status, 200);
    assert.equal(adminMe.body.admin.username, config.ADMIN_USERNAME);
    const adminRoster = await apiJson(`${base}/api/admin/artists`, { cookie: adminCookie });
    assert.equal(adminRoster.res.status, 200);
    assert.equal(adminRoster.body.stats.seed, rosterBefore.body.artists.length);

    // 已存在的音乐人通过分享链接重复导入应返回 409。
    const artistDuplicate = await apiJson(`${base}/api/admin/artists`, {
      method: 'POST',
      cookie: adminCookie,
      body: { input: 'https://music.163.com/#/artist?id=35169519' },
    });
    assert.equal(artistDuplicate.res.status, 409);
    assert.equal(artistDuplicate.body.code, 'ARTIST_EXISTS');

    // 非法域名 / 非分享链接应被拒绝且不触发网易云查询。
    const artistBadLink = await apiJson(`${base}/api/admin/artists`, {
      method: 'POST',
      cookie: adminCookie,
      body: { input: 'https://example.com/artist?id=6452' },
    });
    assert.equal(artistBadLink.res.status, 400);
    assert.equal(artistBadLink.body.code, 'INVALID_ARTIST_LINK');

    // 管理员粘贴分享文本导入一位新歌手：必须带回头像并写入 SQLite。
    const imported = await apiJson(`${base}/api/admin/artists`, {
      method: 'POST',
      cookie: adminCookie,
      body: { input: '分享歌手: 周杰伦 https://music.163.com/#/artist?id=6452 (@网易云音乐)' },
    });
    assert.equal(imported.res.status, 201);
    assert.equal(imported.body.artist.name, '周杰伦');
    assert.equal(imported.body.artist.source, 'admin');
    assert.equal(imported.body.artist.neteaseId, '6452');
    assert.match(imported.body.artist.avatar, /^https:\/\//, '导入时应保存 HTTPS 头像地址');
    assert.ok(imported.body.artist.songCount >= 1, '导入的音乐人应至少有 1 首可用歌曲');

    const rosterAfterImport = await apiJson(`${base}/api/artists`);
    const importedPublic = rosterAfterImport.body.artists.find((artist) => artist.name === '周杰伦');
    assert.ok(importedPublic, '导入后公开名册应包含新歌手');
    assert.equal(importedPublic.avatar, imported.body.artist.avatar, '公开名册应携带歌手头像');
    assert.equal(rosterAfterImport.body.stats.admin, 1);

    // 删除后公开名册不再返回该音乐人。
    const removeRes = await apiJson(`${base}/api/admin/artists/${imported.body.artist.id}`, {
      method: 'DELETE',
      cookie: adminCookie,
    });
    assert.equal(removeRes.res.status, 200);
    const rosterAfter = await apiJson(`${base}/api/artists`);
    assert.equal(rosterAfter.body.artists.some((artist) => artist.name === '周杰伦'), false);
    assert.equal(rosterAfter.body.stats.admin, 0);
    console.log('[test] 管理员登录、只读隔离、分享链接导入、头像回传、查重与删除通过');

    const emptyBoard = await apiJson(`${base}/api/leaderboard`);
    assert.equal(emptyBoard.res.status, 200);
    assert.ok(Array.isArray(emptyBoard.body.leaderboard));
    console.log('[test] 注册、登录、错误提示、资料编辑与属地接口通过');

    // 5. 单人排队、取消、资料校验
    const p1 = await new Client(wsUrl, mergeCookies(pass1, p1Cookie)).open();
    const p2 = await new Client(wsUrl, mergeCookies(pass2, p2Cookie)).open();
    clients.push(p1, p2);
    p1.send('queue:join', {});
    const soloWaiting = await p1.waitFor('queue:waiting');
    assert.equal(soloWaiting.count, 1);
    p1.send('queue:cancel');
    await p1.waitFor('queue:cancelled');
    console.log('[test] 排队与取消通过');

    // 6. 两个真实客户端匹配
    p1.send('queue:join', {});
    await p1.waitFor('queue:waiting');
    p2.send('queue:join', {});
    const [match1, match2] = await Promise.all([
      p1.waitFor('match:found', () => true, 30000),
      p2.waitFor('match:found', () => true, 30000),
    ]);
    assert.equal(match1.total, config.QUESTION_COUNT);
    assert.equal(match2.total, config.QUESTION_COUNT);
    assert.equal(match1.opponent.nickname, '测试乙');
    assert.equal(match2.opponent.nickname, '测试甲');
    assert.equal(match1.opponent.gender, '女', '应下发对手选择的性别');
    assert.equal(match2.opponent.gender, '男', '应下发对手选择的性别');
    assert.equal(match1.opponent.age, 23, '应下发对手更新后的年龄');
    assert.equal(match1.opponent.region, '浙江');
    assert.equal(match2.opponent.region, '浙江');
    assert.equal(match1.opponent.wechat, undefined, '未填写微信号的对手不应下发该字段');
    assert.equal(match2.opponent.wechat, 'wx_updated', '填写微信号后应展示给本局对手');
    console.log(`[test] 双人匹配成功，共 ${config.QUESTION_COUNT} 题`);

    // 7. 完整 10 题流程
    let p1Score = 0;
    let p2Score = 0;
    let p1ChatCount = 0;
    let p2ChatCount = 0;
    const total = match1.total;
    for (let index = 0; index < total; index += 1) {
      const [prep1, prep2] = await Promise.all([
        p1.waitFor('question:prepare', (payload) => payload.index === index, 30000),
        p2.waitFor('question:prepare', (payload) => payload.index === index, 30000),
      ]);
      assert.equal(prep1.total, total);
      assert.equal(prep2.total, total);
      assert.match(prep1.audio, /^https:\/\//, '音频链接应被规范为 HTTPS');
      assert.equal(prep1.clipStart, config.CLIP_START_SECONDS);
      assert.equal(prep1.clipSeconds, config.CLIP_SECONDS);
      assert.equal(prep1.audio, prep2.audio, '双方应收到同一音频');
      assert.equal(typeof prep1.attempt, 'number', '准备消息应携带 attempt');
      assert.equal(prep1.attempt, prep2.attempt);
      p1.send('question:ready', { index, attempt: prep1.attempt });
      p2.send('question:ready', { index, attempt: prep2.attempt });

      const [start1, start2] = await Promise.all([
        p1.waitFor('question:start', (payload) => payload.index === index, 15000),
        p2.waitFor('question:start', (payload) => payload.index === index, 15000),
      ]);
      assert.equal(start1.options.length, config.OPTION_COUNT);
      assert.equal(start2.options.length, config.OPTION_COUNT);
      assert.equal(start1.durationMs, config.ANSWER_MS);
      assert.equal(start1.startAt, start2.startAt, '双方应使用同一个服务端开始时间');
      for (const option of start1.options) {
        assert.equal(typeof option.id, 'string');
        assert.equal(typeof option.text, 'string');
        assert.equal(option.correct, undefined, '选项不能泄露正确答案标记');
      }

      if (index === 0) {
        // 第一题测试聊天：p1 发一条，p2 收到；p1 立即再发触发限频
        p1.send('chat:send', { text: '加油！' });
        const received = await p2.waitFor('chat:message');
        assert.equal(received.from, 'opponent');
        assert.equal(received.text, '加油！');
        p1.send('chat:send', { text: '太快了' });
        const tooFast = await p1.waitFor('error');
        assert.equal(tooFast.code, 'CHAT_TOO_FAST');
        p1ChatCount += 1;
      }
      if (index === 1) {
        // 第二题 p2 发一条，p1 收到
        await sleep(2100);
        p2.send('chat:send', { text: '好题' });
        const received = await p1.waitFor('chat:message', (payload) => payload.text === '好题');
        assert.equal(received.from, 'opponent');
        assert.equal(received.text, '好题');
        p2ChatCount += 1;
      }

      // 为了覆盖先后答，故意让 p1 先答、p2 晚 200ms 答；答案本身随机
      await sleep(Math.max(0, start1.startAt + 30 - Date.now()));
      p1.send('answer', { index, optionId: start1.options[0].id });
      await p1.waitFor('answer:ack', (payload) => payload.index === index);
      const result1 = await p1.waitFor('answer:result', (payload) => payload.index === index);
      assert.equal(result1.optionId, start1.options[0].id);
      assert.equal(typeof result1.correct, 'boolean');
      assert.equal(result1.waitingForOpponent, true);
      assert.equal(result1.correctOptionId, undefined, '个人即时反馈不能提前泄露正确答案');
      assert.equal(result1.correctText, undefined, '个人即时反馈不能提前泄露正确答案');
      assert.equal(p1.hasEvent('question:complete', (payload) => payload.index === index), false, '只有一方作答时不应完整揭晓');
      await sleep(200);
      p2.send('answer', { index, optionId: start2.options[1].id });
      await p2.waitFor('answer:ack', (payload) => payload.index === index);
      const result2 = await p2.waitFor('answer:result', (payload) => payload.index === index);
      assert.equal(result2.optionId, start2.options[1].id);
      assert.equal(typeof result2.correct, 'boolean');
      assert.equal(result2.waitingForOpponent, false);

      const [reveal1, reveal2] = await Promise.all([
        p1.waitFor('question:complete', (payload) => payload.index === index, 15000),
        p2.waitFor('question:complete', (payload) => payload.index === index, 15000),
      ]);
      assert.equal(result1.correct, reveal1.youCorrect, 'p1 个人反馈的对错应与最终揭晓一致');
      assert.equal(result1.delta, reveal1.yourDelta, 'p1 个人反馈的得分应与最终揭晓一致');
      assert.equal(result1.yourScore, reveal1.yourScore);
      assert.equal(result2.correct, reveal2.youCorrect, 'p2 个人反馈的对错应与最终揭晓一致');
      assert.equal(result2.delta, reveal2.yourDelta, 'p2 个人反馈的得分应与最终揭晓一致');
      assert.equal(result2.yourScore, reveal2.yourScore);
      assert.equal(reveal1.total, total);
      assert.equal(reveal2.total, total);
      assert.ok(start1.options.some((option) => option.id === reveal1.correctOptionId));
      assert.equal(reveal1.correctOptionId, reveal2.correctOptionId);
      assert.equal(reveal1.correctText, reveal2.correctText);
      assert.equal(reveal1.song.name, reveal1.correctText);
      assert.equal(reveal1.yourScore, p1Score + reveal1.yourDelta);
      assert.equal(reveal1.opponentScore, p2Score + reveal1.opponentDelta);
      assert.equal(reveal2.yourScore, p2Score + reveal2.yourDelta);
      assert.equal(reveal2.opponentScore, p1Score + reveal1.yourDelta);
      assert.equal(reveal1.yourScore, reveal2.opponentScore, '双方看到的 p1 分数一致');
      assert.equal(reveal1.opponentScore, reveal2.yourScore, '双方看到的 p2 分数一致');
      assert.ok([0, config.FIRST_CORRECT, config.LATER_CORRECT].includes(reveal1.yourDelta));
      assert.ok([0, config.FIRST_CORRECT, config.LATER_CORRECT].includes(reveal1.opponentDelta));
      p1Score = reveal1.yourScore;
      p2Score = reveal1.opponentScore;
      console.log(`[test] 第 ${index + 1}/${total} 题揭晓：${reveal1.correctText}，比分 ${p1Score}:${p2Score}`);
    }

    const [end1, end2] = await Promise.all([
      p1.waitFor('game:end', () => true, 20000),
      p2.waitFor('game:end', () => true, 20000),
    ]);
    assert.equal(end1.total, total);
    assert.equal(end2.total, total);
    assert.equal(end1.summary.length, total);
    assert.equal(end2.summary.length, total);
    assert.equal(end1.yourScore, p1Score);
    assert.equal(end1.opponentScore, p2Score);
    assert.equal(end2.yourScore, p2Score);
    assert.equal(end2.opponentScore, p1Score);
    const expectedWinner1 = p1Score > p2Score ? 'you' : p1Score < p2Score ? 'opponent' : 'draw';
    const expectedWinner2 = p2Score > p1Score ? 'you' : p2Score < p1Score ? 'opponent' : 'draw';
    assert.equal(end1.winner, expectedWinner1);
    assert.equal(end2.winner, expectedWinner2);
    assert.equal(end1.summary[0].index, 1);
    assert.equal(end1.summary[total - 1].index, total);
    assert.equal(end1.recorded, true, '结算应写入对局统计');
    assert.equal(end1.postgame, true, '真人正常结束应进入赛后房间');
    assert.equal(end2.postgame, true);
    assert.equal(end1.chatAvailable, true, '真人赛后应可以继续聊天');
    assert.equal(end1.rematchAvailable, true, '双方在线时应可以发起再战');
    assert.equal(end1.round, 1);
    assert.equal(end1.opponentIsBot, false);
    console.log(`[test] 结算通过：${p1Score}:${p2Score}，winner=${end1.winner}`);

    // 8. 排行榜记录两局参与者；胜者胜率 100%，负者 0%
    const boardRes = await apiJson(`${base}/api/leaderboard`, { cookie: p1Cookie });
    assert.equal(boardRes.res.status, 200);
    assert.equal(boardRes.body.leaderboard.length, 2);
    const p1Row = boardRes.body.leaderboard.find((row) => row.nickname === '测试甲');
    const p2Row = boardRes.body.leaderboard.find((row) => row.nickname === '测试乙');
    assert.ok(p1Row && p2Row);
    assert.equal(p1Row.gamesPlayed, 1);
    assert.equal(p2Row.gamesPlayed, 1);
    if (end1.winner === 'you') {
      assert.equal(p1Row.wins, 1);
      assert.equal(p1Row.winRate, 100);
      assert.equal(p2Row.wins, 0);
      assert.equal(p2Row.winRate, 0);
    } else if (end1.winner === 'opponent') {
      assert.equal(p2Row.wins, 1);
      assert.equal(p2Row.winRate, 100);
      assert.equal(p1Row.wins, 0);
      assert.equal(p1Row.winRate, 0);
    } else {
      assert.equal(p1Row.wins, 0);
      assert.equal(p2Row.wins, 0);
      assert.equal(p1Row.winRate, 0);
      assert.equal(p2Row.winRate, 0);
    }
    console.log('[test] 排行榜统计通过');

    const p1Id = p1Enter.body.user.id;
    const p2Id = p2Enter.body.user.id;

    // 9. 真人正常结束后保留房间：不能再答题，但可以继续聊天和发起再战
    p1.send('answer', { index: 0, optionId: 'o1' });
    const notAnswering = await p1.waitFor('error');
    assert.equal(notAnswering.code, 'NOT_ANSWERING');
    p2.send('chat:send', { text: '赛后继续聊' });
    const postgameChat = await p1.waitFor('chat:message', (payload) => payload.text === '赛后继续聊');
    assert.equal(postgameChat.from, 'opponent');
    console.log('[test] 真人赛后保留房间、继续聊天通过');

    // 9.1 再战邀请：发送/取消、拒绝、过期、接受后重置房间并完整打完第 2 局
    p1.send('rematch:invite');
    const [rematchSent1, rematchInvited1] = await Promise.all([
      p1.waitFor('rematch:sent'),
      p2.waitFor('rematch:invited'),
    ]);
    assert.equal(rematchInvited1.fromId, p1Id);
    assert.equal(rematchSent1.expiresAt, rematchInvited1.expiresAt);
    p1.send('rematch:cancel');
    await Promise.all([
      p1.waitFor('rematch:cancelled'),
      p2.waitFor('rematch:cancelled'),
    ]);

    p1.send('rematch:invite');
    await Promise.all([
      p1.waitFor('rematch:sent'),
      p2.waitFor('rematch:invited'),
    ]);
    p2.send('rematch:respond', { accept: false });
    await Promise.all([
      p1.waitFor('rematch:declined'),
      p2.waitFor('rematch:declined'),
    ]);

    p1.send('rematch:invite');
    await Promise.all([
      p1.waitFor('rematch:sent'),
      p2.waitFor('rematch:invited'),
    ]);
    await Promise.all([
      p1.waitFor('rematch:expired', () => true, 5000),
      p2.waitFor('rematch:expired', () => true, 5000),
    ]);

    p2.send('rematch:invite');
    const [lateInvited, lateSent] = await Promise.all([
      p1.waitFor('rematch:invited'),
      p2.waitFor('rematch:sent'),
    ]);
    assert.equal(lateInvited.fromId, p2Id);
    assert.ok(lateSent.expiresAt > Date.now());
    p1.send('rematch:respond', { accept: true });
    const [rematchStarted1, rematchStarted2] = await Promise.all([
      p1.waitFor('rematch:started', () => true, 15000),
      p2.waitFor('rematch:started', () => true, 15000),
    ]);
    assert.equal(rematchStarted1.round, 2);
    assert.equal(rematchStarted2.round, 2);
    assert.equal(rematchStarted1.total, total);
    let rematchP1Score = 0;
    let rematchP2Score = 0;
    for (let index = 0; index < total; index += 1) {
      const [prep1, prep2] = await Promise.all([
        p1.waitFor('question:prepare', (payload) => payload.index === index, 30000),
        p2.waitFor('question:prepare', (payload) => payload.index === index, 30000),
      ]);
      p1.send('question:ready', { index, attempt: prep1.attempt });
      p2.send('question:ready', { index, attempt: prep2.attempt });
      const [start1, start2] = await Promise.all([
        p1.waitFor('question:start', (payload) => payload.index === index, 15000),
        p2.waitFor('question:start', (payload) => payload.index === index, 15000),
      ]);
      p1.send('answer', { index, optionId: start1.options[0].id });
      p2.send('answer', { index, optionId: start2.options[1].id });
      const [reveal1] = await Promise.all([
        p1.waitFor('question:complete', (payload) => payload.index === index, 15000),
        p2.waitFor('question:complete', (payload) => payload.index === index, 15000),
      ]);
      rematchP1Score = reveal1.yourScore;
      rematchP2Score = reveal1.opponentScore;
    }
    const [rematchEnd1, rematchEnd2] = await Promise.all([
      p1.waitFor('game:end', (payload) => payload.round === 2, 20000),
      p2.waitFor('game:end', (payload) => payload.round === 2, 20000),
    ]);
    assert.equal(rematchEnd1.recorded, true);
    assert.equal(rematchEnd1.postgame, true);
    assert.equal(rematchEnd1.chatAvailable, true);
    assert.equal(rematchEnd1.rematchAvailable, true);
    assert.equal(rematchEnd1.yourScore, rematchP1Score);
    assert.equal(rematchEnd2.yourScore, rematchP2Score);
    assert.equal(rematchEnd1.opponentScore, rematchP2Score);
    console.log(`[test] 再战邀请/取消/拒绝/过期/接受与第 2 局通过（${rematchP1Score}:${rematchP2Score}）`);

    // 第 2 局赛后：任一方离开即关闭房间，另一方不能继续聊天
    p1.send('postgame:leave');
    await p1.waitFor('postgame:left');
    const closedNotice = await p2.waitFor('postgame:closed');
    assert.equal(closedNotice.reason, 'opponent_left');
    assert.equal(closedNotice.chatAvailable, false);
    p2.send('chat:send', { text: '对方还在吗' });
    const chatClosed = await p2.waitFor('error', (payload) => payload.code === 'CHAT_UNAVAILABLE');
    assert.equal(chatClosed.code, 'CHAT_UNAVAILABLE');
    p2.send('postgame:leave');
    await p2.waitFor('postgame:left');
    console.log('[test] 真人赛后任一方离开后关闭房间通过');

    // 9.2 独立资料页接口、昵称搜索、好友申请与真实在线邀请
    const profileUnauth = await apiJson(`${base}/api/profile`);
    assert.equal(profileUnauth.res.status, 401);
    const ownProfile = await apiJson(`${base}/api/profile`, { cookie: p1Cookie });
    assert.equal(ownProfile.res.status, 200);
    assert.equal(ownProfile.body.user.id, p1Id);
    assert.equal(ownProfile.body.relationship, 'self');
    assert.equal(ownProfile.body.user.presence.online, true);
    assert.equal(ownProfile.body.stats.gamesPlayed, 2, '包含首局与再战一局');
    assert.equal(ownProfile.body.stats.wins + 0 <= 2, true);
    assert.equal(ownProfile.body.recentMatches.length, 2);
    assert.equal(ownProfile.body.recentMatches[0].opponentId, p2Id);
    assert.equal(ownProfile.body.recentMatches[0].forfeit, false);

    const searchResult = await apiJson(`${base}/api/users/search?q=${encodeURIComponent('测试乙')}`, {
      cookie: p1Cookie,
    });
    assert.equal(searchResult.res.status, 200);
    assert.equal(searchResult.body.results.length, 1);
    assert.equal(searchResult.body.results[0].id, p2Id);
    assert.equal(searchResult.body.results[0].relationship, 'none');
    assert.equal(searchResult.body.results[0].wechat, undefined, '搜索结果不能泄露微信号');

    p1.send('invite:send', { userId: p2Id });
    const notFriends = await p1.waitFor('error', (payload) => payload.code === 'NOT_FRIENDS');
    assert.equal(notFriends.code, 'NOT_FRIENDS');

    const friendRequest = await apiJson(`${base}/api/friends/requests`, {
      method: 'POST',
      cookie: p1Cookie,
      body: { userId: p2Id },
    });
    assert.equal(friendRequest.res.status, 201);
    assert.equal(friendRequest.body.autoAccepted, false);
    assert.ok(friendRequest.body.request?.id > 0);
    const requestNotice = await p2.waitFor('friend:request');
    assert.equal(requestNotice.request.id, friendRequest.body.request.id);
    assert.equal(requestNotice.request.user.id, p1Id);
    assert.equal(requestNotice.request.user.wechat, undefined);

    const p2Pending = await apiJson(`${base}/api/friends`, { cookie: p2Cookie });
    assert.equal(p2Pending.res.status, 200);
    assert.equal(p2Pending.body.friends.length, 0);
    assert.equal(p2Pending.body.incoming.length, 1);
    assert.equal(p2Pending.body.incoming[0].id, friendRequest.body.request.id);
    assert.equal(p2Pending.body.incoming[0].user.presence.online, true);

    const acceptRes = await apiJson(`${base}/api/friends/requests/${friendRequest.body.request.id}/accept`, {
      method: 'POST',
      cookie: p2Cookie,
    });
    assert.equal(acceptRes.res.status, 200);
    assert.equal(acceptRes.body.accepted, true);
    await Promise.all([
      p1.waitFor('friend:updated'),
      p2.waitFor('friend:updated'),
    ]);

    const p1Friends = await apiJson(`${base}/api/friends`, { cookie: p1Cookie });
    assert.equal(p1Friends.res.status, 200);
    assert.equal(p1Friends.body.friends.length, 1);
    assert.equal(p1Friends.body.friends[0].id, p2Id);
    assert.equal(p1Friends.body.friends[0].presence.online, true);
    assert.equal(p1Friends.body.friends[0].presence.busy, false);
    assert.equal(p1Friends.body.counts.online, 1);
    const p2Friends = await apiJson(`${base}/api/friends`, { cookie: p2Cookie });
    assert.equal(p2Friends.body.friends[0].id, p1Id);

    const friendProfile = await apiJson(`${base}/api/users/${p2Id}`, { cookie: p1Cookie });
    assert.equal(friendProfile.res.status, 200);
    assert.equal(friendProfile.body.relationship, 'friend');
    assert.ok(friendProfile.body.friendsSince > 0);
    assert.equal(friendProfile.body.recentMatches.length, 2);
    assert.equal(friendProfile.body.recentMatches[0].opponentId, p1Id);
    assert.equal(friendProfile.body.user.wechat, undefined, '查看他人资料不能泄露微信号');

    const alreadyFriends = await apiJson(`${base}/api/friends/requests`, {
      method: 'POST',
      cookie: p1Cookie,
      body: { userId: p2Id },
    });
    assert.equal(alreadyFriends.res.status, 409);
    assert.equal(alreadyFriends.body.code, 'ALREADY_FRIENDS');

    // 好友在线：先发送、对方拒绝；再次发送、对方接受后直接进入对局。
    p1.send('invite:send', { userId: p2Id });
    const [sent1, received1] = await Promise.all([
      p1.waitFor('invite:sent'),
      p2.waitFor('invite:received'),
    ]);
    assert.equal(sent1.inviteId, received1.inviteId);
    assert.equal(sent1.to.id, p2Id);
    assert.equal(sent1.to.wechat, undefined);
    assert.equal(received1.from.id, p1Id);
    assert.equal(received1.from.wechat, undefined);
    assert.ok(received1.expiresAt > Date.now());
    p2.send('invite:decline', { inviteId: received1.inviteId });
    const [declined1, declined2] = await Promise.all([
      p1.waitFor('invite:closed', (payload) => payload.inviteId === received1.inviteId),
      p2.waitFor('invite:closed', (payload) => payload.inviteId === received1.inviteId),
    ]);
    assert.equal(declined1.reason, 'declined');
    assert.equal(declined2.reason, 'declined');

    p1.send('invite:send', { userId: p2Id });
    const [, received2] = await Promise.all([
      p1.waitFor('invite:sent'),
      p2.waitFor('invite:received'),
    ]);
    p2.send('invite:accept', { inviteId: received2.inviteId });
    const [accepted, inviteMatch1, inviteMatch2] = await Promise.all([
      p1.waitFor('invite:closed', (payload) => payload.inviteId === received2.inviteId),
      p1.waitFor('match:found', () => true, 15000),
      p2.waitFor('match:found', () => true, 15000),
    ]);
    assert.equal(accepted.reason, 'accepted');
    assert.equal(inviteMatch1.opponent.nickname, '测试乙');
    assert.equal(inviteMatch2.opponent.nickname, '测试甲');
    // 好友邀请进入的就是普通对局房间：中途离场同样按胜负结算并记入胜场。
    const p1WinsBeforeFriendGame = ownProfile.body.stats.wins;
    const p2WinsBeforeFriendGame = friendProfile.body.stats.wins;
    p2.close();
    const friendEnd = await p1.waitFor('game:end', () => true, 10000);
    assert.equal(friendEnd.recorded, true, '好友对局应写入对局统计');
    assert.equal(friendEnd.forfeit, true);
    assert.equal(friendEnd.winner, 'you');
    const p1AfterFriendGame = await apiJson(`${base}/api/users/${p1Id}`, { cookie: p1Cookie });
    const p2AfterFriendGame = await apiJson(`${base}/api/users/${p2Id}`, { cookie: p1Cookie });
    assert.equal(p1AfterFriendGame.res.status, 200);
    assert.equal(p2AfterFriendGame.res.status, 200);
    assert.equal(p1AfterFriendGame.body.stats.gamesPlayed, 3, '好友对局应增加场次');
    assert.equal(p1AfterFriendGame.body.stats.wins, p1WinsBeforeFriendGame + 1, '好友对局获胜应增加胜场');
    assert.equal(p2AfterFriendGame.body.stats.gamesPlayed, 3, '好友对局应增加双方场次');
    assert.equal(p2AfterFriendGame.body.stats.wins, p2WinsBeforeFriendGame, '好友对局落败不应增加胜场');
    assert.equal(p1AfterFriendGame.body.recentMatches[0].opponentId, p2Id);
    assert.equal(p1AfterFriendGame.body.recentMatches[0].forfeit, true);
    console.log('[test] 好友在线对局计入场次与胜场通过');
    console.log('[test] 独立资料、好友搜索/申请/通过、在线邀请/拒绝/接受通过');

    // 10. 退出登录清除用户 Cookie
    const logoutRes = await fetch(`${base}/api/logout`, {
      method: 'POST',
      headers: { cookie: p1Cookie },
    });
    assert.equal(logoutRes.status, 200);
    const logoutCookie = logoutRes.headers.get('set-cookie') || '';
    assert.match(logoutCookie, /udg_user=;/);
    const meAfter = await apiJson(`${base}/api/me`);
    assert.equal(meAfter.body.user, null);
    console.log('[test] 退出登录通过');

    console.log('[test] 全部端到端测试通过 ✅');
  } finally {
    for (const client of clients) client.close();
    if (serverStarted) gameServer.shutdown();
    if (musicChild && !musicChild.killed) {
      try {
        musicChild.kill();
      } catch {
        // ignore
      }
    }
  }
}

main().catch((error) => {
  console.error('[test] 失败：', error);
  process.exitCode = 1;
});
