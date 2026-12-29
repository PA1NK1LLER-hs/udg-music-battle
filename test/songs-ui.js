'use strict';

/** 首页音乐维护台 DOM 冒烟：登录 → 首页音乐列表 → 添加 → 搜索 → 启停 → 删除 → 退出。 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'public', 'songs.html'), 'utf8');
const source = fs.readFileSync(path.join(ROOT, 'public', 'songs.js'), 'utf8');
const dom = new JSDOM(html, { url: 'http://localhost/songs', runScripts: 'outside-only' });
const { window } = dom;
const { document } = window;

const requests = [];
let songs = [];
let loggedIn = false;
let nextSongId = 1;
const tick = (ms = 20) => new Promise((resolve) => setTimeout(resolve, ms));

function json(body, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

window.fetch = async (url, options = {}) => {
  const target = String(url);
  const method = String(options.method || 'GET').toUpperCase();
  const body = options.body ? JSON.parse(options.body) : undefined;
  requests.push({ url: target, method, body });
  if (target === '/api/song-admin/me') {
    return loggedIn
      ? json({ ok: true, admin: { username: 'songkeeper', role: 'song' } })
      : json({ ok: false, error: '请先登录歌曲维护台或主管理员账号', code: 'ADMIN_REQUIRED' }, 401);
  }
  if (target === '/api/song-admin/login' && method === 'POST') {
    if (body?.username === 'songkeeper' && body?.password === 'song-pass') {
      loggedIn = true;
      return json({ ok: true, admin: { username: 'songkeeper', role: 'song' } });
    }
    return json({ ok: false, error: '歌曲维护账号或密码错误', code: 'SONG_ADMIN_AUTH_FAILED' }, 401);
  }
  if (target === '/api/song-admin/logout') {
    loggedIn = false;
    return json({ ok: true });
  }
  if (target === '/api/admin/home-bgm' && method === 'GET') {
    return json({ ok: true, songs });
  }
  if (target === '/api/admin/home-bgm' && method === 'POST') {
    const song = {
      id: nextSongId++,
      neteaseId: '778899',
      name: '测试首页音乐',
      artistName: '测试歌手',
      album: '测试专辑',
      cover: 'https://example.test/cover.jpg',
      duration: 200000,
      enabled: true,
    };
    songs = [song, ...songs];
    return json({ ok: true, song, songs }, 201);
  }
  const itemMatch = target.match(/^\/api\/admin\/home-bgm\/(\d+)$/);
  if (itemMatch && method === 'PATCH') {
    const song = songs.find((item) => item.id === Number(itemMatch[1]));
    if (!song) return json({ ok: false, error: '首页音乐不存在' }, 404);
    song.enabled = Boolean(body?.enabled);
    return json({ ok: true, song, songs });
  }
  if (itemMatch && method === 'DELETE') {
    const song = songs.find((item) => item.id === Number(itemMatch[1]));
    songs = songs.filter((item) => item.id !== Number(itemMatch[1]));
    return json({ ok: true, song, songs });
  }
  return json({ ok: false, error: `unexpected request: ${method} ${target}` }, 404);
};
window.confirm = () => true;
window.eval(source);

async function run() {
  await tick(30);
  assert(!document.getElementById('song-login').classList.contains('hidden'), 'song login screen is visible before login');
  assert(document.querySelector('.topbar a[href="/admin.html"]'), 'main admin link points to /admin.html');
  assert(!document.querySelector('#song-add-artists'), 'homepage music desk has no artist selector');
  document.getElementById('song-username').value = 'songkeeper';
  document.getElementById('song-password').value = 'wrong';
  document.getElementById('song-login-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await tick(30);
  assert(document.getElementById('song-login-error').textContent.includes('账号或密码错误'), 'wrong song-admin password shows error');

  document.getElementById('song-password').value = 'song-pass';
  document.getElementById('song-login-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await tick(40);
  assert(!document.getElementById('song-console').classList.contains('hidden'), 'song login opens console');
  assert(requests.some((req) => req.url === '/api/admin/home-bgm' && req.method === 'GET'), 'console reads /api/admin/home-bgm');
  assert(!requests.some((req) => req.url.startsWith('/api/admin/artists') || req.url.startsWith('/api/admin/songs')), 'console never calls artist/library endpoints');
  assert(document.getElementById('song-list').textContent.includes('还没有首页音乐'), 'empty homepage music message renders');
  assert(document.getElementById('song-stats').textContent.includes('共 0 首') && document.getElementById('song-stats').textContent.includes('上限 20 首'), 'stats show homepage music counts');

  document.getElementById('song-add-input').value = 'https://music.163.com/#/song?id=778899';
  document.getElementById('song-add-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await tick(50);
  assert(songs.length === 1, 'add request adds a homepage song');
  const addRequest = requests.find((req) => req.url === '/api/admin/home-bgm' && req.method === 'POST');
  assert.deepEqual(addRequest.body, { input: 'https://music.163.com/#/song?id=778899' }, 'add request only sends song input, no artistIds');
  assert(document.getElementById('song-list').textContent.includes('测试首页音乐'), 'added song renders in list');
  assert(document.getElementById('song-list').textContent.includes('测试歌手') && document.getElementById('song-list').textContent.includes('网易云 ID 778899'), 'added song renders artist and netease id');
  assert(document.getElementById('song-list').textContent.includes('已启用'), 'added song renders enabled status');
  assert(document.querySelectorAll('.admin-home-bgm-card').length === 1, 'homepage song card renders');
  assert(document.querySelector('.admin-home-bgm-cover img')?.getAttribute('src') === 'https://example.test/cover.jpg', 'homepage song cover renders');
  assert(document.getElementById('song-add-message').textContent.includes('已添加首页音乐'), 'add success message renders');

  const search = document.getElementById('song-search');
  search.value = '不存在';
  search.dispatchEvent(new window.Event('input', { bubbles: true }));
  assert(document.getElementById('song-list').textContent.includes('没有匹配的首页音乐'), 'search filters homepage songs');
  search.value = '';
  search.dispatchEvent(new window.Event('input', { bubbles: true }));

  document.querySelector('button[data-action="toggle-song"]').click();
  await tick(40);
  const patchRequest = requests.find((req) => req.method === 'PATCH' && req.url === '/api/admin/home-bgm/1');
  assert.deepEqual(patchRequest.body, { enabled: false }, 'toggle sends enabled=false');
  assert(songs[0].enabled === false, 'toggle disables the homepage song');
  assert(document.getElementById('song-list').textContent.includes('已停用'), 'disabled status renders');
  assert(document.getElementById('song-list-message').textContent.includes('已停用'), 'toggle message renders');
  document.querySelector('button[data-action="toggle-song"]').click();
  await tick(40);
  assert(songs[0].enabled === true, 'toggle enables the homepage song again');

  document.querySelector('button[data-action="delete-song"]').click();
  await tick(40);
  assert(songs.length === 0, 'delete removes homepage song');
  assert(requests.some((req) => req.method === 'DELETE' && req.url === '/api/admin/home-bgm/1'), 'delete calls homepage BGM endpoint');
  assert(document.getElementById('song-list').textContent.includes('还没有首页音乐'), 'empty state returns after deleting last song');

  document.getElementById('song-logout-btn').click();
  await tick(30);
  assert(!document.getElementById('song-login').classList.contains('hidden'), 'logout returns to song login');
  console.log('[test] 首页音乐维护台 DOM 登录、仅首页音乐接口、添加无艺人绑定、搜索、启停、删除与退出通过 ✅');
}

run().catch((error) => {
  console.error('[test] 首页音乐维护台 DOM 测试失败 ❌', error);
  process.exitCode = 1;
});
