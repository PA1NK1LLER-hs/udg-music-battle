'use strict';

/**
 * 音频准备协议单元测试（不依赖真实音频/MFC）：
 * 1. 必须所有真人 ready 才开题；
 * 2. 等不到 ready 时看门狗自动重试，旧 ready 不生效；
 * 3. 客户端 audio_error 触发强制刷新，旧 attempt 的消息被忽略；
 * 4. 达到 PREPARE_MAX_ROUNDS 后失败并通知双方。
 */

const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const defaultConfig = require('../config');
const { createGame } = require('../game');
const { buildQuestionForSong } = require('../questions');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function createFakeSocket() {
  const ws = new EventEmitter();
  ws.readyState = 1;
  ws.inbox = [];
  ws.waiters = [];
  ws.send = (raw) => {
    const message = JSON.parse(raw);
    const waiterIndex = ws.waiters.findIndex((waiter) => waiter.match(message));
    if (waiterIndex >= 0) {
      const [waiter] = ws.waiters.splice(waiterIndex, 1);
      clearTimeout(waiter.timer);
      waiter.resolve(message);
      return;
    }
    ws.inbox.push(message);
  };
  ws.waitFor = (type, predicate = () => true, timeoutMs = 2000) => {
    const match = (message) => message.type === type && predicate(message.payload);
    const found = ws.inbox.findIndex(match);
    if (found >= 0) return Promise.resolve(ws.inbox.splice(found, 1)[0]);
    return new Promise((resolve, reject) => {
      const waiter = { match, resolve, timer: null };
      waiter.timer = setTimeout(() => {
        const index = ws.waiters.indexOf(waiter);
        if (index >= 0) ws.waiters.splice(index, 1);
        reject(new Error(`等待 ${type} 超时（已有：${ws.inbox.map((event) => event.type).join(',') || '无'}）`));
      }, timeoutMs);
      ws.waiters.push(waiter);
    });
  };
  ws.hasEvent = (type, predicate = () => true) =>
    ws.inbox.some((message) => message.type === type && predicate(message.payload));
  ws.receive = (message) => {
    ws.emit('message', Buffer.from(JSON.stringify(message)));
  };
  return ws;
}

function createPool() {
  return Array.from({ length: 8 }, (_, index) => ({
    id: String(index + 1),
    name: `测试歌曲${index + 1}`,
    artistName: `歌手${index % 3}`,
    duration: 200000,
  }));
}

function setup(overrides = {}) {
  const pool = createPool();
  const calls = { playable: [], checks: [] };
  const music = {
    async getSongPool() {
      return pool;
    },
    async getSongUrl(songId) {
      return `https://example.test/audio/${songId}.mp3`;
    },
    async getPlayableSongUrl(songId, options = {}) {
      calls.playable.push({ songId: String(songId), force: Boolean(options.force) });
      return `https://example.test/audio/${songId}.mp3`;
    },
    isSongBad() {
      return false;
    },
    markSongBad() {},
    clearSongBad() {},
    audioProbe: {
      async checkUrl(url, options = {}) {
        calls.checks.push({ url, force: Boolean(options.force) });
        return { ok: true, status: 206, bytes: 1024, contentType: 'audio/mpeg', durationSeconds: 25, cached: false };
      },
    },
  };
  const packs = {
    async takePack() {
      return {
        questions: [buildQuestionForSong(pool[0], pool, 2)],
        pool,
        backup: pool.slice(1),
      };
    },
  };
  const config = {
    ...defaultConfig,
    QUESTION_COUNT: 1,
    OPTION_COUNT: 2,
    ANSWER_MS: 120,
    REVEAL_MS: 10,
    PREPARE_WAIT_MS: 2000,
    PREPARE_MAX_ROUNDS: 3,
    AUDIO_PROBE_ENABLED: true,
    AUDIO_PREPARE_MAX_CANDIDATES: 2,
    AUDIO_PREPARE_BUDGET_MS: 1000,
    BOT_AFTER_MS: 60000,
    ...overrides,
  };
  const game = createGame({ music, config, packs });
  const p1 = createFakeSocket();
  const p2 = createFakeSocket();
  game.attach(p1, { user: { id: 1, nickname: '甲', age: 20, gender: '男', region: '浙江' } });
  game.attach(p2, { user: { id: 2, nickname: '乙', age: 21, gender: '女', region: '广东' } });
  return { game, p1, p2, calls, cleanup: () => game.shutdown() };
}

async function matchTwo(p1, p2) {
  p1.receive({ type: 'queue:join', payload: {} });
  p2.receive({ type: 'queue:join', payload: {} });
  await Promise.all([p1.waitFor('match:found'), p2.waitFor('match:found')]);
}

async function testWaitForBothReady() {
  const { p1, p2, cleanup } = setup();
  try {
    await matchTwo(p1, p2);
    const [prep1, prep2] = await Promise.all([
      p1.waitFor('question:prepare', (payload) => payload.index === 0),
      p2.waitFor('question:prepare', (payload) => payload.index === 0),
    ]);
    assert.equal(prep1.payload.attempt, 1);
    assert.equal(prep2.payload.attempt, 1);
    p1.receive({ type: 'question:ready', payload: { index: 0, attempt: prep1.payload.attempt } });
    await sleep(80);
    assert.equal(p1.hasEvent('question:start'), false, '只有一方 ready 时不能开题');
    assert.equal(p2.hasEvent('question:start'), false, '只有一方 ready 时不能开题');
    p2.receive({ type: 'question:ready', payload: { index: 0, attempt: prep2.payload.attempt } });
    const [start1, start2] = await Promise.all([
      p1.waitFor('question:start'),
      p2.waitFor('question:start'),
    ]);
    assert.equal(start1.payload.attempt, 1);
    assert.equal(start2.payload.attempt, 1);
    assert.equal(start1.payload.startAt, start2.payload.startAt);
    console.log('等待双方 ready 测试通过 ✅');
  } finally {
    cleanup();
  }
}

async function testBotDoesNotBlockReady() {
  const { p1, cleanup } = setup({ BOT_AFTER_MS: 30 });
  try {
    p1.receive({ type: 'queue:join', payload: {} });
    await p1.waitFor('match:found');
    const prep = await p1.waitFor('question:prepare', (payload) => payload.attempt === 1);
    // 人机没有 ws、不会发送 question:ready；只让真人 ready，必须能开题。
    p1.receive({ type: 'question:ready', payload: { index: 0, attempt: prep.payload.attempt } });
    const start = await p1.waitFor('question:start');
    assert.equal(start.payload.attempt, 1);
    console.log('人机不参与 ready 等待测试通过 ✅');
  } finally {
    cleanup();
  }
}

async function testWatchdogRetry() {
  const { p1, p2, cleanup } = setup({ PREPARE_WAIT_MS: 150, PREPARE_MAX_ROUNDS: 3 });
  try {
    await matchTwo(p1, p2);
    const [prep1, prep2] = await Promise.all([
      p1.waitFor('question:prepare', (payload) => payload.attempt === 1),
      p2.waitFor('question:prepare', (payload) => payload.attempt === 1),
    ]);
    p1.receive({ type: 'question:ready', payload: { index: 0, attempt: prep1.payload.attempt } });
    const [retry1, retry2] = await Promise.all([
      p1.waitFor('question:retry', (payload) => payload.attempt === 1),
      p2.waitFor('question:retry', (payload) => payload.attempt === 1),
    ]);
    assert.equal(retry1.payload.reason, 'ready_timeout');
    assert.equal(retry2.payload.reason, 'ready_timeout');
    const [next1, next2] = await Promise.all([
      p1.waitFor('question:prepare', (payload) => payload.attempt === 2),
      p2.waitFor('question:prepare', (payload) => payload.attempt === 2),
    ]);
    assert.equal(next1.payload.attempt, 2);
    assert.equal(next2.payload.attempt, 2);
    await sleep(60);
    assert.equal(p1.hasEvent('question:start'), false, '旧 attempt 的 ready 不能在重试后开题');
    p1.receive({ type: 'question:ready', payload: { index: 0, attempt: next1.payload.attempt } });
    p2.receive({ type: 'question:ready', payload: { index: 0, attempt: next2.payload.attempt } });
    const [start1, start2] = await Promise.all([
      p1.waitFor('question:start'),
      p2.waitFor('question:start'),
    ]);
    assert.equal(start1.payload.attempt, 2);
    assert.equal(start2.payload.attempt, 2);
    console.log('等待超时自动重试测试通过 ✅');
  } finally {
    cleanup();
  }
}

async function testClientAudioErrorAndStaleAttempts() {
  const { p1, p2, calls, cleanup } = setup();
  try {
    await matchTwo(p1, p2);
    const [prep1] = await Promise.all([
      p1.waitFor('question:prepare', (payload) => payload.attempt === 1),
      p2.waitFor('question:prepare', (payload) => payload.attempt === 1),
    ]);
    assert.equal(calls.playable.some((call) => call.force === true), false);
    p1.receive({
      type: 'question:audio_error',
      payload: { index: 0, attempt: prep1.payload.attempt, reason: 'MediaError' },
    });
    await Promise.all([
      p1.waitFor('question:retry', (payload) => payload.attempt === 1),
      p2.waitFor('question:retry', (payload) => payload.attempt === 1),
    ]);
    const [next1, next2] = await Promise.all([
      p1.waitFor('question:prepare', (payload) => payload.attempt === 2),
      p2.waitFor('question:prepare', (payload) => payload.attempt === 2),
    ]);
    assert.equal(calls.playable.some((call) => call.force === true), true, '客户端报错后应强制刷新当前歌曲');
    // 旧 attempt 的 ready 不应让当前尝试开题。
    p1.receive({ type: 'question:ready', payload: { index: 0, attempt: 1 } });
    p2.receive({ type: 'question:ready', payload: { index: 0, attempt: 1 } });
    // 旧 attempt 的 audio_error 不应触发新一轮重试。
    p1.receive({ type: 'question:audio_error', payload: { index: 0, attempt: 1, reason: 'stale' } });
    await sleep(80);
    assert.equal(p1.hasEvent('question:start'), false);
    assert.equal(p1.hasEvent('question:retry', (payload) => payload.attempt === 2), false);
    p1.receive({ type: 'question:ready', payload: { index: 0, attempt: next1.payload.attempt } });
    p2.receive({ type: 'question:ready', payload: { index: 0, attempt: next2.payload.attempt } });
    const [start1] = await Promise.all([p1.waitFor('question:start')]);
    assert.equal(start1.payload.attempt, 2);
    console.log('客户端 audio_error 与旧 attempt 防护测试通过 ✅');
  } finally {
    cleanup();
  }
}

async function testMaxRounds() {
  const { p1, p2, cleanup } = setup({ PREPARE_WAIT_MS: 80, PREPARE_MAX_ROUNDS: 2 });
  try {
    await matchTwo(p1, p2);
    await Promise.all([
      p1.waitFor('question:prepare', (payload) => payload.attempt === 1),
      p2.waitFor('question:prepare', (payload) => payload.attempt === 1),
    ]);
    await Promise.all([
      p1.waitFor('question:retry', (payload) => payload.attempt === 1),
      p2.waitFor('question:retry', (payload) => payload.attempt === 1),
    ]);
    await Promise.all([
      p1.waitFor('question:prepare', (payload) => payload.attempt === 2),
      p2.waitFor('question:prepare', (payload) => payload.attempt === 2),
    ]);
    const [error1, error2] = await Promise.all([
      p1.waitFor('error', (payload) => payload.code === 'AUDIO_FAILED', 3000),
      p2.waitFor('error', (payload) => payload.code === 'AUDIO_FAILED', 3000),
    ]);
    assert.equal(error1.payload.fatal, true);
    assert.equal(error2.payload.fatal, true);
    assert.equal(p1.hasEvent('question:start'), false);
    console.log('准备重试次数上限失败测试通过 ✅');
  } finally {
    cleanup();
  }
}

async function main() {
  await testWaitForBothReady();
  await testBotDoesNotBlockReady();
  await testWatchdogRetry();
  await testClientAudioErrorAndStaleAttempts();
  await testMaxRounds();
  console.log('音频准备协议测试全部通过 ✅');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
