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
let feedbackItems = [{
  id: 3,
  userId: 7,
  nickname: '耳机党',
  category: '建议',
  content: '希望背景音乐可以切换下一首。',
  adminReply: '',
  repliedBy: '',
  repliedAt: null,
  status: 'pending',
  createdAt: Date.now(),
  updatedAt: Date.now(),
}];
let botView = {
  key: 'normal',
  saved: false,
  presets: [
    { key: 'easy', label: '简单', accuracy: 0.45, minMs: 3500, maxMs: 9000, followUpMs: 1400 },
    { key: 'normal', label: '普通', accuracy: 0.65, minMs: 2500, maxMs: 7500, followUpMs: 1000 },
    { key: 'hard', label: '困难', accuracy: 0.85, minMs: 1300, maxMs: 5200, followUpMs: 650 },
  ],
};
let homeBgm = [];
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
  if (target.startsWith('/api/admin/users') && method === 'GET') {
    const users = [{
      id: 7,
      nickname: '耳机党',
      age: 21,
      gender: '女',
      region: '浙江',
      wechat: 'wx_1',
      gamesPlayed: 3,
      wins: 2,
      presence: { online: true, busy: false },
      status: 'online',
    }];
    return json({ ok: true, users, total: users.length });
  }
  if (target.startsWith('/api/admin/feedback') && method === 'GET') {
    return json({ ok: true, feedback: feedbackItems, stats: { pending: feedbackItems.filter((item) => item.status === 'pending').length, replied: feedbackItems.filter((item) => item.status === 'replied').length, total: feedbackItems.length } });
  }
  const replyMatch = target.match(/^\/api\/admin\/feedback\/(\d+)\/reply$/);
  if (replyMatch && method === 'POST') {
    const item = feedbackItems.find((entry) => entry.id === Number(replyMatch[1]));
    if (!item) return json({ ok: false, error: '反馈不存在' }, 404);
    item.adminReply = body?.reply || '';
    item.status = 'replied';
    item.repliedBy = 'admin';
    item.repliedAt = Date.now();
    return json({ ok: true, feedback: item });
  }
  if (target === '/api/admin/settings/bot' && method === 'GET') {
    return json({ ok: true, ...botView });
  }
  if (target === '/api/admin/settings/bot' && method === 'PUT') {
    botView = { ...botView, key: body?.key || 'normal', saved: true };
    return json({ ok: true, ...botView });
  }
  if (target === '/api/admin/home-bgm' && method === 'GET') {
    return json({ ok: true, songs: homeBgm });
  }
  if (target === '/api/admin/home-bgm' && method === 'POST') {
    const song = {
      id: 1,
      neteaseId: '889900',
      name: '首页测试歌曲',
      artistName: '测试歌手',
      album: '测试专辑',
      cover: 'https://example.test/home-cover.jpg',
      duration: 185000,
      enabled: true,
    };
    homeBgm = [...homeBgm, song];
    return json({ ok: true, song, songs: homeBgm }, 201);
  }
  const homeBgmMatch = target.match(/^\/api\/admin\/home-bgm\/(\d+)$/);
  if (homeBgmMatch && method === 'PATCH') {
    const item = homeBgm.find((song) => song.id === Number(homeBgmMatch[1]));
    if (!item) return json({ ok: false, error: '首页音乐不存在' }, 404);
    item.enabled = Boolean(body?.enabled);
    return json({ ok: true, song: item, songs: homeBgm });
  }
  if (homeBgmMatch && method === 'DELETE') {
    const item = homeBgm.find((song) => song.id === Number(homeBgmMatch[1]));
    homeBgm = homeBgm.filter((song) => song.id !== Number(homeBgmMatch[1]));
    return json({ ok: true, song: item, songs: homeBgm });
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

  console.log('admin tabs: users / feedback / bot settings');
  document.querySelector('.admin-tab[data-tab="users"]').click();
  await tick(40);
  assert(!document.getElementById('admin-tab-users').classList.contains('hidden'), 'users tab opens');
  assert(document.getElementById('admin-users-list').textContent.includes('耳机党'), 'users tab lists users');
  assert(document.getElementById('admin-users-list').textContent.includes('在线'), 'users tab shows presence');
  assert(!document.getElementById('admin-users-list').textContent.includes('password'), 'users tab does not show password fields');

  document.querySelector('.admin-tab[data-tab="feedback"]').click();
  await tick(40);
  assert(!document.getElementById('admin-tab-feedback').classList.contains('hidden'), 'feedback tab opens');
  assert(document.getElementById('admin-feedback-list').textContent.includes('希望背景音乐可以切换下一首'), 'feedback tab lists user feedback');
  const replyArea = document.querySelector('#admin-feedback-list textarea');
  replyArea.value = '已收到，会加入下一版。';
  document.querySelector('#admin-feedback-list .btn-primary').click();
  await tick(50);
  assert(feedbackItems[0].status === 'replied' && feedbackItems[0].adminReply === '已收到，会加入下一版。', 'feedback reply posts admin reply');
  assert(document.getElementById('admin-feedback-list').textContent.includes('已回复'), 'feedback list refreshes after reply');

  document.querySelector('.admin-tab[data-tab="settings"]').click();
  await tick(40);
  assert(!document.getElementById('admin-tab-settings').classList.contains('hidden'), 'bot settings tab opens');
  assert(document.querySelectorAll('#admin-bot-presets input[type="radio"]').length === 3, 'bot settings shows three presets');
  const hardRadio = document.querySelector('#admin-bot-presets input[value="hard"]');
  hardRadio.checked = true;
  document.getElementById('admin-bot-save-btn').click();
  await tick(50);
  assert(botView.key === 'hard', 'bot settings save sends selected difficulty');
  assert(document.getElementById('admin-bot-message').textContent.includes('已保存人机难度：困难'), 'bot settings shows save confirmation');

  console.log('admin home bgm tab');
  document.querySelector('.admin-tab[data-tab="home-bgm"]').click();
  await tick(40);
  assert(!document.getElementById('admin-tab-home-bgm').classList.contains('hidden'), 'home BGM tab opens');
  assert(document.getElementById('admin-home-bgm-stats').textContent.includes('共 0 首'), 'home BGM empty stats render');
  document.getElementById('admin-home-bgm-input').value = '分享歌曲《首页测试歌曲》 https://163cn.tv/homebgm (@网易云音乐)';
  document.getElementById('admin-home-bgm-add-btn').click();
  await tick(50);
  assert(homeBgm.length === 1 && homeBgm[0].name === '首页测试歌曲', 'home BGM add sends pasted input and stores song');
  assert(document.getElementById('admin-home-bgm-list').textContent.includes('首页测试歌曲'), 'home BGM list renders added song');
  assert(document.getElementById('admin-home-bgm-list').textContent.includes('已启用'), 'home BGM list shows enabled state');
  const homeToggle = document.querySelector('#admin-home-bgm-list button[data-action="toggle-home-bgm"]');
  homeToggle.click();
  await tick(50);
  assert(homeBgm[0].enabled === false, 'home BGM toggle disables song');
  assert(document.getElementById('admin-home-bgm-list').textContent.includes('已停用'), 'home BGM list shows disabled state');
  document.querySelector('#admin-home-bgm-list button[data-action="delete-home-bgm"]').click();
  await tick(50);
  assert(homeBgm.length === 0, 'home BGM delete removes song');
  assert(document.getElementById('admin-home-bgm-list').textContent.includes('还没有首页音乐'), 'home BGM empty state returns');

  document.querySelector('.admin-tab[data-tab="roster"]').click();
  await tick(20);
  assert(!document.getElementById('admin-tab-roster').classList.contains('hidden'), 'roster tab returns');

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
