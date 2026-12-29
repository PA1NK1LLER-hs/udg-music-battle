'use strict';

/** 管理员页面 DOM 冒烟：登录 → 名册头像渲染 → 导入 → 删除 → 退出。 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'public', 'admin.html'), 'utf8');
const source = fs.readFileSync(path.join(ROOT, 'public', 'admin.js'), 'utf8');
const dom = new JSDOM(html, { url: 'http://localhost/admin', runScripts: 'outside-only' });
const { window } = dom;
const { document } = window;

const requests = [];
let roster = [{ id: 1, name: 'Taco', neteaseId: '35169519', source: 'seed', avatar: 'https://example.test/taco.jpg' }];
let loggedIn = false;
const tick = (ms = 20) => new Promise((resolve) => setTimeout(resolve, ms));

function json(body, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

window.fetch = async (url, options = {}) => {
  const target = String(url);
  const method = String(options.method || 'GET').toUpperCase();
  const body = options.body ? JSON.parse(options.body) : undefined;
  requests.push({ url: target, method, body });
  if (target === '/api/admin/me') {
    return loggedIn
      ? json({ ok: true, admin: { username: 'admin' } })
      : json({ ok: false, error: '请先登录管理员账号', code: 'ADMIN_REQUIRED' }, 401);
  }
  if (target === '/api/admin/login' && method === 'POST') {
    if (body?.username === 'admin' && body?.password === 'secret') {
      loggedIn = true;
      return json({ ok: true, admin: { username: 'admin' } });
    }
    return json({ ok: false, error: '管理员账号或密码错误', code: 'ADMIN_AUTH_FAILED' }, 401);
  }
  if (target === '/api/admin/logout') {
    loggedIn = false;
    return json({ ok: true });
  }
  if (target === '/api/admin/artists' && method === 'GET') {
    return json({ ok: true, artists: roster, stats: { total: roster.length, seed: roster.length, admin: 0, user: 0 } });
  }
  if (target === '/api/admin/artists' && method === 'POST') {
    const artist = {
      id: 2,
      name: '菲尼克斯',
      neteaseId: '100342687',
      source: 'admin',
      avatar: 'https://example.test/phoenix.jpg',
      songCount: 5,
    };
    roster = [artist, ...roster];
    return json({ ok: true, artist }, 201);
  }
  if (target.startsWith('/api/admin/artists/') && method === 'DELETE') {
    const id = Number(target.split('/').pop());
    const removed = roster.find((artist) => artist.id === id);
    roster = roster.filter((artist) => artist.id !== id);
    return json({ ok: true, artist: removed });
  }
  return json({ ok: false, error: 'unexpected request' }, 404);
};
window.confirm = () => true;
window.eval(source);

async function run() {
  await tick(30);
  assert(!document.getElementById('admin-login').classList.contains('hidden'), 'admin login screen is visible before login');
  document.getElementById('admin-username').value = 'admin';
  document.getElementById('admin-password').value = 'wrong';
  document.getElementById('admin-login-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await tick(30);
  assert(document.getElementById('admin-login-error').textContent.includes('管理员账号或密码错误'), 'wrong admin password shows error');
  assert(document.getElementById('admin-console').classList.contains('hidden'), 'wrong password keeps console hidden');

  document.getElementById('admin-password').value = 'secret';
  document.getElementById('admin-login-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await tick(40);
  assert(!document.getElementById('admin-console').classList.contains('hidden'), 'correct admin login shows console');
  assert(document.getElementById('admin-stats').textContent.includes('当前名册 1 位'), 'admin stats render');
  const avatarImg = document.querySelector('#admin-artists-list .admin-avatar img');
  assert(avatarImg && avatarImg.getAttribute('src') === 'https://example.test/taco.jpg', 'admin artist card shows avatar');
  assert(document.getElementById('admin-artists-list').textContent.includes('Taco'), 'admin artist list renders seed artist');

  document.getElementById('admin-import-input').value = '分享歌手: 菲尼克斯 https://163cn.tv/boii3C3L (@网易云音乐)';
  document.getElementById('admin-import-btn').click();
  await tick(50);
  assert(document.getElementById('admin-import-message').textContent.includes('已加入名册：菲尼克斯'), 'admin import shows success message');
  assert(document.getElementById('admin-artists-list').textContent.includes('菲尼克斯'), 'admin list refreshes after import');
  assert(document.querySelector('#admin-artists-list .admin-avatar img[src="https://example.test/phoenix.jpg"]'), 'imported artist avatar shows in admin');

  const deleteButton = [...document.querySelectorAll('.admin-delete-btn')].find((button) => button.dataset.name === '菲尼克斯');
  assert(deleteButton, 'imported artist has delete button');
  deleteButton.click();
  await tick(50);
  assert(document.getElementById('admin-import-message').textContent.includes('已从名册移除：菲尼克斯'), 'admin delete shows success message');
  assert(!document.getElementById('admin-artists-list').textContent.includes('菲尼克斯'), 'admin list refreshes after delete');

  document.getElementById('admin-logout-btn').click();
  await tick(30);
  assert(!document.getElementById('admin-login').classList.contains('hidden'), 'admin logout returns to login');
  assert(document.getElementById('admin-console').classList.contains('hidden'), 'admin logout hides console');
  assert(requests.some((req) => req.url === '/api/admin/artists' && req.method === 'POST' && req.body?.input?.includes('163cn.tv')), 'admin import sends pasted share text');
  console.log('[test] 管理台 DOM 登录、头像渲染、分享文本导入、删除与退出通过 ✅');
}

run().catch((error) => {
  console.error('[test] 管理台 DOM 测试失败 ❌', error);
  process.exitCode = 1;
});
