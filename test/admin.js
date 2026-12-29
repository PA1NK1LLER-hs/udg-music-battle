'use strict';

/**
 * 管理员后台接口测试（独立临时数据库 + 本机 mock MFC）。
 * 覆盖：管理员登录/隔离、SQLite 种子名册、分享链接解析、
 * 重复导入、非法链接、头像入库、公开名册回传、删除与退出。
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const TEST_DB = path.join(ROOT, '.tmp', 'test-admin.sqlite');
fs.mkdirSync(path.dirname(TEST_DB), { recursive: true });
for (const suffix of ['', '-wal', '-shm']) {
  try {
    fs.rmSync(TEST_DB + suffix, { force: true });
  } catch {
    // ignore
  }
}

function sendJson(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(payload),
  });
  res.end(payload);
}

async function main() {
  const mockCalls = [];
  const mockMusic = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    mockCalls.push({ path: url.pathname, id: url.searchParams.get('id') });
    if (url.pathname === '/artist/detail' && url.searchParams.get('id') === '6452') {
      return sendJson(res, 200, {
        code: 200,
        data: {
          artist: {
            id: 6452,
            name: '周杰伦',
            avatar: 'http://p1.music.126.net/test/jay-avatar.jpg',
            alias: ['Jay Chou', '周董'],
            briefDesc: '测试用歌手简介',
            musicSize: 591,
            albumSize: 49,
          },
        },
      });
    }
    if (url.pathname === '/artist/top/song' && url.searchParams.get('id') === '6452') {
      return sendJson(res, 200, {
        code: 200,
        songs: [
          {
            id: 186016,
            name: '晴天',
            duration: 269000,
            ar: [{ id: 6452, name: '周杰伦' }],
            al: { name: '叶惠美', picUrl: 'http://p1.music.126.net/test/album-cover.jpg' },
          },
        ],
      });
    }
    if (url.pathname === '/artist/detail' && url.searchParams.get('id') === '9906452') {
      return sendJson(res, 200, {
        code: 200,
        data: {
          artist: {
            id: 9906452,
            name: '周杰伦',
            avatar: '//p2.music.126.net/test/alt-avatar.jpg',
            alias: ['同名不同 ID 测试'],
            briefDesc: '相同名称的另一个歌手条目',
            musicSize: 3,
            albumSize: 1,
          },
        },
      });
    }
    if (url.pathname === '/artist/top/song' && url.searchParams.get('id') === '9906452') {
      return sendJson(res, 200, {
        code: 200,
        songs: [
          {
            id: 186017,
            name: '替身歌曲',
            duration: 240000,
            ar: [{ id: 9906452, name: '周杰伦' }],
            al: { name: '替身专辑', picUrl: 'http://p1.music.126.net/test/alt-cover.jpg' },
          },
        ],
      });
    }
    return sendJson(res, 404, { code: 404, message: 'mock not found' });
  });
  await new Promise((resolve) => mockMusic.listen(0, '127.0.0.1', resolve));
  const mockBase = `http://127.0.0.1:${mockMusic.address().port}`;

  process.env.DB_PATH = TEST_DB;
  process.env.PORT = '0';
  process.env.REGION_OVERRIDE = '浙江';
  process.env.PACK_TARGET = '0';
  process.env.ARTIST_METADATA_BACKFILL = 'false';
  process.env.DEV_SKIP_CAPTCHA = 'true';
  process.env.MUSIC_API_BASE = mockBase;
  process.env.ADMIN_USERNAME = 'admin';
  process.env.ADMIN_PASSWORD = 'admin-test-123';

  const config = require('../config');
  const gameServer = require('../server');
  const { resolveArtistShareLink, extractArtistIdFromUrl, isAllowedNetEaseHost } = require('../artist-link');

  assert.equal(extractArtistIdFromUrl('https://y.music.163.com/m/artist?app_version=9.6.48&id=100342687&userid=1'), '100342687');
  assert.equal(extractArtistIdFromUrl('https://music.163.com/#/artist?id=6452'), '6452');
  assert.equal(isAllowedNetEaseHost('163cn.tv'), true);
  assert.equal(isAllowedNetEaseHost('y.music.163.com'), true);
  assert.equal(isAllowedNetEaseHost('example.com'), false);

  const stubFetch = async (url) => {
    assert.equal(url, 'https://163cn.tv/boii3C3L');
    return new Response(null, {
      status: 302,
      headers: {
        location: 'https://y.music.163.com/m/artist?app_version=9.6.48&id=100342687&userid=543908305&dlt=0846',
      },
    });
  };
  const parsed = await resolveArtistShareLink(
    '分享歌手: 菲尼克斯 https://163cn.tv/boii3C3L (@网易云音乐)',
    { fetchImpl: stubFetch }
  );
  assert.equal(parsed.id, '100342687');
  assert.equal(parsed.via, 'url', '短链接应通过 302 定位到歌手 ID');
  await assert.rejects(
    () => resolveArtistShareLink('https://163cn.tv/evil', {
      fetchImpl: async () => new Response(null, {
        status: 302,
        headers: { location: 'http://127.0.0.1/internal' },
      }),
    }),
    (error) => error.code === 'INVALID_ARTIST_LINK'
  );
  await assert.rejects(
    () => resolveArtistShareLink('https://example.com/artist?id=6452'),
    (error) => error.code === 'INVALID_ARTIST_LINK'
  );
  console.log('[test] 分享文本、短链接 302、主页链接与非白名单拒绝通过');

  await gameServer.start(0, '127.0.0.1');
  const base = `http://127.0.0.1:${gameServer.server.address().port}`;

  const json = async (url, { method = 'GET', cookie, body } = {}) => {
    const res = await fetch(`${base}${url}`, {
      method,
      headers: {
        accept: 'application/json',
        ...(cookie ? { cookie } : {}),
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    return { res, data };
  };

  try {
    // 种子名册已写入 SQLite，公开接口不暴露敏感字段。
    const publicRoster = await json('/api/artists');
    assert.equal(publicRoster.res.status, 200);
    assert.ok(Array.isArray(publicRoster.data.artists));
    assert.equal(publicRoster.data.artists.length, config.ARTIST_POOL.length);
    assert.equal(publicRoster.data.artists.some((artist) => artist.name === 'Taco'), true);
    assert.equal(publicRoster.data.stats.seed, config.ARTIST_POOL.length);
    assert.equal(publicRoster.data.artists.every((artist) => typeof artist.avatar === 'string'), true);
    console.log('[test] SQLite 种子名册与公开字段通过');

    // 未登录、普通用户、错误管理员密码都不能访问管理接口。
    const noAuth = await json('/api/admin/artists');
    assert.equal(noAuth.res.status, 401);
    assert.equal(noAuth.data.code, 'ADMIN_REQUIRED');

    const verify = await json('/api/verify', { method: 'POST', body: {} });
    assert.equal(verify.res.status, 200);
    const passCookie = (verify.res.headers.get('set-cookie') || '').split(';')[0];
    assert.match(passCookie, /^udg_pass=/);

    const userEnter = await json('/api/enter', {
      method: 'POST',
      cookie: passCookie,
      body: { mode: 'register', nickname: '普通用户', password: 'user-pass', age: 20, gender: '男' },
    });
    assert.equal(userEnter.res.status, 200);
    const userCookie = (userEnter.res.headers.get('set-cookie') || '').split(';')[0];
    assert.match(userCookie, /^udg_user=/);
    const userAdminAttempt = await json('/api/admin/artists', { cookie: userCookie });
    assert.equal(userAdminAttempt.res.status, 401);
    const userPostAttempt = await json('/api/admin/artists', {
      method: 'POST',
      cookie: userCookie,
      body: { input: 'https://music.163.com/#/artist?id=6452' },
    });
    assert.equal(userPostAttempt.res.status, 401);

    const badLogin = await json('/api/admin/login', {
      method: 'POST',
      body: { username: config.ADMIN_USERNAME, password: 'wrong' },
    });
    assert.equal(badLogin.res.status, 401);
    assert.equal(badLogin.data.code, 'ADMIN_AUTH_FAILED');

    const loginRes = await fetch(`${base}/api/admin/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ username: config.ADMIN_USERNAME, password: config.ADMIN_PASSWORD }),
    });
    assert.equal(loginRes.status, 200);
    const adminCookie = (loginRes.headers.get('set-cookie') || '').split(';')[0];
    assert.match(adminCookie, /^udg_admin=/);
    assert.equal((await loginRes.json()).admin.username, config.ADMIN_USERNAME);

    const adminMe = await json('/api/admin/me', { cookie: adminCookie });
    assert.equal(adminMe.res.status, 200);
    assert.equal(adminMe.data.admin.username, config.ADMIN_USERNAME);
    const adminRoster = await json('/api/admin/artists', { cookie: adminCookie });
    assert.equal(adminRoster.res.status, 200);
    assert.equal(adminRoster.data.artists.length, config.ARTIST_POOL.length);
    console.log('[test] 管理员登录、用户隔离、错误密码与 Cookie 通过');

    // 已存在的歌手：直接返回 409，不调用网易云查询。
    const callsBeforeDuplicate = mockCalls.length;
    const duplicate = await json('/api/admin/artists', {
      method: 'POST',
      cookie: adminCookie,
      body: { input: 'https://music.163.com/#/artist?id=35169519' },
    });
    assert.equal(duplicate.res.status, 409);
    assert.equal(duplicate.data.code, 'ARTIST_EXISTS');
    assert.equal(mockCalls.length, callsBeforeDuplicate, '重复歌手不应触发外部资料请求');

    const badLink = await json('/api/admin/artists', {
      method: 'POST',
      cookie: adminCookie,
      body: { input: 'https://example.com/artist?id=6452' },
    });
    assert.equal(badLink.res.status, 400);
    assert.equal(badLink.data.code, 'INVALID_ARTIST_LINK');

    // 导入新歌手：解析分享文本、拉取资料、校验歌曲、保存 HTTPS 头像。
    const imported = await json('/api/admin/artists', {
      method: 'POST',
      cookie: adminCookie,
      body: { input: '分享歌手: 周杰伦 https://music.163.com/#/artist?id=6452 (@网易云音乐)' },
    });
    assert.equal(imported.res.status, 201);
    const artist = imported.data.artist;
    assert.equal(artist.name, '周杰伦');
    assert.equal(artist.neteaseId, '6452');
    assert.equal(artist.source, 'admin');
    assert.equal(artist.avatar, 'https://p1.music.126.net/test/jay-avatar.jpg');
    assert.deepEqual(artist.alias, ['Jay Chou', '周董']);
    assert.equal(artist.musicSize, 591);
    assert.equal(artist.albumSize, 49);
    assert.equal(artist.songCount, 1);
    assert.equal(mockCalls.some((call) => call.path === '/artist/detail' && call.id === '6452'), true);
    assert.equal(mockCalls.some((call) => call.path === '/artist/top/song' && call.id === '6452'), true);

    const afterImport = await json('/api/artists');
    const publicArtist = afterImport.data.artists.find((item) => item.name === '周杰伦');
    assert.ok(publicArtist, '公开名册应返回新导入歌手');
    assert.equal(publicArtist.avatar, artist.avatar);
    assert.equal(afterImport.data.stats.admin, 1);

    const duplicateImport = await json('/api/admin/artists', {
      method: 'POST',
      cookie: adminCookie,
      body: { input: 'https://music.163.com/#/artist?id=6452' },
    });
    assert.equal(duplicateImport.res.status, 409);
    assert.equal(duplicateImport.data.code, 'ARTIST_EXISTS');
    console.log('[test] 分享文本导入、头像入库与回传、重复导入与非法链接通过');

    const removed = await json(`/api/admin/artists/${artist.id}`, {
      method: 'DELETE',
      cookie: adminCookie,
    });
    assert.equal(removed.res.status, 200);
    const afterRemove = await json('/api/artists');
    assert.equal(afterRemove.data.artists.some((item) => item.name === '周杰伦'), false);
    assert.equal(afterRemove.data.stats.admin, 0);
    const removeAgain = await json(`/api/admin/artists/${artist.id}`, {
      method: 'DELETE',
      cookie: adminCookie,
    });
    assert.equal(removeAgain.res.status, 404);

    // 已删除的名册行不应再占用名称：同名不同 ID 可由管理员重新导入。
    const readded = await json('/api/admin/artists', {
      method: 'POST',
      cookie: adminCookie,
      body: { input: '分享歌手: 周杰伦 https://music.163.com/#/artist?id=9906452 (@网易云音乐)' },
    });
    assert.equal(readded.res.status, 201);
    assert.equal(readded.data.artist.id, artist.id, '同名重导应复用已删除行');
    assert.equal(readded.data.artist.neteaseId, '9906452');
    assert.equal(readded.data.artist.avatar, 'https://p2.music.126.net/test/alt-avatar.jpg');
    assert.equal(readded.data.artist.songCount, 1);

    // 当前在册的同名不同 ID 仍应阻止重复，并给出管理员可执行的处理方式。
    const activeSameName = await json('/api/admin/artists', {
      method: 'POST',
      cookie: adminCookie,
      body: { input: 'https://music.163.com/#/artist?id=6452' },
    });
    assert.equal(activeSameName.res.status, 409);
    assert.equal(activeSameName.data.code, 'ARTIST_EXISTS');
    assert.match(activeSameName.data.error, /请先删除旧条目/);
    assert.doesNotMatch(activeSameName.data.error, /联系管理员/);

    // 删除新条目后再用原 ID 导入，同样应能恢复。
    const removedReadded = await json(`/api/admin/artists/${readded.data.artist.id}`, {
      method: 'DELETE',
      cookie: adminCookie,
    });
    assert.equal(removedReadded.res.status, 200);
    const restoredOriginal = await json('/api/admin/artists', {
      method: 'POST',
      cookie: adminCookie,
      body: { input: 'https://music.163.com/#/artist?id=6452' },
    });
    assert.equal(restoredOriginal.res.status, 201);
    assert.equal(restoredOriginal.data.artist.id, artist.id);
    assert.equal(restoredOriginal.data.artist.neteaseId, '6452');
    console.log('[test] 已删除同名条目可重新导入、在册同名条目提示先删除旧条目通过');

    const logout = await json('/api/admin/logout', { method: 'POST', cookie: adminCookie });
    assert.equal(logout.res.status, 200);
    assert.match(logout.res.headers.get('set-cookie') || '', /^udg_admin=;/);
    console.log('[test] 删除歌手、公开名册同步、退出登录通过');
    console.log('[test] 管理员后台测试全部通过 ✅');
  } finally {
    gameServer.shutdown();
    await new Promise((resolve) => mockMusic.close(resolve));
  }
}

main().catch((error) => {
  console.error('[test] 管理员后台测试失败 ❌', error);
  process.exitCode = 1;
});
