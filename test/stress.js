'use strict';

/**
 * 压力测试脚本（Node 22+）。
 *
 * 测试内容：
 *  1. 单 IP 的 WebSocket 连接上限（当前实现为 30）。
 *  2. 多源 IP 下的空闲 WebSocket 连接容量（阶梯压测）。
 *  3. 多源 IP 下的双人匹配并发（压缩答题/揭晓时间以加速压测）。
 *
 * 为了不污染正式数据，脚本会启动独立的 server.js 子进程，使用临时 SQLite 数据库。
 * 压测使用 DEV_SKIP_CAPTCHA=true 跳过 Altcha 求解；人机校验本身由 test/integration.js 覆盖。
 *
 * 用法：
 *   node test/stress.js
 *   STRESS_MAX_PAIRS=100 STRESS_CONN_TARGETS=100,300,600,1000 node test/stress.js
 */

const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const WebSocket = require('ws');

const ROOT = path.resolve(__dirname, '..');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function envInt(name, fallback) {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

const MAX_PAIRS = envInt('STRESS_MAX_PAIRS', 100);
const MATCH_WAVES = String(process.env.STRESS_MATCH_WAVES || '10,25,50,100')
  .split(',')
  .map((x) => Math.floor(Number(x)))
  .filter((x) => Number.isFinite(x) && x > 0 && x <= MAX_PAIRS);
const CONN_TARGETS = String(process.env.STRESS_CONN_TARGETS || '100,300,600,1000')
  .split(',')
  .map((x) => Math.floor(Number(x)))
  .filter((x) => Number.isFinite(x) && x > 0);
const CONN_PER_IP = 25;
const MATCH_PER_IP = 25;
const TRUST_PROXY = /^(1|true|yes|on)$/i.test(process.env.STRESS_TRUST_PROXY || '');
// 模拟可信反向代理写入的 X-Forwarded-For；使用基准测试网段，避免与真实客户端冲突。
const FORWARDED_IP_BASE = process.env.STRESS_FORWARDED_IP_BASE || '198.18.0.0';
const SKIP_CAPTCHA = process.env.STRESS_SKIP_CAPTCHA !== 'false';
const ANSWER_MS = envInt('STRESS_ANSWER_MS', 250);
const REVEAL_MS = envInt('STRESS_REVEAL_MS', 20);
const PREPARE_TIMEOUT_MS = envInt('STRESS_PREPARE_TIMEOUT_MS', 5000);
const MATCH_TIMEOUT_MS = envInt('STRESS_MATCH_TIMEOUT_MS', 240000);
const CONN_BASE_URL = (process.env.STRESS_CONN_BASE_URL || '').replace(/\/+$/, '');
const MATCH_BASE_URL = (process.env.STRESS_MATCH_BASE_URL || '').replace(/\/+$/, '');

function parseCookie(res) {
  const setCookie = res.headers.get('set-cookie') || '';
  const first = setCookie.split(';')[0];
  if (!first || !first.includes('=')) throw new Error('响应没有 Set-Cookie');
  return first;
}

async function waitHealth(base, predicate = () => true, timeoutMs = 120000) {
  const deadline = Date.now() + timeoutMs;
  let last = null;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${base}/api/health`);
      if (res.ok) {
        const body = await res.json();
        last = body;
        if (predicate(body)) return body;
      }
    } catch (error) {
      last = { error: error.message };
    }
    await sleep(500);
  }
  throw new Error(`等待服务就绪超时：${JSON.stringify(last)}`);
}

async function startServer(extraEnv = {}, { readyPacks = 0 } = {}) {
  const dbPath = path.join(ROOT, '.tmp', `stress-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}.sqlite`);
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const childEnv = {
    ...process.env,
    PORT: '0',
    HOST: '127.0.0.1',
    DB_PATH: dbPath,
    REGION_OVERRIDE: '浙江',
    DEV_SKIP_CAPTCHA: SKIP_CAPTCHA ? 'true' : 'false',
    TRUST_PROXY: TRUST_PROXY ? 'true' : 'false',
    // 压测默认关闭额外的音频 CDN 探测，保持与历史压测口径一致；
    // 需要验证探测链路时用 AUDIO_PROBE_ENABLED=true npm run stress。
    AUDIO_PROBE_ENABLED: process.env.AUDIO_PROBE_ENABLED || 'false',
    ...extraEnv,
  };
  const child = spawn(process.execPath, [path.join(ROOT, 'server.js')], {
    cwd: ROOT,
    env: childEnv,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let stdout = '';
  let stderr = '';
  const base = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`服务启动超时\n${stderr}`)), 30000);
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
      const match = stdout.match(/UDG 音乐比赛已启动：http:\/\/127\.0\.0\.1:(\d+)/);
      if (match) {
        clearTimeout(timer);
        resolve(`http://127.0.0.1:${match[1]}`);
      }
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
    });
    child.once('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`服务提前退出 code=${code}\n${stderr}`));
    });
  });
  try {
    await waitHealth(base, (body) => {
      if (!body.ok) return false;
      if (readyPacks > 0) return Number(body.stats?.packs?.ready) >= readyPacks;
      return true;
    }, 180000);
  } catch (error) {
    child.kill();
    throw error;
  }
  return {
    base,
    child,
    dbPath,
    getLogs: () => ({ stdout, stderr }),
    async stop() {
      try {
        child.kill();
      } catch {
        // ignore
      }
      await new Promise((resolve) => {
        if (child.exitCode !== null) return resolve();
        const timer = setTimeout(resolve, 3000);
        child.once('exit', () => {
          clearTimeout(timer);
          resolve();
        });
      });
      for (const suffix of ['', '-wal', '-shm']) {
        try {
          fs.rmSync(dbPath + suffix, { force: true });
        } catch {
          // ignore
        }
      }
    },
  };
}

async function getPassCookie(base) {
  let res;
  if (SKIP_CAPTCHA) {
    res = await fetch(`${base}/api/verify`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    });
  } else {
    const altchaV1 = require('altcha-lib/v1');
    const challenge = await (await fetch(`${base}/api/altcha/challenge`)).json();
    const { promise } = altchaV1.solveChallenge(
      challenge.challenge,
      challenge.salt,
      challenge.algorithm,
      challenge.maxnumber
    );
    const solution = await promise;
    const payload = Buffer.from(JSON.stringify({ ...challenge, number: solution.number })).toString('base64');
    res = await fetch(`${base}/api/verify`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ payload }),
    });
  }
  if (!res.ok) throw new Error(`人机校验/通行证获取失败：HTTP ${res.status}`);
  return parseCookie(res);
}

async function enterAccount(base, passCookie, payload) {
  const res = await fetch(`${base}/api/enter`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: passCookie },
    body: JSON.stringify(payload),
  });
  let body = null;
  try {
    body = await res.json();
  } catch {
    // ignore
  }
  if (!res.ok) throw new Error(`进入失败 HTTP ${res.status}：${JSON.stringify(body)}`);
  return { userCookie: parseCookie(res), user: body?.user };
}

async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await fn(items[index], index);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => worker()));
  return results;
}

async function createAccounts(base, passCookie, count, prefix) {
  const items = Array.from({ length: count }, (_, i) => i);
  return mapLimit(items, 8, async (i) => {
    const nickname = `${prefix}${i}`.slice(0, 12);
    const result = await enterAccount(base, passCookie, {
      nickname,
      password: 'pass1234',
      age: 20,
      gender: i % 2 === 0 ? '男' : '女',
    });
    return result.userCookie;
  });
}

class StressClient {
  constructor(base, cookie, localAddress, forwardedIp) {
    this.events = [];
    this.waiters = [];
    this.onMessage = null;
    this.closed = false;
    this.closeCode = null;
    this.errors = [];
    this.ws = new WebSocket(`${base.replace(/^http/, 'ws')}/ws`, {
      headers: {
        Cookie: cookie,
        ...(forwardedIp ? { 'X-Forwarded-For': forwardedIp } : {}),
      },
      localAddress,
      perMessageDeflate: false,
      handshakeTimeout: 15000,
    });
    this.openPromise = new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        try {
          this.ws.terminate();
        } catch {
          // ignore
        }
        reject(new Error('WebSocket 连接超时'));
      }, 15000);
      this.ws.once('open', () => {
        clearTimeout(timer);
        resolve();
      });
      this.ws.once('unexpected-response', (req, res) => {
        clearTimeout(timer);
        res.resume();
        reject(new Error(`WS 被拒绝 HTTP ${res.statusCode}`));
      });
      this.ws.once('error', (error) => {
        clearTimeout(timer);
        reject(error);
      });
    });
    this.ws.on('error', () => {
      // 连接建立后的错误由 close 事件统一处理
    });
    this.ws.on('message', (data) => {
      let message;
      try {
        message = JSON.parse(data.toString());
      } catch {
        return;
      }
      if (typeof this.onMessage === 'function') {
        try {
          this.onMessage(message);
        } catch (error) {
          this.errors.push(`onMessage: ${error.message}`);
        }
        return;
      }
      const index = this.waiters.findIndex(
        (waiter) => waiter.type === message.type && waiter.predicate(message.payload)
      );
      if (index >= 0) {
        const [waiter] = this.waiters.splice(index, 1);
        clearTimeout(waiter.timer);
        waiter.resolve(message.payload);
      } else {
        this.events.push(message);
      }
    });
    this.ws.on('close', (code) => {
      this.closed = true;
      this.closeCode = code;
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
    if (this.ws.readyState !== WebSocket.OPEN) throw new Error(`发送 ${type} 时 WS 未打开`);
    this.ws.send(JSON.stringify({ type, payload }));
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

function ipFor(index, perIp) {
  return `127.0.0.${Math.floor(index / perIp) + 1}`;
}

function forwardedIpFor(index, perIp) {
  const bucket = Math.floor(index / perIp);
  const octets = FORWARDED_IP_BASE.split('.').map((part) => Number(part));
  if (octets.length !== 4 || octets.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
    throw new Error(`STRESS_FORWARDED_IP_BASE 不合法：${FORWARDED_IP_BASE}`);
  }
  let carry = octets[3] + bucket + 1;
  octets[3] = carry % 256;
  carry = Math.floor(carry / 256);
  for (let i = 2; i >= 1; i -= 1) {
    octets[i] += carry;
    carry = Math.floor(octets[i] / 256);
    octets[i] %= 256;
  }
  if (carry > 0) throw new Error(`STRESS_FORWARDED_IP_BASE 地址空间不足：${FORWARDED_IP_BASE}`);
  return octets.join('.');
}

async function openBatch(base, passCookie, accounts, count, perIp, startIndex = 0) {
  const clients = [];
  const failures = [];
  const batchSize = 50;
  for (let offset = 0; offset < count; offset += batchSize) {
    const size = Math.min(batchSize, count - offset);
    const tasks = Array.from({ length: size }, (_, j) => {
      const index = startIndex + offset + j;
      const localAddress = TRUST_PROXY ? '127.0.0.1' : ipFor(index, perIp);
      const forwardedIp = TRUST_PROXY ? forwardedIpFor(index, perIp) : undefined;
      const cookie = `${passCookie}; ${accounts[index % accounts.length]}`;
      const startedAt = Date.now();
      return new StressClient(base, cookie, localAddress, forwardedIp)
        .open()
        .then((client) => {
          clients.push(client);
          return { ok: true, ms: Date.now() - startedAt };
        })
        .catch((error) => {
          failures.push(error.message);
          return { ok: false, error: error.message };
        });
    });
    await Promise.all(tasks);
  }
  return { clients, failures };
}

async function testSingleIpCap(base, passCookie, accountCookie) {
  const cookie = `${passCookie}; ${accountCookie}`;
  const forwardedIp = TRUST_PROXY ? forwardedIpFor(0, CONN_PER_IP) : undefined;
  const clients = [];
  const failures = [];
  await Promise.all(
    Array.from({ length: 31 }, async () => {
      try {
        const client = await new StressClient(base, cookie, '127.0.0.1', forwardedIp).open();
        clients.push(client);
      } catch (error) {
        failures.push(error.message);
      }
    })
  );
  await sleep(1000);
  const active = clients.filter((client) => client.ws.readyState === WebSocket.OPEN).length;
  const closedCodes = clients
    .filter((client) => client.ws.readyState !== WebSocket.OPEN)
    .map((client) => client.closeCode || 'closed');
  for (const client of clients) client.close();
  await sleep(800);
  return {
    attempted: 31,
    opened: clients.length,
    activeAfter1s: active,
    rejectedDuringUpgrade: failures.length,
    closedAfterOpen: closedCodes.length,
    closeCodes: [...new Set(closedCodes)],
    rejectionSamples: [...new Set(failures)].slice(0, 3),
  };
}

async function testConnectionRamp(base, passCookie, accounts, targets) {
  const results = [];
  for (const target of targets) {
    const startedAt = Date.now();
    const { clients, failures } = await openBatch(base, passCookie, accounts, target, CONN_PER_IP);
    await sleep(1200);
    const active = clients.filter((client) => client.ws.readyState === WebSocket.OPEN).length;
    results.push({
      target,
      opened: clients.length,
      active,
      failed: failures.length,
      failureSamples: [...new Set(failures)].slice(0, 5),
      durationMs: Date.now() - startedAt,
    });
    for (const client of clients) client.close();
    await sleep(1000);
  }
  return results;
}

async function runMatchWave(base, passCookie, accounts, pairs) {
  const totalPlayers = pairs * 2;
  const startedAt = Date.now();
  const { clients, failures } = await openBatch(base, passCookie, accounts, totalPlayers, MATCH_PER_IP);
  const states = clients.map((client, index) => {
    const state = {
      index,
      client,
      done: false,
      endPayload: null,
      errors: [],
      matched: false,
      reveals: 0,
      resolve: null,
    };
    state.promise = new Promise((resolve) => {
      state.resolve = resolve;
    });
    client.onMessage = (message) => {
      const { type, payload } = message;
      if (type === 'match:found') {
        state.matched = true;
      } else if (type === 'question:prepare') {
        try {
          client.send('question:ready', { index: payload.index, attempt: payload.attempt });
        } catch (error) {
          state.errors.push(`ready: ${error.message}`);
        }
      } else if (type === 'question:start') {
        const { index, options, startAt } = payload;
        const delay = Math.max(0, startAt + 15 - Date.now());
        setTimeout(() => {
          if (client.closed) return;
          try {
            client.send('answer', { index, optionId: options[0].id });
          } catch (error) {
            state.errors.push(`answer: ${error.message}`);
          }
        }, delay);
      } else if (type === 'question:complete') {
        state.reveals += 1;
      } else if (type === 'game:end') {
        state.endPayload = payload;
        state.done = true;
        state.resolve();
      } else if (type === 'error') {
        state.errors.push(`${payload.code}: ${payload.message}`);
        if (payload.code === 'MATCH_FAILED' || payload.code === 'AUDIO_FAILED') {
          state.done = true;
          state.resolve();
        }
      } else if (type === 'opponent:left') {
        state.errors.push('OPPONENT_LEFT');
        state.done = true;
        state.resolve();
      }
    };
    return state;
  });

  for (const client of clients) {
    try {
      client.send('queue:join', {});
    } catch (error) {
      // 连接可能已在排队前断开
    }
  }

  let timedOut = false;
  await Promise.race([
    Promise.all(states.map((state) => state.promise)),
    new Promise((resolve) => {
      setTimeout(() => {
        timedOut = true;
        resolve();
      }, MATCH_TIMEOUT_MS);
    }),
  ]);
  await sleep(500);

  const completedPlayers = states.filter((state) => state.endPayload).length;
  const completedMatches = Math.floor(completedPlayers / 2);
  const errors = [];
  for (const state of states) {
    for (const error of state.errors) errors.push(error);
    for (const error of state.client.errors) errors.push(error);
  }
  const errorCounts = {};
  for (const error of errors) errorCounts[error] = (errorCounts[error] || 0) + 1;

  const result = {
    pairs,
    players: totalPlayers,
    opened: clients.length,
    openFailures: failures.length,
    openFailureSamples: [...new Set(failures)].slice(0, 5),
    completedMatches,
    completedPlayers,
    timedOut,
    durationMs: Date.now() - startedAt,
    matchedPlayers: states.filter((state) => state.matched).length,
    revealEvents: states.reduce((sum, state) => sum + state.reveals, 0),
    errorCount: errors.length,
    errorSamples: Object.entries(errorCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8),
  };

  for (const client of clients) client.close();
  await sleep(1200);
  return result;
}

async function main() {
  const report = {
    startedAt: new Date().toISOString(),
    config: {
      maxPairs: MAX_PAIRS,
      matchWaves: MATCH_WAVES,
      connTargets: CONN_TARGETS,
      connPerIp: CONN_PER_IP,
      matchPerIp: MATCH_PER_IP,
      skipCaptcha: SKIP_CAPTCHA,
      answerMs: ANSWER_MS,
      revealMs: REVEAL_MS,
      prepareTimeoutMs: PREPARE_TIMEOUT_MS,
      matchTimeoutMs: MATCH_TIMEOUT_MS,
      trustProxy: TRUST_PROXY,
      forwardedIpBase: TRUST_PROXY ? FORWARDED_IP_BASE : null,
    },
    singleIp: null,
    connections: [],
    matches: [],
  };

  let connServer = null;
  let matchServer = null;
  try {
    let connBase = CONN_BASE_URL;
    if (connBase) {
      console.log(`[stress] 使用外部连接容量测试服务：${connBase}`);
      await waitHealth(connBase, (body) => Boolean(body.ok), 120000);
    } else {
      console.log('[stress] 启动连接容量测试服务（默认 10s 答题配置）...');
      connServer = await startServer({ PACK_TARGET: '3' }, { readyPacks: 0 });
      connBase = connServer.base;
    }
    const connPass = await getPassCookie(connBase);
    const connAccounts = await createAccounts(connBase, connPass, 40, 'sc');
    console.log(`[stress] 已创建 ${connAccounts.length} 个测试账号，开始单 IP 上限测试...`);
    report.singleIp = await testSingleIpCap(connBase, connPass, connAccounts[0]);
    console.log('[stress] 单 IP 上限:', JSON.stringify(report.singleIp));

    for (const target of CONN_TARGETS) {
      console.log(`[stress] 连接阶梯：${target} 个 WS ...`);
      const result = await testConnectionRamp(connBase, connPass, connAccounts, [target]);
      report.connections.push(result[0]);
      console.log('[stress] 连接结果:', JSON.stringify(result[0]));
    }
    if (connServer) {
      await connServer.stop();
      connServer = null;
    }

    let matchBase = MATCH_BASE_URL;
    if (matchBase) {
      console.log(`[stress] 使用外部并发匹配测试服务：${matchBase}`);
      await waitHealth(
        matchBase,
        (body) => Number(body.stats?.packs?.ready) >= MAX_PAIRS + 5,
        180000
      );
    } else {
      console.log('[stress] 启动并发匹配测试服务（压缩答题/揭晓时长）...');
      matchServer = await startServer(
        {
          ANSWER_MS: String(ANSWER_MS),
          REVEAL_MS: String(REVEAL_MS),
          PREPARE_TIMEOUT_MS: String(PREPARE_TIMEOUT_MS),
          PACK_TARGET: String(MAX_PAIRS + 5),
        },
        { readyPacks: MAX_PAIRS + 5 }
      );
      matchBase = matchServer.base;
    }
    const matchPass = await getPassCookie(matchBase);
    const matchAccounts = await createAccounts(matchBase, matchPass, MAX_PAIRS * 2, 'sm');
    console.log(`[stress] 已创建 ${matchAccounts.length} 个测试账号，开始匹配并发阶梯...`);
    for (const pairs of MATCH_WAVES) {
      console.log(`[stress] 匹配阶梯：${pairs} 对 / ${pairs * 2} 人 ...`);
      const result = await runMatchWave(matchBase, matchPass, matchAccounts.slice(0, pairs * 2), pairs);
      report.matches.push(result);
      console.log('[stress] 匹配结果:', JSON.stringify(result));
    }
  } catch (error) {
    console.error('[stress] 压测失败：', error);
    report.error = error.message;
    process.exitCode = 1;
  } finally {
    if (connServer) await connServer.stop();
    if (matchServer) await matchServer.stop();
    report.finishedAt = new Date().toISOString();
    const reportPath = path.join(ROOT, '.tmp', 'stress-report.json');
    fs.mkdirSync(path.dirname(reportPath), { recursive: true });
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
    console.log(`[stress] 报告已写入 ${reportPath}`);
    console.log('[stress] 汇总:', JSON.stringify({
      singleIp: report.singleIp,
      connections: report.connections,
      matches: report.matches,
      error: report.error,
    }, null, 2));
  }
}

main().catch((error) => {
  console.error('[stress] 未捕获错误：', error);
  process.exitCode = 1;
});
