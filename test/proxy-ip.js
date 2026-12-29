'use strict';

/**
 * 可信反向代理场景测试（Node 22+）。
 *
 * 覆盖：
 *  1. TRUST_PROXY=false 时忽略 X-Forwarded-For。
 *  2. TRUST_PROXY=true 时取 X-Forwarded-For 最右侧（代理写入的）地址，
 *     非法值回退到 TCP 来源地址。
 *  3. 经本地反向代理连接时，WebSocket 单 IP 上限按真实客户端 IP 分别计数，
 *     不同客户端 IP 不会共用代理 IP 的 30 个额度。
 *  4. 代理传递公网客户端 IP 时，/api/me 返回对应省份。
 *
 * 测试代理会覆盖（而不是透传）X-Forwarded-For，模拟生产环境中的可信代理。
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const path = require('node:path');
const WebSocket = require('ws');

const ROOT = path.resolve(__dirname, '..');
const TEST_DB = path.join(ROOT, '.tmp', 'test-proxy-ip.sqlite');
fs.mkdirSync(path.dirname(TEST_DB), { recursive: true });
for (const suffix of ['', '-wal', '-shm']) {
  try {
    fs.rmSync(TEST_DB + suffix, { force: true });
  } catch {
    // ignore
  }
}

process.env.DB_PATH = TEST_DB;
process.env.TRUST_PROXY = 'true';
process.env.DEV_SKIP_CAPTCHA = 'true';
process.env.REGION_OVERRIDE = '';
process.env.PACK_TARGET = '0';
process.env.ANSWER_MS = '2000';
process.env.REVEAL_MS = '100';
process.env.MUSIC_API_BASE = process.env.TEST_MUSIC_BASE || process.env.MUSIC_API_BASE || 'http://127.0.0.1:3456';

const { getClientIp } = require('../auth');
const gameServer = require('../server');

const MAX_PER_IP = 30;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function fakeReq(remoteAddress, forwarded) {
  return {
    socket: { remoteAddress },
    headers: forwarded === undefined ? {} : { 'x-forwarded-for': forwarded },
  };
}

function testGetClientIp() {
  assert.equal(
    getClientIp(fakeReq('::ffff:127.0.0.1', '203.0.113.9'), { TRUST_PROXY: false }),
    '127.0.0.1',
    '关闭 TRUST_PROXY 时应忽略 X-Forwarded-For'
  );
  assert.equal(
    getClientIp(fakeReq('::ffff:127.0.0.1', '203.0.113.9'), { TRUST_PROXY: true }),
    '203.0.113.9',
    '开启 TRUST_PROXY 时应使用代理写入的客户端 IP'
  );
  assert.equal(
    getClientIp(fakeReq('::ffff:127.0.0.1', '198.51.100.7, 203.0.113.9'), { TRUST_PROXY: true }),
    '203.0.113.9',
    '多级 X-Forwarded-For 应取最右侧（可信代理写入的）地址'
  );
  assert.equal(
    getClientIp(fakeReq('::ffff:127.0.0.1', 'not-an-ip'), { TRUST_PROXY: true }),
    '127.0.0.1',
    '非法 X-Forwarded-For 应回退到 TCP 来源地址'
  );
  assert.equal(
    getClientIp(fakeReq('::ffff:127.0.0.1', ''), { TRUST_PROXY: true }),
    '127.0.0.1',
    '空的 X-Forwarded-For 应回退到 TCP 来源地址'
  );
  assert.equal(
    getClientIp(fakeReq('::ffff:127.0.0.1', '[2001:db8::1]:443'), { TRUST_PROXY: true }),
    '2001:db8::1',
    '带方括号和端口的 IPv6 应被规范化'
  );
}

function request(base, pathname, { method = 'GET', headers = {}, body, localAddress } = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(pathname, base);
    const payload = body === undefined ? null : JSON.stringify(body);
    const requestHeaders = { ...headers };
    if (payload !== null) {
      requestHeaders['content-type'] = 'application/json';
      requestHeaders['content-length'] = Buffer.byteLength(payload);
    }
    const req = http.request(
      {
        hostname: url.hostname,
        port: url.port,
        path: url.pathname + url.search,
        method,
        headers: requestHeaders,
        localAddress,
      },
      (res) => {
        let raw = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          raw += chunk;
        });
        res.on('end', () => {
          let parsed = null;
          try {
            parsed = raw ? JSON.parse(raw) : null;
          } catch {
            parsed = raw;
          }
          resolve({ status: res.statusCode, headers: res.headers, body: parsed });
        });
      }
    );
    req.on('error', reject);
    if (payload !== null) req.write(payload);
    req.end();
  });
}

function createProxy(targetPort, mapForwarded) {
  const proxy = http.createServer((req, res) => {
    const headers = { ...req.headers };
    // 可信代理必须覆盖客户端可能伪造的 X-Forwarded-For。
    headers['x-forwarded-for'] = mapForwarded(req);
    const upstream = http.request(
      {
        host: '127.0.0.1',
        port: targetPort,
        method: req.method,
        path: req.url,
        headers,
      },
      (upstreamRes) => {
        res.writeHead(upstreamRes.statusCode || 502, upstreamRes.headers);
        upstreamRes.pipe(res);
      }
    );
    upstream.on('error', () => {
      if (!res.headersSent) res.writeHead(502, { 'content-type': 'text/plain' });
      res.end('bad gateway');
    });
    req.pipe(upstream);
  });

  proxy.on('upgrade', (req, socket, head) => {
    const headers = { ...req.headers };
    headers['x-forwarded-for'] = mapForwarded(req);
    const upstream = net.connect(targetPort, '127.0.0.1', () => {
      const lines = [`${req.method} ${req.url} HTTP/${req.httpVersion}`];
      for (const [key, value] of Object.entries(headers)) {
        if (Array.isArray(value)) {
          for (const item of value) lines.push(`${key}: ${item}`);
        } else if (value !== undefined) {
          lines.push(`${key}: ${value}`);
        }
      }
      upstream.write(lines.join('\r\n') + '\r\n\r\n');
      if (head && head.length) upstream.write(head);
      socket.pipe(upstream).pipe(socket);
    });
    upstream.on('error', () => socket.destroy());
    socket.on('error', () => upstream.destroy());
  });

  return new Promise((resolve, reject) => {
    proxy.once('error', reject);
    proxy.listen(0, '127.0.0.1', () => {
      proxy.off('error', reject);
      resolve(proxy);
    });
  });
}

function parseCookie(res) {
  const setCookie = res.headers['set-cookie'] || [];
  const first = Array.isArray(setCookie) ? setCookie[0] : String(setCookie).split(';')[0];
  if (!first || !first.includes('=')) throw new Error('响应没有 Set-Cookie');
  return first.split(';')[0];
}

function openWs(port, cookie, localAddress, waitMs = 250) {
  return new Promise((resolve) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, {
      headers: { Cookie: cookie },
      localAddress,
      perMessageDeflate: false,
      handshakeTimeout: 5000,
    });
    let opened = false;
    let settled = false;
    let closeInfo = null;
    let openTimer = null;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      if (openTimer) clearTimeout(openTimer);
      resolve(result);
    };
    ws.once('open', () => {
      opened = true;
      openTimer = setTimeout(() => finish({ ws, opened, close: closeInfo }), waitMs);
    });
    ws.once('close', (code, reason) => {
      closeInfo = { code, reason: reason.toString() };
      finish({ ws, opened, close: closeInfo });
    });
    ws.once('unexpected-response', (req, res) => {
      res.resume();
      finish({ ws, opened: false, close: { httpStatus: res.statusCode } });
    });
    ws.once('error', (error) => {
      finish({ ws, opened, close: closeInfo, error });
    });
    setTimeout(() => finish({ ws, opened, close: closeInfo, timeout: true }), waitMs + 2000);
  });
}

async function getCookies(base) {
  const passRes = await request(base, '/api/verify', { method: 'POST', body: {} });
  assert.equal(passRes.status, 200, 'DEV_SKIP_CAPTCHA 应签发通行证');
  const passCookie = parseCookie(passRes);
  const enterRes = await request(base, '/api/enter', {
    method: 'POST',
    headers: { Cookie: passCookie },
    body: { nickname: 'proxyuser', password: 'pass1234', age: 20, gender: '男' },
  });
  assert.equal(enterRes.status, 200, '测试账号应能登录/注册');
  const userCookie = parseCookie(enterRes);
  return `${passCookie}; ${userCookie}`;
}

async function main() {
  testGetClientIp();
  console.log('[proxy-ip] getClientIp 单元测试通过');

  let observedProxy;
  let publicProxy;
  const sockets = [];
  let started = false;
  try {
    await gameServer.start(0, '127.0.0.1');
    started = true;
    const port = gameServer.server.address().port;
    const appBase = `http://127.0.0.1:${port}`;
    const cookie = await getCookies(appBase);

    observedProxy = await createProxy(port, (req) => req.socket.remoteAddress || '');
    publicProxy = await createProxy(port, () => '223.5.5.5');
    const proxyPort = observedProxy.address().port;
    const publicPort = publicProxy.address().port;

    // 公网 IP 由代理传入时，属地应来自该 IP，而不是代理的 127.0.0.1。
    const regionRes = await request(`http://127.0.0.1:${publicPort}`, '/api/me');
    assert.equal(regionRes.status, 200);
    assert.equal(regionRes.body.region, '浙江', '应使用代理传递的公网 IP 解析省份');
    console.log('[proxy-ip] 代理传递公网 IP → 地区解析通过');

    // 本地回环别名模拟两个不同客户端，经同一个代理转发。
    const clientA = '127.0.0.2';
    const clientB = '127.0.0.3';
    const openedA = [];
    for (let i = 0; i < MAX_PER_IP; i += 1) {
      const result = await openWs(proxyPort, cookie, clientA);
      assert.equal(result.opened, true, `客户端 A 第 ${i + 1} 个连接应打开`);
      assert.equal(result.close, null, `客户端 A 第 ${i + 1} 个连接不应被关闭`);
      openedA.push(result.ws);
      sockets.push(result.ws);
    }

    const blockedA = await openWs(proxyPort, cookie, clientA);
    sockets.push(blockedA.ws);
    assert.equal(blockedA.close?.code, 1013, '客户端 A 第 31 个连接应被 1013 限流关闭');
    console.log(`[proxy-ip] 客户端 ${clientA}：前 ${MAX_PER_IP} 个连接通过，第 ${MAX_PER_IP + 1} 个被限流`);

    const openedB = [];
    for (let i = 0; i < MAX_PER_IP; i += 1) {
      const result = await openWs(proxyPort, cookie, clientB);
      assert.equal(result.opened, true, `客户端 B 第 ${i + 1} 个连接应打开`);
      assert.equal(result.close, null, `客户端 B 第 ${i + 1} 个连接不应被关闭`);
      openedB.push(result.ws);
      sockets.push(result.ws);
    }
    console.log(`[proxy-ip] 客户端 ${clientB}：独立获得 ${MAX_PER_IP} 个连接，不与 A 共用代理 IP 额度`);

    // 同一代理、同一用户、不同真实 IP，各 30 个连接同时在线。
    assert.equal(openedA.length, MAX_PER_IP);
    assert.equal(openedB.length, MAX_PER_IP);

    for (const ws of sockets) {
      try {
        ws.terminate();
      } catch {
        // ignore
      }
    }
    await sleep(150);

    // 关闭所有连接后额度应释放：A 重新可以建立连接。
    const reopened = await openWs(proxyPort, cookie, clientA);
    assert.equal(reopened.opened, true, '连接关闭后额度应释放');
    assert.equal(reopened.close, null, '连接关闭后重新连接不应被限流');
    reopened.ws.terminate();
    console.log('[proxy-ip] 连接关闭后额度释放通过');
  } finally {
    for (const ws of sockets) {
      try {
        ws.terminate();
      } catch {
        // ignore
      }
    }
    for (const proxy of [observedProxy, publicProxy]) {
      if (proxy) {
        await new Promise((resolve) => proxy.close(resolve));
      }
    }
    if (started) {
      gameServer.shutdown();
      await sleep(200);
    }
    for (const suffix of ['', '-wal', '-shm']) {
      try {
        fs.rmSync(TEST_DB + suffix, { force: true });
      } catch {
        // ignore
      }
    }
  }
  console.log('[proxy-ip] 全部通过');
}

main().catch((error) => {
  console.error('[proxy-ip] 失败', error);
  process.exitCode = 1;
});
