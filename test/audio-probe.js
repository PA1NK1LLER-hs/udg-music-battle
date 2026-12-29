'use strict';

const assert = require('node:assert/strict');
const http = require('node:http');
const { EventEmitter } = require('node:events');
const defaultConfig = require('../config');
const { createAudioProbe } = require('../audio-probe');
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
    for (let index = 0; index < ws.waiters.length; index += 1) {
      const waiter = ws.waiters[index];
      if (waiter.match(message)) {
        ws.waiters.splice(index, 1);
        waiter.resolve(message);
        return;
      }
    }
    ws.inbox.push(message);
  };
  ws.waitFor = (type, index) =>
    new Promise((resolve, reject) => {
      const match = (message) =>
        message.type === type && (index === undefined || Number(message.payload?.index) === index);
      const found = ws.inbox.findIndex(match);
      if (found >= 0) {
        resolve(ws.inbox.splice(found, 1)[0]);
        return;
      }
      const waiter = { match, resolve };
      ws.waiters.push(waiter);
      setTimeout(() => {
        const at = ws.waiters.indexOf(waiter);
        if (at >= 0) ws.waiters.splice(at, 1);
        reject(new Error(`等待 ${type} ${index ?? ''} 超时`));
      }, 3000).unref();
    });
  ws.receive = (message) => {
    ws.emit('message', Buffer.from(JSON.stringify(message)));
  };
  return ws;
}

async function testProbe() {
  const audioBytes = Buffer.alloc(4096, 0x55);
  const server = http.createServer((req, res) => {
    const pathname = new URL(req.url, 'http://127.0.0.1').pathname;
    const sendAudio = (status = 200, extraHeaders = {}) => {
      res.writeHead(status, {
        'content-type': 'audio/mpeg',
        'content-length': String(audioBytes.length),
        ...extraHeaders,
      });
      res.end(audioBytes);
    };
    switch (pathname) {
      case '/ok206':
        sendAudio(206, { 'content-range': `bytes 0-${audioBytes.length - 1}/100000` });
        break;
      case '/ok200':
        sendAudio();
        break;
      case '/octet':
        res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': String(audioBytes.length) });
        res.end(audioBytes);
        break;
      case '/no-length':
        res.writeHead(200, { 'content-type': 'audio/mpeg' });
        res.end(audioBytes);
        break;
      case '/redirect':
        res.writeHead(302, { location: '/ok206' });
        res.end();
        break;
      case '/html':
        res.writeHead(200, { 'content-type': 'text/html' });
        res.end('<!doctype html><html>expired</html>');
        break;
      case '/json':
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end('{"error":"expired"}');
        break;
      case '/wrong-magic':
        res.writeHead(200, { 'content-type': 'audio/mpeg', 'content-length': String(audioBytes.length) });
        res.end(Buffer.from('<!doctype html><html>expired</html>'.padEnd(audioBytes.length, ' ')));
        break;
      case '/short':
        res.writeHead(206, {
          'content-type': 'audio/mpeg',
          'content-range': 'bytes 0-511/512',
          'content-length': '512',
        });
        res.end(Buffer.alloc(512, 0x55));
        break;
      case '/notfound':
        res.writeHead(404, { 'content-type': 'text/plain' });
        res.end('not found');
        break;
      case '/slow':
        setTimeout(() => sendAudio(), 100);
        break;
      case '/timeout':
        // 故意不响应，等待客户端超时
        break;
      default:
        res.writeHead(500, { 'content-type': 'text/plain' });
        res.end('unknown');
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const probe = createAudioProbe({
    config: {
      ...defaultConfig,
      AUDIO_PROBE_TIMEOUT_MS: 300,
      AUDIO_PROBE_BYTES: 4096,
      AUDIO_PROBE_MIN_BYTES: 1024,
      AUDIO_PROBE_CACHE_TTL_MS: 1000,
      AUDIO_PROBE_NEGATIVE_TTL_MS: 1000,
      AUDIO_PROBE_CONCURRENCY: 2,
      AUDIO_PROBE_CACHE_MAX: 100,
    },
  });
  try {
    const ok206 = await probe.checkUrl(`${base}/ok206`);
    assert.equal(ok206.ok, true);
    assert.equal(ok206.status, 206);
    assert.equal(ok206.bytes, 4096);
    assert.match(ok206.contentType, /audio\/mpeg/);

    assert.equal((await probe.checkUrl(`${base}/ok200`)).ok, true, '200 全量响应应可用');
    assert.equal((await probe.checkUrl(`${base}/octet`)).ok, true, 'octet-stream 应可用');
    assert.equal((await probe.checkUrl(`${base}/no-length`)).ok, true, '无 Content-Length 的流应可用');
    assert.equal((await probe.checkUrl(`${base}/redirect`)).ok, true, '重定向应跟随');

    assert.equal((await probe.checkUrl(`${base}/notfound`)).reason, 'http_404');
    assert.equal((await probe.checkUrl(`${base}/html`)).reason, 'not_audio');
    assert.equal((await probe.checkUrl(`${base}/json`)).reason, 'not_audio');
    assert.equal((await probe.checkUrl(`${base}/wrong-magic`)).reason, 'not_audio');
    assert.equal((await probe.checkUrl(`${base}/short`)).reason, 'too_short');
    assert.equal((await probe.checkUrl(`${base}/timeout`)).reason, 'timeout');

    const cached = await probe.checkUrl(`${base}/ok206`);
    assert.equal(cached.cached, true, '相同 URL 应命中缓存');
    const forced = await probe.checkUrl(`${base}/ok206`, { force: true });
    assert.equal(forced.cached, false, 'force 应绕过缓存');
    assert.ok(probe.getStats().cacheHits >= 1);

    probe.reset();
    const [a, b] = await Promise.all([probe.checkUrl(`${base}/slow`), probe.checkUrl(`${base}/slow`)]);
    assert.equal(a.ok && b.ok, true);
    assert.equal(probe.getStats().probes, 1, '同一 URL 并发探测应合并');

    const shortProbe = createAudioProbe({
      config: {
        ...defaultConfig,
        AUDIO_PROBE_TIMEOUT_MS: 300,
        AUDIO_PROBE_BYTES: 4096,
        AUDIO_PROBE_MIN_BYTES: 1024,
        AUDIO_PROBE_MIN_DURATION_SECONDS: 18,
      },
      parseDurationImpl: async () => 12,
    });
    const tooShortDuration = await shortProbe.checkUrl(`${base}/ok206`);
    assert.equal(tooShortDuration.ok, false, '解析出的时长不足 18 秒应判定不可用');
    assert.equal(tooShortDuration.reason, 'duration_too_short');
    assert.equal(tooShortDuration.durationSeconds, 12);

    const longProbe = createAudioProbe({
      config: {
        ...defaultConfig,
        AUDIO_PROBE_TIMEOUT_MS: 300,
        AUDIO_PROBE_BYTES: 4096,
        AUDIO_PROBE_MIN_BYTES: 1024,
        AUDIO_PROBE_MIN_DURATION_SECONDS: 18,
      },
      parseDurationImpl: async () => 25,
    });
    const longDuration = await longProbe.checkUrl(`${base}/ok206`);
    assert.equal(longDuration.ok, true, '解析出的时长达标应放行');
    assert.equal(longDuration.durationSeconds, 25);

    const unknownDurationProbe = createAudioProbe({
      config: {
        ...defaultConfig,
        AUDIO_PROBE_TIMEOUT_MS: 300,
        AUDIO_PROBE_BYTES: 4096,
        AUDIO_PROBE_MIN_BYTES: 1024,
        AUDIO_PROBE_MIN_DURATION_SECONDS: 18,
      },
      parseDurationImpl: async () => null,
    });
    const unknownDuration = await unknownDurationProbe.checkUrl(`${base}/ok206`);
    assert.equal(unknownDuration.ok, true, '解析不出时长时应放行交给浏览器兜底');
    assert.equal(unknownDuration.durationSeconds, null);

    probe.reset();
    const results = await Promise.all(
      Array.from({ length: 4 }, () => probe.checkUrl(`${base}/slow?parallel`))
    );
    assert.equal(results.every((result) => result.ok), true);
    assert.ok(probe.getStats().maxActive <= 2, '探测并发不应超过配置上限');
    console.log('音频探测单元测试通过 ✅');
  } finally {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
  }
}

async function testReplacement() {
  const pool = Array.from({ length: 8 }, (_, index) => ({
    id: String(index + 1),
    name: `测试歌曲${index + 1}`,
    artistName: `歌手${index % 3}`,
    duration: 200000,
  }));
  // 原题歌曲 1 故意不可播放；候补歌曲 4 与它同歌手，优先替换。
  const bad = new Set(['1']);
  const music = {
    async getSongPool() {
      return pool;
    },
    async getSongUrl(songId) {
      return `https://example.test/audio/${songId}.mp3`;
    },
    async getPlayableSongUrl(songId) {
      if (bad.has(String(songId))) {
        const error = new Error(`歌曲 ${songId} 音频不可用（mock）`);
        error.code = 'AUDIO_PROBE_FAILED';
        throw error;
      }
      return `https://example.test/audio/${songId}.mp3`;
    },
    isSongBad(songId) {
      return bad.has(String(songId));
    },
    markSongBad(songId) {
      bad.add(String(songId));
    },
    clearSongBad(songId) {
      bad.delete(String(songId));
    },
  };
  const questions = [
    buildQuestionForSong(pool[0], pool, 2),
    buildQuestionForSong(pool[1], pool, 2),
  ];
  const pack = { questions, pool, backup: [pool[2], pool[3], pool[4]] };
  const packs = { takePack: async () => pack };
  const config = {
    ...defaultConfig,
    QUESTION_COUNT: 2,
    OPTION_COUNT: 2,
    ANSWER_MS: 100,
    REVEAL_MS: 10,
    PREPARE_TIMEOUT_MS: 1000,
    AUDIO_PREPARE_MAX_CANDIDATES: 3,
    AUDIO_PREPARE_BUDGET_MS: 1000,
  };
  const game = createGame({ music, config, packs });
  const p1 = createFakeSocket();
  const p2 = createFakeSocket();
  game.attach(p1, { user: { id: 1, nickname: '甲', age: 20, gender: '男', region: '浙江' } });
  game.attach(p2, { user: { id: 2, nickname: '乙', age: 21, gender: '女', region: '广东' } });
  try {
    p1.receive({ type: 'queue:join', payload: {} });
    p2.receive({ type: 'queue:join', payload: {} });
    await Promise.all([p1.waitFor('match:found'), p2.waitFor('match:found')]);

    const [prep1, prep2] = await Promise.all([
      p1.waitFor('question:prepare', 0),
      p2.waitFor('question:prepare', 0),
    ]);
    assert.match(prep1.payload.audio, /\/4\.mp3$/, '坏歌 1 应替换为同歌手的候补 4');
    assert.equal(prep1.payload.audio, prep2.payload.audio);
    assert.equal(prep1.payload.attempt, 1);
    assert.equal(bad.has('1'), true, '失败歌曲应进入负缓存');
    const room = [...game._state.rooms.values()][0];
    assert.equal(room.questions[0].song.id, '4');

    // 模拟浏览器端解码/播放失败：强制刷新当前歌曲仍失败时换下一首候补。
    bad.add('4');
    p1.receive({ type: 'question:audio_error', payload: { index: 0, attempt: prep1.payload.attempt } });
    const [retry1, retry2] = await Promise.all([
      p1.waitFor('question:prepare', 0),
      p2.waitFor('question:prepare', 0),
    ]);
    assert.doesNotMatch(retry1.payload.audio, /\/4\.mp3$/, '浏览器报错后应换掉坏歌');
    assert.equal(retry1.payload.audio, retry2.payload.audio);
    assert.equal(retry1.payload.attempt, 2, '重试后应递增 attempt');
    assert.equal(bad.has('4'), true);
    console.log('音频失败替换/浏览器报错重试测试通过 ✅');
  } finally {
    game.shutdown();
  }
}

async function main() {
  await testProbe();
  await testReplacement();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
