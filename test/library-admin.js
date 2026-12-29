'use strict';

/**
 * 曲库维护台 + 问题反馈 + 后台用户/反馈/人机设置 接口测试。
 * 独立临时数据库 + 本机 mock MFC。
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const TEST_DB = path.join(ROOT, '.tmp', 'test-library-admin.sqlite');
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
  const mockMusic = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (url.pathname === '/song/detail') {
      const id = url.searchParams.get('ids') || url.searchParams.get('id') || '0';
      return sendJson(res, 200, {
        code: 200,
        songs: [{
          id: Number(id),
          name: '测试曲库歌曲',
          ar: [{ name: '测试歌手' }],
          al: { name: '测试专辑', picUrl: 'https://example.test/cover.jpg' },
          duration: id === '990000' ? 45000 : 200000,
        }],
      });
    }
    if (url.pathname === '/song/url/v1' || url.pathname === '/song/url') {
      const id = url.searchParams.get('id') || '0';
      return sendJson(res, 200, { code: 200, data: [{ id: Number(id), url: 'https://example.test/audio.mp3' }] });
    }
    if (url.pathname === '/artist/top/song') {
      return sendJson(res, 200, { code: 200, songs: [] });
    }
    if (url.pathname === '/artist/detail') {
      return sendJson(res, 200, { code: 200, data: { artist: { id: 1, name: '测试歌手' } } });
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
  process.env.AUDIO_PROBE_ENABLED = 'false';
  process.env.ADMIN_USERNAME = 'admin';
  process.env.ADMIN_PASSWORD = 'admin-test-123';
  process.env.SONG_ADMIN_USERNAME = 'songkeeper';
  process.env.SONG_ADMIN_PASSWORD = 'song-pass-456';

  const gameServer = require('../server');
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

  async function verifyPass() {
    const verify = await json('/api/verify', { method: 'POST', body: {} });
    assert.equal(verify.res.status, 200);
    return (verify.res.headers.get('set-cookie') || '').split(';')[0];
  }

  async function registerUser(nickname) {
    const passCookie = await verifyPass();
    const entered = await json('/api/enter', {
      method: 'POST',
      cookie: passCookie,
      body: { mode: 'register', nickname, password: 'user-pass-123', age: 20, gender: '男' },
    });
    assert.equal(entered.res.status, 200);
    return { cookie: (entered.res.headers.get('set-cookie') || '').split(';')[0], user: entered.data.user };
  }

  try {
    console.log('[test] 曲库维护台/反馈/用户管理/人机设置');

    const mainLogin = await json('/api/admin/login', {
      method: 'POST',
      body: { username: 'admin', password: 'admin-test-123' },
    });
    assert.equal(mainLogin.res.status, 200);
    const mainCookie = (mainLogin.res.headers.get('set-cookie') || '').split(';')[0];

    const songLogin = await json('/api/song-admin/login', {
      method: 'POST',
      body: { username: 'songkeeper', password: 'song-pass-456' },
    });
    assert.equal(songLogin.res.status, 200);
    assert.equal(songLogin.data.admin.role, 'song');
    const songCookie = (songLogin.res.headers.get('set-cookie') || '').split(';')[0];
    assert.match(songCookie, /^udg_song_admin=/);

    const badSongLogin = await json('/api/song-admin/login', {
      method: 'POST',
      body: { username: 'songkeeper', password: 'wrong' },
    });
    assert.equal(badSongLogin.res.status, 401);

    const songMe = await json('/api/song-admin/me', { cookie: songCookie });
    assert.equal(songMe.res.status, 200);
    assert.equal(songMe.data.admin.username, 'songkeeper');

    // 主管理员也能直接用首页音乐维护台登录入口，拿到主管理员 Cookie。
    const mainAtSongDesk = await json('/api/song-admin/login', {
      method: 'POST',
      body: { username: 'admin', password: 'admin-test-123' },
    });
    assert.equal(mainAtSongDesk.res.status, 200);
    assert.equal(mainAtSongDesk.data.admin.role, 'admin');
    const mainAtSongDeskCookie = (mainAtSongDesk.res.headers.get('set-cookie') || '').split(';')[0];
    assert.match(mainAtSongDeskCookie, /^udg_admin=/);
    const mainAtSongDeskMe = await json('/api/song-admin/me', { cookie: mainAtSongDeskCookie });
    assert.equal(mainAtSongDeskMe.res.status, 200);
    assert.equal(mainAtSongDeskMe.data.admin.role, 'admin');

    const roster = await json('/api/artists');
    assert.ok(roster.data.artists.length > 0);
    const artistId = roster.data.artists[0].id;

    const songsBefore = await json('/api/admin/songs', { cookie: songCookie });
    assert.equal(songsBefore.res.status, 200);
    assert.equal(songsBefore.data.songs.length, 0);

    // 独立歌曲维护员不能访问主管理员专属接口。
    const deniedUsers = await json('/api/admin/users', { cookie: songCookie });
    assert.equal(deniedUsers.res.status, 401);
    const deniedFeedback = await json('/api/admin/feedback', { cookie: songCookie });
    assert.equal(deniedFeedback.res.status, 401);
    const deniedBot = await json('/api/admin/settings/bot', { cookie: songCookie });
    assert.equal(deniedBot.res.status, 401);

    const added = await json('/api/admin/songs', {
      method: 'POST',
      cookie: songCookie,
      body: { input: 'https://music.163.com/#/song?id=778899', artistIds: [artistId], isBgm: true },
    });
    assert.equal(added.res.status, 201, JSON.stringify(added.data));
    assert.equal(added.data.song.name, '测试曲库歌曲');
    assert.equal(added.data.song.isBgm, false, '歌曲维护员不能通过建歌设置首页 BGM');
    assert.equal(added.data.song.artists.length, 1);
    assert.equal(added.data.songs.length, 1);
    assert.equal(added.data.bgm.length, 0);
    const songId = added.data.song.id;

    const bgm = await json('/api/bgm');
    assert.equal(bgm.res.status, 200);
    assert.equal(bgm.data.songs.length, 0);

    const artistSongs = await json(`/api/artists/${artistId}/songs`);
    assert.equal(artistSongs.res.status, 200);
    assert.equal(artistSongs.data.source, 'local');
    assert.equal(artistSongs.data.songs[0].name, '测试曲库歌曲');

    const musicUrl = await json('/api/music/url/778899');
    assert.equal(musicUrl.res.status, 200);
    assert.equal(musicUrl.data.url, 'https://example.test/audio.mp3');

    const toggled = await json(`/api/admin/songs/${songId}/bgm`, {
      method: 'POST',
      cookie: songCookie,
      body: { enabled: false },
    });
    assert.equal(toggled.res.status, 401, '歌曲维护员不能修改首页 BGM');

    const updatedArtists = await json(`/api/admin/songs/${songId}/artists`, {
      method: 'POST',
      cookie: mainCookie,
      body: { artistIds: [artistId] },
    });
    assert.equal(updatedArtists.res.status, 200);
    assert.equal(updatedArtists.data.song.artists.length, 1);

    const deletedSong = await json(`/api/admin/songs/${songId}`, { method: 'DELETE', cookie: songCookie });
    assert.equal(deletedSong.res.status, 200);
    assert.equal(deletedSong.data.songs.length, 0);

    // 用户反馈闭环
    const userA = await registerUser('反馈用户A');
    const userB = await registerUser('反馈用户B');
    const postFeedback = await json('/api/feedback', {
      method: 'POST',
      cookie: userA.cookie,
      body: { category: '建议', content: '希望背景音乐可以随机播放下一首。' },
    });
    assert.equal(postFeedback.res.status, 201, JSON.stringify(postFeedback.data));
    const feedbackId = postFeedback.data.feedback.id;
    assert.equal(postFeedback.data.feedback.status, 'pending');

    const mineA = await json('/api/feedback/mine', { cookie: userA.cookie });
    assert.equal(mineA.res.status, 200);
    assert.equal(mineA.data.feedback.length, 1);
    const mineB = await json('/api/feedback/mine', { cookie: userB.cookie });
    assert.equal(mineB.data.feedback.length, 0, '用户只能看到自己的反馈');
    const deleteOther = await json(`/api/feedback/${feedbackId}`, { method: 'DELETE', cookie: userB.cookie });
    assert.equal(deleteOther.res.status, 403);

    const adminFeedback = await json('/api/admin/feedback', { cookie: mainCookie });
    assert.equal(adminFeedback.res.status, 200);
    assert.equal(adminFeedback.data.feedback.length, 1);
    assert.equal(adminFeedback.data.stats.pending, 1);
    assert.equal(adminFeedback.data.stats.total, 1);

    const replied = await json(`/api/admin/feedback/${feedbackId}/reply`, {
      method: 'POST',
      cookie: mainCookie,
      body: { reply: '已经收到，会尽快安排。' },
    });
    assert.equal(replied.res.status, 200);
    assert.equal(replied.data.feedback.status, 'replied');
    assert.equal(replied.data.feedback.adminReply, '已经收到，会尽快安排。');

    const mineAfterReply = await json('/api/feedback/mine', { cookie: userA.cookie });
    assert.equal(mineAfterReply.data.feedback[0].adminReply, '已经收到，会尽快安排。');
    assert.equal(mineAfterReply.data.feedback[0].status, 'replied');

    // 用户管理 + 人机设置
    const users = await json('/api/admin/users', { cookie: mainCookie });
    assert.equal(users.res.status, 200);
    assert.ok(users.data.users.length >= 2);
    assert.equal(users.data.users.some((user) => user.nickname === '反馈用户A'), true);
    assert.equal(JSON.stringify(users.data).includes('password'), false, '用户管理不返回密码字段');

    const searched = await json('/api/admin/users?q=' + encodeURIComponent('反馈用户A'), { cookie: mainCookie });
    assert.equal(searched.data.users.length, 1);
    assert.equal(searched.data.users[0].nickname, '反馈用户A');

    const botGet = await json('/api/admin/settings/bot', { cookie: mainCookie });
    assert.equal(botGet.res.status, 200);
    assert.equal(botGet.data.key, 'normal');
    assert.equal(botGet.data.presets.length, 3);
    assert.equal(botGet.data.saved, false);

    const botPut = await json('/api/admin/settings/bot', {
      method: 'PUT',
      cookie: mainCookie,
      body: { key: 'hard' },
    });
    assert.equal(botPut.res.status, 200);
    assert.equal(botPut.data.key, 'hard');
    assert.equal(botPut.data.saved, true);
    const botAgain = await json('/api/admin/settings/bot', { cookie: mainCookie });
    assert.equal(botAgain.data.key, 'hard');

    const invalidBot = await json('/api/admin/settings/bot', {
      method: 'PUT',
      cookie: mainCookie,
      body: { key: 'insane' },
    });
    assert.equal(invalidBot.res.status, 400);

    const deletedFeedback = await json(`/api/feedback/${feedbackId}`, { method: 'DELETE', cookie: userA.cookie });
    assert.equal(deletedFeedback.res.status, 200);
    const mineEmpty = await json('/api/feedback/mine', { cookie: userA.cookie });
    assert.equal(mineEmpty.data.feedback.length, 0);

    // 首页背景音乐：主管理员与独立歌曲维护台账号都可维护，独立于旧曲库 BGM 标记。
    const songHomeBgm = await json('/api/admin/home-bgm', { cookie: songCookie });
    assert.equal(songHomeBgm.res.status, 200, '歌曲维护台账号可以读取首页背景音乐');
    assert.deepEqual(songHomeBgm.data.songs, []);
    const homeBgmEmpty = await json('/api/admin/home-bgm', { cookie: mainCookie });
    assert.equal(homeBgmEmpty.res.status, 200);
    assert.deepEqual(homeBgmEmpty.data.songs, []);

    const homeBgmAdded = await json('/api/admin/home-bgm', {
      method: 'POST',
      cookie: songCookie,
      body: { input: 'https://music.163.com/#/song?id=889900' },
    });
    assert.equal(homeBgmAdded.res.status, 201, JSON.stringify(homeBgmAdded.data));
    assert.equal(homeBgmAdded.data.song.neteaseId, '889900');
    assert.equal(homeBgmAdded.data.song.duration, 200000);
    assert.equal(homeBgmAdded.data.song.enabled, true);
    assert.equal(homeBgmAdded.data.songs.length, 1);
    const homeBgmId = homeBgmAdded.data.song.id;

    const homeBgmDuplicate = await json('/api/admin/home-bgm', {
      method: 'POST',
      cookie: songCookie,
      body: { input: 'https://music.163.com/#/song?id=889900' },
    });
    assert.equal(homeBgmDuplicate.res.status, 409);
    assert.equal(homeBgmDuplicate.data.code, 'HOME_BGM_DUPLICATE');

    const homeBgmShort = await json('/api/admin/home-bgm', {
      method: 'POST',
      cookie: songCookie,
      body: { input: 'https://music.163.com/#/song?id=990000' },
    });
    assert.equal(homeBgmShort.res.status, 400);
    assert.equal(homeBgmShort.data.code, 'HOME_BGM_TOO_SHORT');

    const publicHomeBgm = await json('/api/home-bgm');
    assert.equal(publicHomeBgm.res.status, 200);
    assert.equal(publicHomeBgm.data.songs.length, 1);
    assert.equal(publicHomeBgm.data.songs[0].name, '测试曲库歌曲');
    assert.equal(publicHomeBgm.data.startIndex, 0);
    assert.equal(Object.hasOwn(publicHomeBgm.data.songs[0], 'neteaseId'), false, '公开首页音乐不返回网易云 ID');

    const publicHomeBgmUrl = await json(`/api/home-bgm/${homeBgmId}`);
    assert.equal(publicHomeBgmUrl.res.status, 200);
    assert.equal(publicHomeBgmUrl.data.url, 'https://example.test/audio.mp3');

    const homeBgmDisabled = await json(`/api/admin/home-bgm/${homeBgmId}`, {
      method: 'PATCH',
      cookie: songCookie,
      body: { enabled: false },
    });
    assert.equal(homeBgmDisabled.res.status, 200);
    assert.equal(homeBgmDisabled.data.song.enabled, false);
    const publicAfterDisable = await json('/api/home-bgm');
    assert.equal(publicAfterDisable.data.songs.length, 0);
    const urlAfterDisable = await json(`/api/home-bgm/${homeBgmId}`);
    assert.equal(urlAfterDisable.res.status, 404);

    const homeBgmEnabled = await json(`/api/admin/home-bgm/${homeBgmId}`, {
      method: 'PATCH',
      cookie: songCookie,
      body: { enabled: true },
    });
    assert.equal(homeBgmEnabled.data.song.enabled, true);
    const homeBgmDeleted = await json(`/api/admin/home-bgm/${homeBgmId}`, {
      method: 'DELETE',
      cookie: songCookie,
    });
    assert.equal(homeBgmDeleted.res.status, 200);
    assert.equal(homeBgmDeleted.data.songs.length, 0);

    console.log('[test] 歌曲维护台登录与权限隔离、歌曲入库/音乐人归属、歌曲维护台与主管理员维护首页背景音乐（添加/时长校验/启停/删除）、反馈提交/回复/删除、用户管理与人机难度保存全部通过 ✅');
  } finally {
    await gameServer.shutdown();
    await new Promise((resolve) => mockMusic.close(resolve));
  }
}

main().catch((error) => {
  console.error('[test] 曲库/反馈后台测试失败 ❌', error);
  process.exitCode = 1;
});
