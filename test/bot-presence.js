'use strict';

/**
 * 人机兜底 / 在线人数 / 取消匹配 / 离场判负 端到端测试（需要 Node 22+）。
 * 复用本机 MFC 音乐接口（MUSIC_API_BASE，默认 http://127.0.0.1:3456）。
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const altchaV1 = require('altcha-lib/v1');
const WebSocket = require('ws');

const ROOT = path.resolve(__dirname, '..');
const TEST_DB = path.join(ROOT, '.tmp', 'test-bot-presence.sqlite');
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
process.env.QUESTION_COUNT = '12';
process.env.OPTION_COUNT = '2';
process.env.ANSWER_MS = '1200';
process.env.REVEAL_MS = '120';
process.env.PREPARE_TIMEOUT_MS = '5000';
process.env.PREPARE_WAIT_MS = '5000';
process.env.PACK_TARGET = '1';
process.env.BOT_AFTER_MS = '350';
process.env.BOT_ACCURACY = '1';
process.env.BOT_ANSWER_MIN_MS = '250';
process.env.BOT_ANSWER_MAX_MS = '300';
process.env.BOT_FOLLOW_UP_MS = '120';
process.env.BOT_POSTGAME_WAIT_MS = '800';
process.env.BOT_REMATCH_ACCEPT_MS = '150';
process.env.DEV_SKIP_CAPTCHA = 'false';
process.env.MUSIC_API_BASE = process.env.TEST_MUSIC_BASE || process.env.MUSIC_API_BASE || 'http://127.0.0.1:3456';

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
    if (!['127.0.0.1', 'localhost'].includes(base.hostname)) throw new Error(`无法连接远程音乐接口：${config.MUSIC_API_BASE}`);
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
  const first = (res.headers.get('set-cookie') || '').split(';')[0];
  if (!first || !first.includes('=')) throw new Error('响应没有 Set-Cookie');
  return first;
}

async function passCaptcha(base) {
  const challenge = await (await fetch(`${base}/api/altcha/challenge`)).json();
  const { promise } = altchaV1.solveChallenge(challenge.challenge, challenge.salt, challenge.algorithm, challenge.maxnumber);
  const solution = await promise;
  const payload = Buffer.from(JSON.stringify({ ...challenge, number: solution.number })).toString('base64');
  const verifyRes = await fetch(`${base}/api/verify`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ payload }),
  });
  assert.equal(verifyRes.status, 200);
  return parseCookie(verifyRes);
}

async function enterAccount(base, passCookie, payload) {
  const res = await fetch(`${base}/api/enter`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: passCookie },
    body: JSON.stringify(payload),
  });
  const body = await res.json();
  assert.equal(res.status, 200, `注册/登录失败：${JSON.stringify(body)}`);
  return parseCookie(res);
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
    this.ws.on('message', (data) => {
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
    });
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
        reject(new Error(`等待 ${type} 超时（已收到：${this.events.map((event) => event.type).join(',') || '无'}）`));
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

async function health(base) {
  return (await fetch(`${base}/api/health`)).json();
}

async function main() {
  let musicChild = null;
  let started = false;
  const clients = [];
  try {
    musicChild = await ensureMusic();
    await gameServer.start(0, '127.0.0.1');
    started = true;
    const port = gameServer.server.address().port;
    const base = `http://127.0.0.1:${port}`;
    const wsUrl = `ws://127.0.0.1:${port}/ws`;

    const pass1 = await passCaptcha(base);
    const pass2 = await passCaptcha(base);
    const pass3 = await passCaptcha(base);
    const cookie1 = await enterAccount(base, pass1, { nickname: '机器人测试', password: 'pass1234', age: 20, gender: '男', wechat: 'wx_bot_test' });
    const cookie2 = await enterAccount(base, pass2, { nickname: '取消测试', password: 'pass1234', age: 21, gender: '女' });
    const cookie3 = await enterAccount(base, pass3, { nickname: '离场测试', password: 'pass1234', age: 22, gender: '男' });

    console.log('[test] 在线人数与 WS 连接生命周期');
    const c1 = await new Client(wsUrl, `${pass1}; ${cookie1}`).open();
    clients.push(c1);
    await c1.waitFor('presence', (p) => p.online === 1);
    assert.equal((await health(base)).stats.online, 1);

    const c2 = await new Client(wsUrl, `${pass2}; ${cookie2}`).open();
    clients.push(c2);
    await c1.waitFor('presence', (p) => p.online === 2);
    c2.close();
    await c1.waitFor('presence', (p) => p.online === 1);
    assert.equal((await health(base)).stats.online, 1);

    console.log('[test] 取消匹配后不会触发人机兜底');
    const c2b = await new Client(wsUrl, `${pass2}; ${cookie2}`).open();
    clients.push(c2b);
    c2b.send('queue:join', {});
    const waiting = await c2b.waitFor('queue:waiting');
    assert.equal(waiting.botAfterMs, 350);
    assert.equal((await health(base)).stats.matching, 1);
    c2b.send('queue:cancel');
    await c2b.waitFor('queue:cancelled');
    assert.equal((await health(base)).stats.matching, 0);
    await sleep(500);
    assert.equal(c2b.hasEvent('match:found'), false, '取消后不应再收到匹配成功');
    c2b.close();
    await c1.waitFor('presence', (p) => p.online === 1);

    console.log('[test] 单人等待后人机兜底，立即计分/揭晓，bot 追答');
    const queueAt = Date.now();
    c1.send('queue:join', {});
    const waitingBot = await c1.waitFor('queue:waiting');
    assert.equal(waitingBot.botAfterMs, 350);
    const match = await c1.waitFor('match:found', () => true, 30000);
    assert.ok(Date.now() - queueAt >= 300, '人机兜底应等待 BOT_AFTER_MS');
    assert.equal(match.total, 12);
    assert.equal(typeof match.opponent.nickname, 'string');
    assert.ok(match.opponent.nickname.length > 0);
    assert.equal(match.opponent.wechat, undefined, 'bot 不下发微信号');

    let humanScore = 0;
    let botScore = 0;
    let humanCorrectCount = 0;
    let botFollowUpCount = 0;
    for (let index = 0; index < match.total; index += 1) {
      const prep = await c1.waitFor('question:prepare', (p) => p.index === index, 30000);
      assert.match(prep.audio, /^https:\/\//);
      assert.equal(typeof prep.attempt, 'number', '准备消息应携带 attempt');
      c1.send('question:ready', { index, attempt: prep.attempt });
      const start = await c1.waitFor('question:start', (p) => p.index === index, 15000);
      assert.equal(start.options.length, 2);
      assert.equal(start.options.some((option) => option.id === 'o1'), true);
      await sleep(Math.max(0, start.startAt + 20 - Date.now()));
      const chosen = start.options[0];
      c1.send('answer', { index, optionId: chosen.id });
      const ack = await c1.waitFor('answer:ack', (p) => p.index === index, 5000);
      assert.equal(ack.index, index);
      const result = await c1.waitFor('answer:result', (p) => p.index === index, 5000);
      assert.equal(result.index, index);
      assert.equal(result.optionId, chosen.id);
      assert.equal(typeof result.correct, 'boolean');
      assert.equal(result.waitingForOpponent, true, '人先答后应保留等待对手状态');
      await sleep(40);
      assert.equal(c1.hasEvent('question:complete', (p) => p.index === index), false, '未双方作答前不应提前揭晓正确答案');
      const complete = await c1.waitFor('question:complete', (p) => p.index === index, 5000);
      assert.equal(result.correct, complete.youCorrect, '个人反馈的对错应与最终揭晓一致');
      assert.equal(result.delta, complete.yourDelta, '个人反馈的得分应与最终揭晓一致');
      assert.equal(result.yourScore, complete.yourScore);
      assert.ok(start.options.some((option) => option.id === complete.correctOptionId));
      assert.equal(complete.opponentCorrect, true, 'BOT_ACCURACY=1 时 bot 应始终答对');
      assert.equal(complete.yourChoice, chosen.id);
      assert.equal(complete.opponentChoice, complete.correctOptionId);
      if (complete.youCorrect) {
        humanCorrectCount += 1;
        assert.equal(complete.yourDelta, config.FIRST_CORRECT, '真人先答对应得先手分');
        assert.equal(complete.opponentDelta, config.LATER_CORRECT, 'bot 追答应得后手分');
        botFollowUpCount += 1;
      } else {
        assert.equal(complete.yourDelta, 0);
        assert.equal(complete.opponentDelta, config.FIRST_CORRECT, 'bot 先答对应得先手分');
      }
      humanScore += complete.yourDelta;
      botScore += complete.opponentDelta;
      assert.equal(complete.yourScore, humanScore);
      assert.equal(complete.opponentScore, botScore);
    }
    const end = await c1.waitFor('game:end', () => true, 10000);
    assert.equal(end.total, 12);
    assert.equal(end.summary.length, 12);
    assert.equal(end.yourScore, humanScore);
    assert.equal(end.opponentScore, botScore);
    assert.equal(end.recorded, true);
    assert.equal(end.forfeit, false);
    assert.equal(end.reason, 'score');
    assert.equal(end.postgame, true, '人机正常结束后应保留赛后房间等待再战邀请');
    assert.equal(end.opponentIsBot, true);
    assert.equal(end.chatAvailable, true, '人机局结束后应允许继续聊天');
    assert.equal(end.rematchAvailable, true, '人机局结束后应允许发起再战');
    c1.send('chat:send', { text: '还在吗' });
    const chatEcho = await c1.waitFor('chat:message', (p) => p.from === 'you' && p.text === '还在吗', 3000);
    assert.equal(chatEcho.from, 'you', '人机房聊天应回显自己的消息');
    await sleep(120);
    assert.equal(c1.hasEvent('chat:message', (p) => p.from === 'opponent'), false, '人机不需要回复聊天');
    const postgameClosed = await c1.waitFor('postgame:closed', () => true, 3000);
    assert.equal(postgameClosed.reason, 'opponent_left');
    assert.equal(postgameClosed.chatAvailable, false);
    assert.equal(postgameClosed.rematchAvailable, false);
    assert.equal((await health(base)).stats.rooms, 1, '人机离开后保留真人所在的赛后房间');
    c1.send('chat:send', { text: '还在吗' });
    const noPostChat = await c1.waitFor('error', (p) => p.code === 'CHAT_UNAVAILABLE');
    assert.equal(noPostChat.code, 'CHAT_UNAVAILABLE', '人机离开后聊天应关闭');
    c1.send('postgame:leave');
    await c1.waitFor('postgame:left', () => true, 3000);
    c1.send('queue:join', {});
    await c1.waitFor('queue:waiting', () => true, 5000);
    c1.send('queue:cancel');
    await c1.waitFor('queue:cancelled', () => true, 5000);
    assert.equal((await health(base)).stats.matching, 0);
    console.log(`[test] 人机局完成：真人 ${humanScore}:${botScore} bot；真人先答对 ${humanCorrectCount} 题，bot 追答 ${botFollowUpCount} 次`);

    const boardAfterBot = await (await fetch(`${base}/api/leaderboard`, { headers: { cookie: `${pass1}; ${cookie1}` } })).json();
    assert.equal(boardAfterBot.leaderboard.length, 1, 'bot 不应出现在排行榜');
    assert.equal(boardAfterBot.leaderboard[0].nickname, '机器人测试');
    assert.equal(boardAfterBot.leaderboard[0].gamesPlayed, 1);
    assert.equal(boardAfterBot.leaderboard[0].wins, end.winner === 'you' ? 1 : 0);

    console.log('[test] 人机赛后 10 秒内邀请再战，人机自动接受并复用同一房间');
    c1.send('queue:join', {});
    await c1.waitFor('queue:waiting', () => true, 5000);
    const match2 = await c1.waitFor('match:found', () => true, 30000);
    assert.equal(match2.total, 12);
    for (let index = 0; index < match2.total; index += 1) {
      const prep = await c1.waitFor('question:prepare', (p) => p.index === index, 30000);
      c1.send('question:ready', { index, attempt: prep.attempt });
      const start = await c1.waitFor('question:start', (p) => p.index === index, 15000);
      await sleep(Math.max(0, start.startAt + 20 - Date.now()));
      c1.send('answer', { index, optionId: start.options[0].id });
      await c1.waitFor('answer:ack', (p) => p.index === index, 5000);
      await c1.waitFor('answer:result', (p) => p.index === index, 5000);
      await c1.waitFor('question:complete', (p) => p.index === index, 5000);
    }
    const end2 = await c1.waitFor('game:end', () => true, 10000);
    assert.equal(end2.opponentIsBot, true);
    assert.equal(end2.postgame, true);
    assert.equal(end2.chatAvailable, true);
    assert.equal(end2.rematchAvailable, true);
    const inviteAt = Date.now();
    c1.send('rematch:invite', {});
    const rematchSent = await c1.waitFor('rematch:sent', () => true, 3000);
    assert.ok(rematchSent.expiresAt > Date.now(), '再战邀请应有有效期');
    const rematchStarted = await c1.waitFor('rematch:started', () => true, 3000);
    assert.equal(rematchStarted.round, 2, '人机再战应在同一房间开始第 2 局');
    assert.ok(Date.now() - inviteAt < 2000, '人机应在短时间内自动接受再战邀请');
    const rematchPrep = await c1.waitFor('question:prepare', (p) => p.index === 0, 30000);
    assert.equal(typeof rematchPrep.attempt, 'number', '人机再战应重新准备第一题');
    assert.equal(c1.hasEvent('postgame:closed'), false, '再战开始后不应再收到人机离开');
    c1.close();

    console.log('[test] 对手中途离开，留场者直接判胜');
    const cA = await new Client(wsUrl, `${pass1}; ${cookie1}`).open();
    const cB = await new Client(wsUrl, `${pass3}; ${cookie3}`).open();
    clients.push(cA, cB);
    await cA.waitFor('presence', (p) => p.online === 2);
    cA.send('queue:join', {});
    await cA.waitFor('queue:waiting');
    cB.send('queue:join', {});
    const [mA, mB] = await Promise.all([
      cA.waitFor('match:found', () => true, 30000),
      cB.waitFor('match:found', () => true, 30000),
    ]);
    assert.equal(mA.opponent.nickname, '离场测试');
    assert.equal(mB.opponent.nickname, '机器人测试');
    const [prepA, prepB] = await Promise.all([
      cA.waitFor('question:prepare', (p) => p.index === 0, 30000),
      cB.waitFor('question:prepare', (p) => p.index === 0, 30000),
    ]);
    assert.match(prepA.audio, /^https:\/\//);
    assert.equal(prepA.audio, prepB.audio);
    cA.send('question:ready', { index: 0, attempt: prepA.attempt });
    cB.send('question:ready', { index: 0, attempt: prepB.attempt });
    await Promise.all([
      cA.waitFor('question:start', (p) => p.index === 0, 15000),
      cB.waitFor('question:start', (p) => p.index === 0, 15000),
    ]);
    cB.close();
    const forfeitEnd = await cA.waitFor('game:end', () => true, 5000);
    assert.equal(forfeitEnd.forfeit, true);
    assert.equal(forfeitEnd.reason, 'forfeit');
    assert.equal(forfeitEnd.winner, 'you');
    assert.equal(forfeitEnd.recorded, true);
    assert.equal(forfeitEnd.summary.length, 0);
    assert.equal(forfeitEnd.postgame, true, '对手中途离场后留场者仍可查看赛后房间');
    assert.equal(forfeitEnd.chatAvailable, false);
    assert.equal(forfeitEnd.rematchAvailable, false);
    cA.send('chat:send', { text: '还在吗' });
    const forfeitChatError = await cA.waitFor('error', (p) => p.code === 'CHAT_UNAVAILABLE');
    assert(forfeitChatError.message.includes('仅可查看聊天记录'));
    cA.send('postgame:leave');
    await cA.waitFor('postgame:left', () => true, 3000);
    assert.equal((await health(base)).stats.rooms, 0, '最后一名真人离开后删除只读赛后房间');
    cA.close();
    await sleep(150);
    const boardAfterForfeit = await (await fetch(`${base}/api/leaderboard`)).json();
    const rowA = boardAfterForfeit.leaderboard.find((row) => row.nickname === '机器人测试');
    const rowB = boardAfterForfeit.leaderboard.find((row) => row.nickname === '离场测试');
    assert.ok(rowA && rowB);
    assert.equal(rowA.gamesPlayed, 4, '包含首局、再战一局、重赛开局后离场及最终人机离场判胜');
    assert.equal(rowB.gamesPlayed, 1);
    assert.equal(rowB.wins, 0);
    assert.equal(rowA.wins, (end.winner === 'you' ? 1 : 0) + (end2.winner === 'you' ? 1 : 0) + 1);
    assert.equal(boardAfterForfeit.leaderboard.length, 2);
    assert.equal((await health(base)).stats.online, 0);
    console.log('[test] 在线人数、取消匹配、人机兜底、即时计分、追答与离场判负全部通过 ✅');
  } finally {
    for (const client of clients) client.close();
    if (started) gameServer.shutdown();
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
