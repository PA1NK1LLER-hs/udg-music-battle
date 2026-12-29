'use strict';

const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
const appSource = fs.readFileSync(path.join(root, 'public/app.js'), 'utf8');
const styleSource = fs.readFileSync(path.join(root, 'public/style.css'), 'utf8');

const dom = new JSDOM(html, {
  url: 'http://127.0.0.1:3100/?v=7',
  runScripts: 'outside-only',
  pretendToBeVisual: true,
});
const { window } = dom;
const { document } = window;

function assert(condition, message) {
  if (!condition) throw new Error(`ASSERTION FAILED: ${message}`);
  console.log(`  ok - ${message}`);
}

function tick(ms = 0) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/* ---------- browser API stubs ---------- */

const requests = [];
const shareResponse = {
  ok: true,
  url: 'http://127.0.0.1:3100/',
  qr: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
};

const account = {
  id: 7,
  nickname: '耳机党',
  age: 20,
  gender: '女',
  region: '浙江',
  wechat: 'wx_self_123',
  gamesPlayed: 0,
  wins: 0,
  winRate: 0,
};
let meUser = null;
const socialFriend = {
  id: 8,
  nickname: '夜猫',
  age: 22,
  gender: '男',
  region: '上海',
  gamesPlayed: 4,
  wins: 2,
  winRate: 50,
  presence: { online: true, busy: false },
};
const socialRequester = {
  id: 9,
  nickname: '早八人',
  age: 21,
  gender: '男',
  region: '广东',
  gamesPlayed: 3,
  wins: 1,
  winRate: 33.3,
  presence: { online: false, busy: false },
};
const socialStranger = {
  id: 10,
  nickname: '夜猫粉',
  age: 19,
  gender: '女',
  region: '江苏',
  gamesPlayed: 2,
  wins: 1,
  winRate: 50,
  presence: { online: true, busy: false },
};
let socialFriends = [socialFriend];
let socialIncoming = [{ id: 101, user: socialRequester, createdAt: Date.now() - 3600000 }];
let socialOutgoing = [];
const socialRelationships = { 8: 'friend', 9: 'none', 10: 'none' };

function socialUser(user) {
  return { ...user, relationship: socialRelationships[user.id] || 'none' };
}

function socialStats(user) {
  return {
    gamesPlayed: user.gamesPlayed,
    wins: user.wins,
    winRate: user.winRate,
    bestStreak: 2,
    totalPoints: 148,
  };
}

function socialMatches(user) {
  return [
    {
      opponentName: '夜猫',
      opponentId: 8,
      yourScore: 86,
      opponentScore: 72,
      result: 'win',
      forfeit: false,
      createdAt: Date.now() - 600000,
    },
  ];
}

let artistRoster = [
  {
    id: 1, name: 'Taco', neteaseId: '35169519', source: 'seed',
    avatar: 'https://example.test/taco.jpg', alias: ['Taco别名'], musicSize: 123, albumSize: 9,
  },
  {
    id: 2, name: 'Yaka', neteaseId: '37363766', source: 'seed',
    avatar: '', alias: ['Yaka别名'], musicSize: 45, albumSize: 3,
  },
];
let feedbackItems = [];

function jsonResponse(body, { ok = true, status = 200 } = {}) {
  return { ok, status, json: async () => body };
}

window.fetch = async (url, options = {}) => {
  const target = String(url);
  requests.push({ url: target, options });
  const method = String(options.method || 'GET').toUpperCase();

  if (target === '/api/me') {
    return jsonResponse({ ok: true, user: meUser, region: '浙江', pass: false, presence: { online: 3, matching: 0 } });
  }
  if (target === '/api/verify') {
    return jsonResponse({ ok: true });
  }
  if (target === '/api/enter') {
    const payload = JSON.parse(options.body || '{}');
    const mode = payload.mode || 'auto';
    const isKnown = payload.nickname === account.nickname && payload.password === 'pass1234';
    if (mode === 'login') {
      if (!isKnown) {
        return jsonResponse({ ok: false, error: '账号不存在或密码错误', code: 'AUTH_FAILED' }, { ok: false, status: 409 });
      }
      meUser = { ...account };
      return jsonResponse({ ok: true, created: false, user: meUser });
    }
    if (mode === 'register') {
      if (payload.age === null || payload.age === undefined || payload.age === '') {
        return jsonResponse({ ok: false, error: '请填写年龄', code: 'INVALID_PROFILE' }, { ok: false, status: 400 });
      }
      if (!payload.gender) {
        return jsonResponse({ ok: false, error: '请选择性别', code: 'INVALID_PROFILE' }, { ok: false, status: 400 });
      }
      const user = {
        ...account,
        nickname: payload.nickname,
        age: Number(payload.age),
        gender: payload.gender,
        wechat: payload.wechat || '',
      };
      meUser = user;
      Object.assign(account, user);
      return jsonResponse({ ok: true, created: true, user });
    }
    const isNew = payload.age !== null && payload.age !== undefined && payload.age !== '';
    if (!isKnown && !isNew) {
      return jsonResponse({ ok: false, error: '昵称重复或密码错误', code: 'LOGIN_FAILED' }, { ok: false, status: 409 });
    }
    const user = isNew
      ? {
          ...account,
          age: Number(payload.age),
          gender: payload.gender || account.gender,
          wechat: payload.wechat || '',
        }
      : { ...account };
    meUser = user;
    if (isNew) Object.assign(account, user);
    return jsonResponse({ ok: true, created: isNew, user });
  }
  if (target === '/api/profile' && method === 'GET') {
    if (!meUser) {
      return jsonResponse({ ok: false, error: '请先登录', code: 'UNAUTHENTICATED' }, { ok: false, status: 401 });
    }
    return jsonResponse({
      ok: true,
      user: { ...meUser, presence: { online: true, busy: false } },
      stats: { gamesPlayed: 1, wins: 1, winRate: 100, bestStreak: 1, totalPoints: 86 },
      relationship: 'self',
      friendsSince: null,
      recentMatches: [
        {
          opponentName: '夜猫',
          opponentId: 8,
          yourScore: 86,
          opponentScore: 72,
          result: 'win',
          forfeit: false,
          createdAt: Date.now() - 600000,
        },
      ],
    });
  }
  if (target === '/api/profile' && method === 'PATCH') {
    const payload = JSON.parse(options.body || '{}');
    meUser = {
      ...(meUser || account),
      nickname: payload.nickname || meUser.nickname,
      age: Number(payload.age),
      gender: payload.gender,
      wechat: payload.wechat || '',
    };
    Object.assign(account, meUser);
    return jsonResponse({ ok: true, user: meUser });
  }
  if (target === '/api/friends') {
    return jsonResponse({
      ok: true,
      friends: socialFriends,
      incoming: socialIncoming,
      outgoing: socialOutgoing,
      counts: {
        friends: socialFriends.length,
        online: socialFriends.filter((friend) => friend.presence?.online).length,
        incoming: socialIncoming.length,
      },
    });
  }
  if (target.startsWith('/api/users/search?')) {
    const query = decodeURIComponent(target.slice(target.indexOf('q=') + 2));
    const all = [...new Map([...socialFriends, socialRequester, socialStranger].map((user) => [user.id, user])).values()];
    const results = all
      .filter((user) => user.nickname.includes(query))
      .map((user) => socialUser(user));
    return jsonResponse({ ok: true, query, results });
  }
  const userProfileMatch = target.match(/^\/api\/users\/(\d+)$/);
  if (userProfileMatch) {
    const id = Number(userProfileMatch[1]);
    const user = [...new Map([...socialFriends, socialRequester, socialStranger].map((item) => [item.id, item])).values()]
      .find((item) => item.id === id);
    if (!user) {
      return jsonResponse({ ok: false, error: '用户不存在', code: 'USER_NOT_FOUND' }, { ok: false, status: 404 });
    }
    const relationship = socialRelationships[id] || 'none';
    return jsonResponse({
      ok: true,
      user: { ...user, relationship },
      stats: socialStats(user),
      relationship,
      friendsSince: relationship === 'friend' ? Date.now() - 3 * 86400000 : null,
      recentMatches: socialMatches(user),
    });
  }
  if (target === '/api/friends/requests' && method === 'POST') {
    const payload = JSON.parse(options.body || '{}');
    const targetId = Number(payload.userId);
    const incoming = socialIncoming.find((request) => Number(request.user?.id) === targetId);
    if (incoming) {
      socialIncoming = socialIncoming.filter((request) => request !== incoming);
      socialFriends = [...socialFriends.filter((friend) => friend.id !== targetId), incoming.user];
      socialRelationships[targetId] = 'friend';
      return jsonResponse({ ok: true, autoAccepted: true, user: incoming.user });
    }
    const targetUser = [socialStranger, socialRequester].find((user) => user.id === targetId);
    if (!targetUser) {
      return jsonResponse({ ok: false, error: '用户不存在', code: 'USER_NOT_FOUND' }, { ok: false, status: 404 });
    }
    socialRelationships[targetId] = 'outgoing';
    return jsonResponse({ ok: true, autoAccepted: false, user: targetUser });
  }
  const friendRequestMatch = target.match(/^\/api\/friends\/requests\/(\d+)\/(accept|decline)$/);
  if (friendRequestMatch && method === 'POST') {
    const request = socialIncoming.find((item) => Number(item.id) === Number(friendRequestMatch[1]));
    if (!request) {
      return jsonResponse({ ok: false, error: '申请不存在', code: 'REQUEST_NOT_FOUND' }, { ok: false, status: 404 });
    }
    socialIncoming = socialIncoming.filter((item) => item !== request);
    if (friendRequestMatch[2] === 'accept') {
      socialFriends = [...socialFriends.filter((friend) => friend.id !== request.user.id), request.user];
      socialRelationships[request.user.id] = 'friend';
      return jsonResponse({ ok: true, user: request.user });
    }
    return jsonResponse({ ok: true });
  }
  if (target === '/api/leaderboard') {
    return jsonResponse({
      ok: true,
      minGames: 1,
      sampleWeight: 2,
      currentUser: meUser?.nickname || null,
      leaderboard: [
        { rank: 1, nickname: '耳机党', age: 21, gender: '女', region: '浙江', gamesPlayed: 1, wins: 1, winRate: 100, rankScore: 33.3 },
        { rank: 2, nickname: '夜猫', age: 22, gender: '男', region: '上海', gamesPlayed: 1, wins: 0, winRate: 0, rankScore: 0 },
      ],
    });
  }
  if (target === '/api/logout') {
    meUser = null;
    return jsonResponse({ ok: true });
  }
  if (target === '/api/artists') {
    return jsonResponse({
      ok: true,
      artists: artistRoster,
      stats: {
        total: artistRoster.length,
        seed: artistRoster.filter((artist) => artist.source === 'seed').length,
        user: artistRoster.filter((artist) => artist.source === 'user').length,
      },
    });
  }
  if (target === '/api/bgm') {
    return jsonResponse({ ok: true, songs: [] });
  }
  if (target === '/api/home-bgm') {
    return jsonResponse({ ok: true, songs: [], startIndex: 0 });
  }
  if (target === '/api/feedback/mine' && method === 'GET') {
    return jsonResponse({ ok: true, feedback: [...feedbackItems] });
  }
  if (target === '/api/feedback' && method === 'POST') {
    const payload = JSON.parse(options.body || '{}');
    const item = {
      id: feedbackItems.length + 1,
      userId: Number(meUser?.id) || 7,
      nickname: meUser?.nickname || '耳机党',
      category: payload.category || '问题',
      content: payload.content || '',
      adminReply: '',
      repliedBy: '',
      repliedAt: null,
      status: 'pending',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    feedbackItems.unshift(item);
    return jsonResponse({ ok: true, feedback: item }, { status: 201 });
  }
  const feedbackDeleteMatch = target.match(/^\/api\/feedback\/(\d+)$/);
  if (feedbackDeleteMatch && method === 'DELETE') {
    feedbackItems = feedbackItems.filter((item) => Number(item.id) !== Number(feedbackDeleteMatch[1]));
    return jsonResponse({ ok: true, feedback: { id: Number(feedbackDeleteMatch[1]) } });
  }
  const artistSongsMatch = target.match(/^\/api\/artists\/(\d+)\/songs$/);
  if (artistSongsMatch) {
    return jsonResponse({
      ok: true,
      source: 'local',
      songs: [{ id: '9001', name: '测试歌曲', artistName: 'Taco', album: '测试专辑', duration: 180000 }],
    });
  }
  if (target.startsWith('/api/music/url/')) {
    return jsonResponse({ ok: true, url: 'https://example.test/music.mp3' });
  }
  if (target === '/api/share') {
    return jsonResponse(shareResponse);
  }
  throw new Error(`unexpected fetch: ${method} ${target}`);
};

class MockWebSocket {
  static instances = [];
  static sent = [];

  constructor(url) {
    this.url = url;
    this.readyState = 0;
    this.listeners = new Map();
    MockWebSocket.instances.push(this);
    setTimeout(() => {
      this.readyState = 1;
      this.emit('open', {});
    }, 0);
  }

  addEventListener(type, listener) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(listener);
  }

  emit(type, event) {
    for (const listener of this.listeners.get(type) || []) listener(event);
  }

  send(data) {
    MockWebSocket.sent.push(JSON.parse(data));
  }

  close() {
    this.readyState = 3;
    this.emit('close', {});
  }

  serverSend(message) {
    this.emit('message', { data: JSON.stringify(message) });
  }
}
window.WebSocket = MockWebSocket;

const canvasCalls = [];
function makeContext() {
  return new Proxy({}, {
    get(target, prop) {
      if (prop in target) return target[prop];
      if (prop === 'measureText') return (text) => ({ width: String(text).length * 20 });
      return (...args) => { canvasCalls.push(String(prop)); };
    },
    set(target, prop, value) { target[prop] = value; return true; },
  });
}
window.HTMLCanvasElement.prototype.getContext = function getContext() { return makeContext(); };
window.HTMLCanvasElement.prototype.toBlob = function toBlob(callback) {
  callback(new window.Blob(['mock-png'], { type: 'image/png' }));
};

class MockImage {
  set src(value) {
    this._src = value;
    setTimeout(() => { if (typeof this.onload === 'function') this.onload(); }, 0);
  }
  get src() { return this._src; }
}
window.Image = MockImage;

class MockAudio {
  static instances = [];
  static playCalls = [];
  static rejectPlay = false;
  constructor() {
    this.readyState = 0;
    this.preload = '';
    this._src = '';
    this.currentTime = 0;
    MockAudio.instances.push(this);
  }
  set src(value) { this._src = value; }
  get src() { return this._src; }
  removeAttribute() {}
  load() {}
  pause() {}
  play() {
    MockAudio.playCalls.push({ src: this._src, audio: this });
    if (MockAudio.rejectPlay) {
      return Promise.reject(Object.assign(new Error('autoplay blocked'), { name: 'NotAllowedError' }));
    }
    return Promise.resolve().then(() => {
      if (typeof this.onplaying === 'function') this.onplaying();
    });
  }
}
window.Audio = MockAudio;

let blobSeq = 0;
window.URL.createObjectURL = () => `blob:mock-${++blobSeq}`;
window.URL.revokeObjectURL = () => {};

const clipboard = { text: '', calls: 0 };
Object.defineProperty(window.navigator, 'clipboard', {
  configurable: true,
  value: {
    writeText: async (text) => {
      clipboard.text = text;
      clipboard.calls += 1;
    },
  },
});

const downloads = [];
window.HTMLAnchorElement.prototype.click = function click() {
  downloads.push({ download: this.download, href: this.href });
};

/* ---------- load app.js ---------- */

const altcha = document.getElementById('altcha');
altcha.verify = () => {};
altcha.reset = () => {};

window.eval(appSource);

(async () => {
  await tick(30);
  console.log('DOM / new entry fields');
  assert(document.getElementById('password'), 'password input exists');
  assert(document.getElementById('gender'), 'gender select exists');
  assert(document.getElementById('region-value'), 'region display exists');
  assert(document.getElementById('you-wechat') && document.getElementById('opp-wechat'), 'game inline WeChat elements exist');
  assert(document.getElementById('result-share-btn') && document.getElementById('share-btn'), 'result/footer share buttons exist');
  assert(document.getElementById('share-modal') && document.getElementById('share-save-btn'), 'share modal exists');
  assert(
    document.getElementById('leaderboard-modal') && document.getElementById('screen-profile') && !document.getElementById('profile-modal'),
    'leaderboard modal and standalone profile page exist without the old profile modal'
  );
  assert(document.title === 'UDGLINK', 'page title uses UDGLINK brand');
  assert(document.querySelector('.brand-mark')?.textContent === 'UDGLINK', 'top brand is UDGLINK');
  assert(document.querySelector('.footer-brand')?.textContent.includes('UDGLINK'), 'footer uses UDGLINK brand');
  assert(!document.querySelector('.hero'), 'large hero headline and art are removed');
  assert(!document.querySelector('.hero-art'), 'hero image is removed');
  const navLabels = Array.from(document.querySelectorAll('.entry-nav-btn')).map((btn) => btn.textContent.trim());
  assert(navLabels.join('|') === '排行榜|音乐人名册|好友|问题反馈', 'entry page has four compact nav items');
  assert(!document.getElementById('feedback-btn').classList.contains('hidden'), 'feedback nav item stays visible when logged out');
  assert(document.getElementById('bgm-player') && !document.getElementById('bgm-player').classList.contains('hidden'), 'empty BGM list keeps the home music player visible as a placeholder');
  assert(document.getElementById('bgm-player').classList.contains('is-empty'), 'empty BGM list shows the placeholder state');
  assert(document.getElementById('start-btn').disabled, 'start button disabled before captcha');
  assert(!document.getElementById('profile-form').classList.contains('hidden'), 'logged-out entry shows auth form');
  assert(document.getElementById('logged-panel').classList.contains('hidden'), 'logged-out entry hides account panel');
  assert(document.getElementById('region-value').textContent === '浙江', 'boot reads IP region');
  assert(document.getElementById('online-count').textContent === '在线 13', 'boot shows real online count + 10');
  assert(document.getElementById('tab-login').classList.contains('is-active'), 'login tab active by default');
  assert(document.getElementById('register-fields').classList.contains('hidden'), 'login tab hides register-only fields');
  assert(!document.getElementById('login-hint').classList.contains('hidden'), 'login hint visible by default');
  assert(document.getElementById('register-hint').classList.contains('hidden'), 'register hint hidden by default');
  assert(document.getElementById('start-btn-label').textContent === '登录', 'submit button starts as login');
  document.getElementById('feedback-btn').click();
  assert(document.getElementById('screen-feedback').classList.contains('hidden'), 'logged-out feedback nav does not open the feedback page');
  assert(document.getElementById('toast').textContent.includes('请先登录'), 'logged-out feedback nav prompts login');

  console.log('captcha verification');
  altcha.dispatchEvent(new window.CustomEvent('verified', { detail: { payload: 'mock-altcha-payload' } }));
  await tick(10);
  assert(requests.some((r) => r.url === '/api/verify'), 'verified event posts to /api/verify');
  assert(!document.getElementById('start-btn').disabled, 'verified enables login/register button');
  assert(MockWebSocket.instances.length === 0, 'guest does not open WebSocket');

  console.log('register tab + entry validation + registration');
  const form = document.getElementById('profile-form');
  const nickname = document.getElementById('nickname');
  const password = document.getElementById('password');
  const age = document.getElementById('age');
  const gender = document.getElementById('gender');
  const wechat = document.getElementById('wechat');

  document.getElementById('tab-register').click();
  assert(document.getElementById('tab-register').classList.contains('is-active'), 'register tab becomes active');
  assert(!document.getElementById('tab-login').classList.contains('is-active'), 'login tab becomes inactive');
  assert(!document.getElementById('register-fields').classList.contains('hidden'), 'register tab shows all fields');
  assert(document.getElementById('login-hint').classList.contains('hidden'), 'register tab hides login hint');
  assert(!document.getElementById('register-hint').classList.contains('hidden'), 'register tab shows register hint');
  assert(document.getElementById('start-btn-label').textContent === '注册并登录', 'submit button says register and login');
  assert(password.getAttribute('autocomplete') === 'new-password', 'register tab switches password autocomplete');

  nickname.value = '耳机党';
  password.value = '12';
  form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await tick(5);
  assert(document.getElementById('form-error').textContent.includes('密码长度'), 'short password rejected client-side');
  assert(!requests.some((r) => r.url === '/api/enter'), 'invalid password does not call /api/enter');

  password.value = 'pass1234';
  age.value = '';
  gender.value = '';
  wechat.value = 'wx_self_123';
  form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await tick(5);
  assert(document.getElementById('form-error').textContent.includes('请填写年龄'), 'register requires age client-side');
  assert(!requests.some((r) => r.url === '/api/enter'), 'register missing age does not call /api/enter');

  age.value = '20';
  gender.value = '女';
  form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await tick(15);
  assert(requests.some((r) => r.url === '/api/enter'), 'register submits to /api/enter');
  const registerRequest = requests.find((r) => r.url === '/api/enter');
  const registerPayload = JSON.parse(registerRequest.options.body);
  assert(registerPayload.mode === 'register', 'register request carries mode=register');
  assert(registerPayload.nickname === '耳机党' && registerPayload.password === 'pass1234', 'register sends nickname + password');
  assert(registerPayload.age === 20 && registerPayload.gender === '女' && registerPayload.wechat === 'wx_self_123', 'register sends full profile');
  assert(meUser && meUser.nickname === '耳机党', 'register logs the new account in immediately');
  assert(!document.getElementById('logged-panel').classList.contains('hidden'), 'logged-in entry shows account panel');
  assert(document.getElementById('profile-form').classList.contains('hidden'), 'logged-in entry hides auth form');
  assert(document.getElementById('logged-meta').textContent.includes('已填写微信号'), 'logged panel shows wechat state');
  assert(document.getElementById('logged-region').textContent === '浙江', 'logged panel shows region');
  await tick(10);
  assert(MockWebSocket.instances.length === 1, 'register + immediate login opens one WebSocket');
  const ws = MockWebSocket.instances[0];
  ws.serverSend({ type: 'presence', payload: { online: 5, matching: 0 } });
  await tick(5);
  assert(document.getElementById('online-count').textContent === '在线 15', 'presence message updates online count + 10');

  console.log('matching + queue');
  assert(!document.getElementById('match-btn').disabled, 'verified logged-in user can match');
  document.getElementById('match-btn').click();
  await tick(10);
  const join = MockWebSocket.sent.find((m) => m.type === 'queue:join');
  assert(join, 'match button sends queue:join');
  assert(Object.keys(join.payload).length === 0, 'queue:join uses server-side account profile');
  assert(document.body.dataset.screen === 'queue', 'screen switches to queue');
  assert(document.getElementById('queue-meta').textContent.includes('20 岁 · 女'), 'queue shows age/gender');
  assert(document.getElementById('queue-meta').textContent.includes('已填写微信号'), 'queue shows wechat state');
  ws.serverSend({ type: 'queue:waiting', payload: { count: 1, botAfterMs: 10000 } });
  await tick(5);
  assert(
    document.getElementById('queue-hint').textContent.includes('正在寻找对手') &&
      !/临时对手|10 秒/.test(document.getElementById('queue-hint').textContent),
    'queue hint does not expose a bot fallback delay'
  );

  console.log('match:found + layout');
  ws.serverSend({
    type: 'match:found',
    payload: {
      total: 10,
      opponentId: 10,
      opponentIsBot: false,
      opponent: { nickname: '夜猫', age: 22, gender: '男', region: '上海', wechat: 'wx_opp_456' },
    },
  });
  await tick(5);
  assert(document.body.dataset.screen === 'game', 'screen switches to game');
  assert(document.getElementById('opp-name').textContent === '夜猫', 'opponent name on left');
  assert(document.getElementById('you-name').textContent === '耳机党', 'self name on right');
  assert(document.getElementById('you-meta').textContent === '20 岁 · 女 · 浙江', 'self meta includes region');
  assert(document.getElementById('opp-meta').textContent === '22 岁 · 男 · 上海', 'opponent meta includes region');
  assert(document.getElementById('you-wechat').textContent === 'wx_self_123', 'game shows own WeChat');
  assert(document.getElementById('opp-wechat').textContent === 'wx_opp_456', 'game shows opponent WeChat');
  assert(!document.getElementById('you-wechat-line').classList.contains('hidden'), 'filled own WeChat line visible');
  assert(!document.getElementById('opp-wechat-line').classList.contains('hidden'), 'filled opponent WeChat line visible');
  const youWechatLine = document.getElementById('you-wechat-line');
  const oppWechatLine = document.getElementById('opp-wechat-line');
  assert(youWechatLine.tagName === 'BUTTON' && oppWechatLine.tagName === 'BUTTON', 'WeChat lines are tappable buttons');
  assert(
    youWechatLine.previousElementSibling?.id === 'you-meta' && oppWechatLine.previousElementSibling?.id === 'opp-meta',
    'WeChat line sits directly below age/gender/region'
  );
  assert(!youWechatLine.disabled && !oppWechatLine.disabled, 'filled WeChat lines are clickable');
  youWechatLine.click();
  await tick(5);
  assert(clipboard.text === 'wx_self_123', 'tapping own WeChat copies only the ID');
  assert(document.getElementById('toast').textContent.includes('微信号已复制'), 'own WeChat copy shows confirmation');
  oppWechatLine.click();
  await tick(5);
  assert(clipboard.text === 'wx_opp_456', 'tapping opponent WeChat copies only the ID');
  assert(document.getElementById('toast').textContent.includes('微信号已复制'), 'opponent WeChat copy shows confirmation');

  console.log('mobile audio preparation fallback');
  assert(MockAudio.instances.length === 1, 'only one Audio element is created for the whole session');
  assert(MockAudio.playCalls[0]?.src.startsWith('data:audio/wav'), 'start matching unlocks the Audio with a silent WAV in the click gesture');
  // 模拟解锁后仍被系统拦截：应保留手动播放兜底。
  MockAudio.rejectPlay = true;
  ws.serverSend({
    type: 'question:prepare',
    payload: {
      index: 0,
      attempt: 1,
      total: 10,
      audio: 'https://example.test/audio/mobile-test.mp3',
      clipStart: 8,
      clipSeconds: 10,
      waitMs: 1000,
    },
  });
  await tick(300);
  assert(
    MockWebSocket.sent.some((m) => m.type === 'question:ready' && m.payload.index === 0 && m.payload.attempt === 1),
    'mobile client sends ready even when preload never reaches readyState 3'
  );

  console.log('immediate reveal after both answered');
  ws.serverSend({
    type: 'question:start',
    payload: {
      index: 0,
      total: 10,
      options: [
        { id: 'o1', text: '晴天', artistName: '周杰伦' },
        { id: 'o2', text: '稻香', artistName: '周杰伦' },
      ],
      startAt: Date.now() + 100,
      durationMs: 10000,
    },
  });
  await tick(350);
  assert(!document.getElementById('play-btn').classList.contains('hidden'), 'blocked autoplay shows the manual play button');
  MockAudio.rejectPlay = false;
  document.getElementById('play-btn').click();
  await tick(5);
  assert(document.getElementById('play-btn').classList.contains('hidden'), 'manual play button starts playback after a real click');
  const firstOption = document.querySelector('#options button.option[data-option-id="o1"]');
  assert(firstOption && !firstOption.disabled, 'options are enabled after the start delay');
  firstOption.click();
  await tick(5);
  assert(MockWebSocket.sent.some((m) => m.type === 'answer' && m.payload.optionId === 'o1'), 'clicking an option sends answer');
  ws.serverSend({ type: 'answer:ack', payload: { index: 0 } });
  ws.serverSend({
    type: 'answer:result',
    payload: { index: 0, optionId: 'o1', correct: false, delta: 0, yourScore: 0, waitingForOpponent: true },
  });
  await tick(5);
  assert(document.getElementById('reveal-overlay').classList.contains('hidden'), 'answer is not revealed before both players respond');
  assert(document.getElementById('answer-status').textContent.includes('答错'), 'wrong answer gets immediate personal feedback');
  assert(firstOption.classList.contains('wrong') && !firstOption.classList.contains('selected'), 'wrong chosen option is marked immediately');
  assert(firstOption.disabled, 'chosen option stays locked while waiting for the opponent');
  ws.serverSend({
    type: 'question:complete',
    payload: {
      index: 0,
      total: 10,
      correctOptionId: 'o2',
      correctText: '稻香',
      song: { name: '稻香', artistName: '周杰伦' },
      yourChoice: 'o1',
      opponentChoice: 'o2',
      yourDelta: 0,
      opponentDelta: 10,
      yourScore: 0,
      opponentScore: 10,
      youCorrect: false,
      opponentCorrect: true,
      timedOut: false,
    },
  });
  await tick(5);
  assert(!document.getElementById('reveal-overlay').classList.contains('hidden'), 'question:complete reveals immediately');
  assert(document.getElementById('reveal-song').textContent === '稻香', 'reveal shows correct song');
  assert(document.querySelector('#options button.option[data-option-id="o2"]').classList.contains('correct'), 'reveal marks correct option');
  assert(document.getElementById('answer-status').textContent.includes('没答对'), 'reveal shows personal correctness');

  console.log('audio reuse across questions');
  ws.serverSend({
    type: 'question:prepare',
    payload: {
      index: 1,
      attempt: 1,
      total: 10,
      audio: 'https://example.test/audio/second-test.mp3',
      clipStart: 8,
      clipSeconds: 10,
      waitMs: 1000,
    },
  });
  await tick(5);
  assert(MockAudio.instances.length === 1, 'second question reuses the unlocked Audio element instead of creating a new one');
  ws.serverSend({
    type: 'question:start',
    payload: {
      index: 1,
      total: 10,
      options: [
        { id: 'o3', text: '夜曲', artistName: '周杰伦' },
        { id: 'o4', text: '七里香', artistName: '周杰伦' },
      ],
      startAt: Date.now() + 100,
      durationMs: 10000,
    },
  });
  await tick(350);
  assert(document.getElementById('play-btn').classList.contains('hidden'), 'after one real click, later questions autoplay without another tap');
  const lastPlay = MockAudio.playCalls[MockAudio.playCalls.length - 1];
  assert(lastPlay?.src === 'https://example.test/audio/second-test.mp3', 'later question plays the new clip on the same Audio element');

  console.log('game:end + result');
  meUser = { ...meUser, gamesPlayed: 1, wins: 1, winRate: 100 };
  ws.serverSend({
    type: 'game:end',
    payload: {
      yourScore: 86,
      opponentScore: 72,
      winner: 'you',
      total: 10,
      opponentId: 10,
      opponentIsBot: false,
      postgame: true,
      chatAvailable: true,
      rematchAvailable: true,
      round: 1,
      rematchTtlMs: 30000,
      summary: [
        { index: 1, song: { name: '晴天', artistName: '周杰伦' }, yourDelta: 10, opponentDelta: 6, youCorrect: true, opponentCorrect: true },
        { index: 2, song: { name: '稻香', artistName: '周杰伦' }, yourDelta: 0, opponentDelta: 10, youCorrect: false, opponentCorrect: true },
      ],
    },
  });
  await tick(20);
  assert(document.body.dataset.screen === 'game', 'result overlay keeps the game screen mounted');
  assert(!document.getElementById('result-overlay').classList.contains('hidden'), 'result overlay opens over the game');
  assert(document.getElementById('result-you-name').textContent === '耳机党', 'result shows own name');
  assert(document.getElementById('result-opp-name').textContent === '夜猫', 'result shows opponent name');
  assert(document.getElementById('result-you-score').textContent === '86', 'result shows own score');
  assert(document.getElementById('result-opp-score').textContent === '72', 'result shows opponent score');
  assert(document.getElementById('result-you-wechat').textContent === 'wx_self_123', 'result shows own WeChat');
  assert(document.getElementById('result-wechat').textContent === 'wx_opp_456', 'result shows opponent WeChat');
  assert(!document.getElementById('result-you-wechat-line').classList.contains('hidden'), 'result own WeChat line visible');
  assert(!document.getElementById('result-wechat-line').classList.contains('hidden'), 'result opponent WeChat line visible');
  assert(!document.getElementById('result-chat-btn').classList.contains('hidden'), 'postgame result offers a button to continue chatting');
  assert(!document.getElementById('chat-input').disabled && !document.getElementById('chat-submit-btn').disabled, 'postgame chat is enabled for a human opponent');
  assert(document.getElementById('show-result-btn').classList.contains('hidden'), 'view-result shortcut is hidden while the overlay is open');

  console.log('in-game opponent friend popover');
  document.getElementById('opp-avatar-btn').click();
  await tick(30);
  assert(!document.getElementById('opp-friend-popover').classList.contains('hidden'), 'tapping opponent avatar opens the friend popover');
  assert(requests.some((r) => r.url === '/api/users/10'), 'opening the popover reads the opponent relationship');
  assert(document.getElementById('opp-friend-action-btn').textContent === '添加好友', 'non-friend opponent shows an add-friend action');
  document.getElementById('opp-friend-action-btn').click();
  await tick(30);
  const popoverFriendRequest = [...requests].reverse().find((r) => r.url === '/api/friends/requests');
  assert(popoverFriendRequest && JSON.parse(popoverFriendRequest.options.body).userId === 10, 'in-game add friend posts the opponent userId');
  assert(document.getElementById('opp-friend-action-btn').textContent === '等待验证' && document.getElementById('opp-friend-action-btn').disabled, 'sent in-game request shows waiting state');
  socialRelationships[10] = 'none';
  document.getElementById('opp-friend-close-btn').click();
  assert(document.getElementById('opp-friend-popover').classList.contains('hidden'), 'closing the popover hides it');

  console.log('postgame chat + rematch');
  document.getElementById('result-chat-btn').click();
  assert(document.getElementById('result-overlay').classList.contains('hidden'), 'go-chat hides the result overlay');
  assert(!document.getElementById('show-result-btn').classList.contains('hidden'), 'go-chat shows the view-result shortcut');
  assert(!document.getElementById('chat-input').disabled, 'chat input stays enabled after hiding the result');
  const postgameChatInput = document.getElementById('chat-input');
  postgameChatInput.value = 'GG';
  document.getElementById('chat-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await tick(5);
  assert(MockWebSocket.sent.some((m) => m.type === 'chat:send' && m.payload.text === 'GG'), 'postgame chat uses the normal chat:send event');
  document.getElementById('show-result-btn').click();
  assert(!document.getElementById('result-overlay').classList.contains('hidden'), 'view-result reopens the result overlay');

  document.getElementById('again-btn').click();
  await tick(5);
  assert(MockWebSocket.sent.some((m) => m.type === 'rematch:invite'), 'again button invites the same opponent in a postgame room');
  assert(!document.getElementById('rematch-banner').classList.contains('hidden'), 'rematch banner appears after inviting');
  ws.serverSend({ type: 'rematch:sent', payload: { expiresAt: Date.now() + 30000 } });
  await tick(5);
  assert(document.getElementById('again-btn').textContent === '等待对方接受…' && document.getElementById('again-btn').disabled, 'sent rematch invite waits for the opponent');
  assert(!document.getElementById('rematch-cancel-btn').classList.contains('hidden'), 'sent rematch invite can be cancelled');
  document.getElementById('rematch-cancel-btn').click();
  await tick(5);
  assert(MockWebSocket.sent.some((m) => m.type === 'rematch:cancel'), 'cancel button sends rematch:cancel');
  ws.serverSend({ type: 'rematch:cancelled', payload: {} });
  await tick(5);
  assert(document.getElementById('rematch-banner').classList.contains('hidden'), 'cancelled invite hides the banner');
  assert(document.getElementById('again-btn').textContent === '再来一局' && !document.getElementById('again-btn').disabled, 'cancelled invite restores the again button');

  ws.serverSend({ type: 'rematch:invited', payload: { fromId: 10, expiresAt: Date.now() + 30000 } });
  await tick(5);
  assert(!document.getElementById('rematch-accept-btn').classList.contains('hidden') && !document.getElementById('rematch-decline-btn').classList.contains('hidden'), 'incoming rematch invite shows accept and decline');
  assert(document.getElementById('again-btn').textContent === '接受再战', 'again button also offers accepting an incoming rematch');
  document.getElementById('rematch-decline-btn').click();
  await tick(5);
  const declineRematch = MockWebSocket.sent.filter((m) => m.type === 'rematch:respond').at(-1);
  assert(declineRematch && declineRematch.payload.accept === false, 'decline rematch sends accept:false');
  ws.serverSend({ type: 'rematch:declined', payload: {} });
  await tick(5);
  assert(document.getElementById('rematch-banner').classList.contains('hidden'), 'declined rematch hides the banner');
  assert(document.getElementById('toast').textContent.includes('已拒绝再战邀请'), 'declining rematch shows confirmation');

  ws.serverSend({ type: 'rematch:invited', payload: { fromId: 10, expiresAt: Date.now() + 30000 } });
  await tick(5);
  document.getElementById('rematch-accept-btn').click();
  await tick(5);
  const acceptRematch = MockWebSocket.sent.filter((m) => m.type === 'rematch:respond').at(-1);
  assert(acceptRematch && acceptRematch.payload.accept === true, 'accept rematch sends accept:true');
  ws.serverSend({ type: 'rematch:started', payload: { roomId: 'room-1', round: 2, total: 10 } });
  await tick(5);
  assert(document.body.dataset.screen === 'game' && document.getElementById('result-overlay').classList.contains('hidden'), 'rematch:started returns to the game and hides the result');
  assert(document.getElementById('you-score').textContent === '0' && document.getElementById('opp-score').textContent === '0', 'rematch resets both scores');
  assert(!document.getElementById('chat-input').disabled && document.getElementById('rematch-banner').classList.contains('hidden'), 'rematch re-enables chat and clears the rematch banner');

  ws.serverSend({ type: 'chat:message', payload: { from: 'opponent', text: '这局有印象' } });
  await tick(5);
  ws.serverSend({
    type: 'game:end',
    payload: {
      yourScore: 0,
      opponentScore: 0,
      winner: 'opponent',
      total: 10,
      opponentId: 10,
      opponentIsBot: false,
      postgame: true,
      chatAvailable: false,
      rematchAvailable: false,
      round: 2,
      summary: [],
    },
  });
  await tick(10);
  assert(!document.getElementById('result-overlay').classList.contains('hidden'), 'forfeit game end shows the result overlay');
  assert(!document.getElementById('result-chat-btn').classList.contains('hidden'), 'forfeit result keeps a button to view chat history');
  assert(document.getElementById('result-chat-btn').textContent === '查看聊天记录', 'forfeit result labels the chat button as history');
  assert(document.getElementById('chat-input').disabled, 'forfeit result disables chat input');
  assert(document.getElementById('result-room-hint').textContent.includes('仅可查看聊天记录'), 'forfeit result explains that only chat history remains');
  document.getElementById('result-chat-btn').click();
  await tick(5);
  assert(document.getElementById('result-overlay').classList.contains('hidden'), 'history button hides the result overlay');
  assert(!document.getElementById('show-result-btn').classList.contains('hidden'), 'history view keeps a shortcut back to the result');
  assert(document.getElementById('chat-messages').textContent.includes('这局有印象'), 'chat history stays visible after the opponent leaves');
  assert(document.getElementById('chat-input').disabled, 'chat input stays disabled while viewing history');
  document.getElementById('show-result-btn').click();
  await tick(5);
  assert(!document.getElementById('result-overlay').classList.contains('hidden'), 'view-result reopens the result after forfeit');
  document.getElementById('home-btn').click();
  await tick(10);
  assert(document.body.dataset.screen === 'entry', 'home button leaves the finished game');

  console.log('bot game: local friend button + postgame chat/rematch');
  ws.serverSend({
    type: 'match:found',
    payload: {
      opponent: { nickname: '人机小助手', age: 22, gender: '保密', region: '未知' },
      opponentIsBot: true,
      opponentId: null,
      total: 10,
    },
  });
  await tick(20);
  assert(document.body.dataset.screen === 'game', 'bot match opens the game screen');
  document.getElementById('opp-avatar-btn').click();
  await tick(10);
  assert(document.getElementById('opp-friend-action-btn').textContent === '添加好友', 'bot opponent still offers the same add-friend button');
  const requestsBeforeBotFriend = requests.length;
  document.getElementById('opp-friend-action-btn').click();
  await tick(10);
  assert(document.getElementById('opp-friend-action-btn').textContent === '等待验证' && document.getElementById('opp-friend-action-btn').disabled, 'bot friend click shows local waiting state');
  assert(requests.length === requestsBeforeBotFriend, 'bot friend click does not call the real user API');
  ws.serverSend({
    type: 'game:end',
    payload: {
      yourScore: 60,
      opponentScore: 40,
      winner: 'you',
      total: 10,
      opponentId: null,
      opponentIsBot: true,
      postgame: true,
      chatAvailable: true,
      rematchAvailable: true,
      round: 1,
      summary: [],
    },
  });
  await tick(10);
  assert(!document.getElementById('result-overlay').classList.contains('hidden'), 'bot game end still shows the result overlay');
  assert(!document.getElementById('result-chat-btn').classList.contains('hidden'), 'bot game end keeps postgame chat available');
  assert(!document.getElementById('chat-input').disabled, 'bot game end keeps chat input enabled');
  const botHint = document.getElementById('result-room-hint').textContent;
  assert(botHint.includes('双方都还在房间'), 'bot result uses the same room hint as a human opponent');
  assert(!/临时对手|人机/.test(botHint), 'bot result no longer exposes a bot-specific hint');
  document.getElementById('opp-avatar-btn').click();
  await tick(10);
  assert(document.getElementById('opp-friend-action-btn').textContent === '等待验证' && document.getElementById('opp-friend-action-btn').disabled, 'bot game end keeps the local waiting state in the friend popover');
  document.getElementById('result-chat-btn').click();
  assert(document.getElementById('result-overlay').classList.contains('hidden'), 'bot postgame can open the chat area');
  const botChatInput = document.getElementById('chat-input');
  const chatMessagesBefore = document.getElementById('chat-messages').children.length;
  botChatInput.value = '还在吗';
  document.getElementById('chat-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await tick(10);
  const botChatSend = MockWebSocket.sent.filter((m) => m.type === 'chat:send').at(-1);
  assert(botChatSend && botChatSend.payload.text === '还在吗', 'bot postgame sends chat with the normal chat:send event');
  assert(document.getElementById('chat-messages').children.length === chatMessagesBefore, 'bot postgame does not fabricate a reply');
  ws.serverSend({ type: 'chat:message', payload: { from: 'you', text: '还在吗' } });
  await tick(5);
  assert(document.getElementById('chat-messages').textContent.includes('还在吗'), 'bot postgame renders the echoed own message');
  document.getElementById('show-result-btn').click();
  assert(!document.getElementById('result-overlay').classList.contains('hidden'), 'bot postgame can reopen the result overlay');
  const rematchInvitesBefore = MockWebSocket.sent.filter((m) => m.type === 'rematch:invite').length;
  document.getElementById('again-btn').click();
  await tick(5);
  assert(MockWebSocket.sent.filter((m) => m.type === 'rematch:invite').length === rematchInvitesBefore + 1, 'bot again invites the same opponent during postgame');
  ws.serverSend({ type: 'rematch:sent', payload: { expiresAt: Date.now() + 10000 } });
  await tick(5);
  assert(document.getElementById('again-btn').textContent === '等待对方接受…' && document.getElementById('again-btn').disabled, 'bot rematch invite waits briefly for the automatic reply');
  assert(!document.getElementById('rematch-cancel-btn').classList.contains('hidden'), 'bot rematch invite can still be cancelled');
  ws.serverSend({ type: 'rematch:started', payload: { roomId: 'room-1', round: 2, total: 10 } });
  await tick(5);
  assert(document.body.dataset.screen === 'game' && document.getElementById('result-overlay').classList.contains('hidden'), 'bot rematch starts the next game in the same room');
  assert(document.getElementById('you-score').textContent === '0' && document.getElementById('opp-score').textContent === '0', 'bot rematch resets both scores');
  assert(!document.getElementById('chat-input').disabled && document.getElementById('rematch-banner').classList.contains('hidden'), 'bot rematch re-enables chat and clears the rematch banner');
  ws.serverSend({
    type: 'game:end',
    payload: {
      yourScore: 50,
      opponentScore: 50,
      winner: 'draw',
      total: 10,
      opponentId: null,
      opponentIsBot: true,
      postgame: true,
      chatAvailable: true,
      rematchAvailable: true,
      round: 2,
      summary: [],
    },
  });
  await tick(10);
  assert(!document.getElementById('result-overlay').classList.contains('hidden'), 'second bot game end shows the result overlay');
  document.getElementById('result-chat-btn').click();
  await tick(5);
  assert(document.getElementById('result-overlay').classList.contains('hidden'), 'second bot postgame can switch to chat before the opponent leaves');
  document.getElementById('chat-input').value = '再来一局还在吗';
  document.getElementById('chat-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await tick(5);
  ws.serverSend({ type: 'chat:message', payload: { from: 'you', text: '再来一局还在吗' } });
  await tick(5);
  ws.serverSend({ type: 'postgame:closed', payload: { reason: 'opponent_left', chatAvailable: false, rematchAvailable: false } });
  await tick(10);
  assert(document.getElementById('result-overlay').classList.contains('hidden'), 'bot exit does not reopen the result overlay while the player is viewing chat');
  assert(document.getElementById('chat-input').disabled, 'bot exit disables chat input after the 10-second window');
  assert(!document.getElementById('show-result-btn').classList.contains('hidden'), 'bot exit keeps the result shortcut while chat history remains open');
  assert(document.getElementById('chat-messages').textContent.includes('再来一局还在吗'), 'bot exit keeps the current game chat history visible');
  assert(document.getElementById('chat-messages').textContent.includes('对方已离开，仅可查看聊天记录。'), 'bot exit appends the history-only system message');
  assert(document.getElementById('result-room-hint').textContent.includes('仅可查看聊天记录'), 'bot exit updates the result hint to history-only');
  document.getElementById('show-result-btn').click();
  await tick(5);
  assert(!document.getElementById('result-overlay').classList.contains('hidden'), 'result can be reopened after the bot leaves');
  assert(!document.getElementById('result-chat-btn').classList.contains('hidden') && document.getElementById('result-chat-btn').textContent === '查看聊天记录', 'result keeps the history button after the bot leaves');
  assert(document.getElementById('result-room-hint').textContent.includes('对方已离开，仅可查看聊天记录'), 'bot exit result hint matches the history-only state');
  document.getElementById('result-chat-btn').click();
  await tick(5);
  assert(document.getElementById('result-overlay').classList.contains('hidden') && document.getElementById('chat-messages').textContent.includes('再来一局还在吗'), 'history remains reachable from the reopened result');
  document.getElementById('show-result-btn').click();
  await tick(5);
  document.getElementById('again-btn').click();
  await tick(20);
  assert(document.body.dataset.screen === 'queue', 'bot again re-queues after the bot has left');
  assert(document.getElementById('result-overlay').classList.contains('hidden'), 'bot again hides the result overlay so the queue is usable');
  const botQueueHint = document.getElementById('queue-hint').textContent;
  assert(botQueueHint.includes('正在寻找对手') && !/临时对手|10 秒/.test(botQueueHint), 'bot requeue uses the neutral queue hint');
  document.getElementById('cancel-queue-btn').click();
  ws.serverSend({ type: 'queue:cancelled', payload: {} });
  await tick(10);
  assert(document.body.dataset.screen === 'entry', 'queue cancel returns to entry after bot requeue');

  console.log('postgame idle expiry');
  ws.serverSend({
    type: 'match:found',
    payload: {
      opponent: { nickname: '人机小助手', age: 22, gender: '保密', region: '未知' },
      opponentIsBot: true,
      opponentId: null,
      total: 10,
    },
  });
  await tick(10);
  ws.serverSend({
    type: 'game:end',
    payload: {
      yourScore: 60,
      opponentScore: 40,
      winner: 'you',
      total: 10,
      opponentId: null,
      opponentIsBot: true,
      postgame: true,
      chatAvailable: true,
      rematchAvailable: true,
      round: 1,
      summary: [],
    },
  });
  await tick(10);
  ws.serverSend({ type: 'postgame:expired', payload: { reason: 'idle_timeout' } });
  await tick(10);
  assert(document.body.dataset.screen === 'entry', 'idle expiry returns the last player to the home screen');
  assert(document.getElementById('result-overlay').classList.contains('hidden'), 'idle expiry closes the result overlay');
  assert(document.getElementById('toast').textContent.includes('房间空闲超时'), 'idle expiry explains why the room closed');

  console.log('leaderboard modal');
  document.getElementById('leaderboard-btn').click();
  await tick(20);
  assert(!document.getElementById('leaderboard-modal').classList.contains('hidden'), 'leaderboard modal opens');
  const boardText = document.getElementById('leaderboard-list').textContent;
  assert(boardText.includes('耳机党') && boardText.includes('100%'), 'leaderboard shows player and win rate');
  assert(boardText.includes('1 局'), 'leaderboard shows games played');
  assert(boardText.includes('综合') && boardText.includes('33.3'), 'leaderboard shows composite score and formula note');
  assert(document.getElementById('leaderboard-desc').textContent.includes('局数 +'), 'leaderboard explains sample-size adjusted ranking');
  document.getElementById('leaderboard-close-btn').click();
  assert(document.getElementById('leaderboard-modal').classList.contains('hidden'), 'leaderboard closes');

  console.log('standalone profile page + deferred editor');
  document.getElementById('edit-nickname').blur();
  document.getElementById('edit-profile-btn').click();
  await tick(25);
  assert(window.location.pathname === '/profile', 'profile nav opens /profile route');
  assert(!document.getElementById('screen-profile').classList.contains('hidden'), 'profile is a standalone screen');
  assert(document.getElementById('result-overlay').classList.contains('hidden'), 'result overlay is hidden on profile route');
  assert(document.getElementById('profile-edit-card').classList.contains('hidden'), 'profile editor is closed by default');
  assert(document.activeElement !== document.getElementById('edit-nickname'), 'opening profile does not focus the nickname input');
  assert(document.getElementById('profile-nickname').textContent === '耳机党', 'profile page loads nickname');
  assert(document.getElementById('profile-games').textContent === '1', 'profile page renders real stats');
  assert(document.getElementById('profile-history').textContent.includes('夜猫'), 'profile page renders recent matches');
  document.getElementById('profile-edit-toggle-btn').click();
  assert(!document.getElementById('profile-edit-card').classList.contains('hidden'), 'edit toggle opens the editor');
  assert(document.getElementById('edit-nickname').value === '耳机党', 'profile editor loads nickname');
  document.getElementById('edit-cancel-btn').click();
  assert(document.getElementById('profile-edit-card').classList.contains('hidden'), 'cancel button closes the editor without saving');
  document.getElementById('profile-edit-toggle-btn').click();
  document.getElementById('edit-age').value = '21';
  document.getElementById('edit-gender').value = '女';
  document.getElementById('edit-wechat').value = 'wx_new_789';
  document.getElementById('profile-edit-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await tick(25);
  assert(document.getElementById('profile-edit-card').classList.contains('hidden'), 'profile editor closes after save');
  assert(window.location.pathname === '/profile', 'saving profile keeps the profile page open');
  assert(document.getElementById('profile-meta').textContent.includes('21 岁'), 'profile page refreshes saved age');
  assert(document.getElementById('logged-meta').textContent.includes('21 岁'), 'profile update refreshes account panel');
  assert(document.getElementById('logged-meta').textContent.includes('已填写微信号'), 'profile update refreshes wechat state');
  const profileRequest = requests.find(
    (r) => r.url === '/api/profile' && String(r.options.method || 'GET').toUpperCase() === 'PATCH'
  );
  assert(profileRequest && JSON.parse(profileRequest.options.body).wechat === 'wx_new_789', 'profile PATCH sends new WeChat');
  const profileGets = requests.filter(
    (r) => r.url === '/api/profile' && String(r.options.method || 'GET').toUpperCase() === 'GET'
  );
  assert(profileGets.length >= 2, 'profile page reads profile data again after save');
  document.getElementById('profile-back-btn').click();
  await tick(15);
  assert(window.location.pathname === '/' && document.body.dataset.screen === 'entry', 'profile back button returns to home');

  console.log('feedback page + submit/list/delete');
  document.getElementById('feedback-btn').click();
  await tick(25);
  assert(window.location.pathname === '/feedback', 'feedback nav opens /feedback route');
  assert(!document.getElementById('screen-feedback').classList.contains('hidden'), 'feedback is a standalone screen');
  assert(document.querySelector('.feedback-wechat-note')?.textContent.includes('PA1NK1LLER-'), 'feedback page shows the WeChat feedback hint');
  const feedbackContent = document.getElementById('feedback-content');
  feedbackContent.value = '这是一条测试反馈内容';
  feedbackContent.dispatchEvent(new window.Event('input', { bubbles: true }));
  assert(document.getElementById('feedback-count').textContent === '10 / 1000', 'feedback character counter updates');
  document.getElementById('feedback-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await tick(25);
  assert(feedbackItems.length === 1 && feedbackItems[0].category === '问题', 'feedback form posts to /api/feedback');
  assert(feedbackItems[0].content === '这是一条测试反馈内容', 'feedback content is submitted');
  assert(document.getElementById('feedback-list').textContent.includes('这是一条测试反馈内容'), 'submitted feedback appears in the list');
  assert(document.getElementById('feedback-list').textContent.includes('待处理'), 'new feedback shows pending status');
  assert(document.getElementById('feedback-summary').textContent.includes('共 1 条'), 'feedback summary shows total');
  document.querySelector('.feedback-delete-btn').click();
  await tick(25);
  assert(feedbackItems.length === 0, 'delete removes the feedback');
  assert(document.getElementById('feedback-list').textContent.includes('还没有提交过反馈'), 'empty feedback state returns after delete');
  document.getElementById('feedback-back-btn').click();
  await tick(15);
  assert(window.location.pathname === '/' && document.body.dataset.screen === 'entry', 'feedback back button returns to home');

  console.log('artists page + browse only');
  document.getElementById('artists-btn').click();
  await tick(20);
  assert(window.location.pathname === '/artists', 'artists nav opens /artists route');
  assert(!document.getElementById('screen-artists').classList.contains('hidden'), 'artists page opens as a standalone screen');
  assert(document.getElementById('screen-artists').classList.contains('artists-screen'), 'artists screen uses the roster page layout');
  const mobileArtistGrid = styleSource.match(/@media \(max-width: 640px\)\s*\{[\s\S]*?\.artists-list\s*\{([^}]*)\}/);
  assert(
    mobileArtistGrid && /grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/.test(mobileArtistGrid[1]),
    'mobile artists roster uses a two-column grid'
  );
  assert(document.getElementById('artists-list').textContent.includes('Taco'), 'artists list renders roster');
  assert(!document.getElementById('artist-submit-form'), 'artists modal has no submission form');
  assert(!document.getElementById('artist-name'), 'artists modal has no submission input');
  assert(document.querySelector('#screen-artists .modal-desc')?.textContent.includes('名册由管理员通过网易云分享链接维护'), 'artists page explains admin-maintained roster');
  assert(!document.querySelector('.artists-contact'), 'artists modal has no contact note');
  const rosterAvatar = document.querySelector('#artists-list .artist-avatar img');
  assert(rosterAvatar && rosterAvatar.getAttribute('src') === 'https://example.test/taco.jpg', 'artists list renders artist avatar');
  assert(rosterAvatar && rosterAvatar.getAttribute('alt') === 'Taco 头像', 'artists list sets avatar alt text');
  const rosterFallback = [...document.querySelectorAll('#artists-list .artist-avatar-fallback')].some((node) => node.textContent === 'Y' && !node.hidden);
  assert(rosterFallback, 'artists list falls back to the initial when avatar is absent');
  const artistCards = [...document.querySelectorAll('#artists-list .artist-card')];
  assert(artistCards.length === 2, 'artists list renders one large card per artist');
  const tacoCard = artistCards.find((card) => card.textContent.includes('Taco'));
  assert(tacoCard && tacoCard.querySelector('.artist-card-name')?.textContent === 'Taco', 'artist card shows name');
  assert(tacoCard && tacoCard.querySelector('.artist-card-meta')?.textContent.includes('35169519'), 'artist card shows NetEase ID');
  assert(tacoCard && tacoCard.querySelector('.artist-card-alias')?.textContent.includes('Taco别名'), 'artist card shows alias');
  assert(tacoCard && tacoCard.querySelector('.artist-card-facts')?.textContent.includes('123 首歌曲') && tacoCard.querySelector('.artist-card-facts')?.textContent.includes('9 张专辑'), 'artist card shows song and album counts');
  const tacoLink = tacoCard && tacoCard.querySelector('a.artist-link');
  assert(tacoLink && tacoLink.getAttribute('href') === 'https://music.163.com/#/artist?id=35169519', 'artist card links to the NetEase artist page');
  assert(tacoLink && tacoLink.getAttribute('target') === '_blank' && tacoLink.getAttribute('rel') === 'noopener noreferrer', 'artist page opens safely in a new tab');
  assert(!document.querySelector('#artists-list .artist-link button, #artists-list .artist-remove'), 'user roster has no remove control');
  const songsBtn = tacoCard.querySelector('.artist-songs-btn');
  assert(songsBtn && songsBtn.textContent === '查看歌曲', 'artist card offers a song list toggle');
  songsBtn.click();
  await tick(20);
  const artistSongs = tacoCard.querySelector('.artist-songs');
  assert(artistSongs && !artistSongs.classList.contains('hidden'), 'artist songs expand on click');
  assert(artistSongs.textContent.includes('测试歌曲') && artistSongs.textContent.includes('本站曲库已收录 1 首'), 'artist songs show the local library songs');
  songsBtn.click();
  assert(artistSongs.classList.contains('hidden'), 'artist songs collapse on second click');
  assert(!document.querySelector('.site-footer')?.textContent.includes('PA1NK1LLER'), 'footer has no contact text');
  const artistSearch = document.getElementById('artists-search');
  artistSearch.value = 'Yak';
  artistSearch.dispatchEvent(new window.Event('input', { bubbles: true }));
  assert(document.getElementById('artists-list').textContent.includes('Yaka'), 'artist search filters by name');
  assert(!document.getElementById('artists-list').textContent.includes('Taco'), 'artist search hides non-matching names');
  artistSearch.value = '35169519';
  artistSearch.dispatchEvent(new window.Event('input', { bubbles: true }));
  assert(document.getElementById('artists-list').textContent.includes('Taco'), 'artist search filters by NetEase ID');
  artistSearch.value = 'Yaka别名';
  artistSearch.dispatchEvent(new window.Event('input', { bubbles: true }));
  assert(document.getElementById('artists-list').textContent.includes('Yaka'), 'artist search filters by alias');
  artistSearch.value = '';
  artistSearch.dispatchEvent(new window.Event('input', { bubbles: true }));
  assert(!requests.some((r) => r.url === '/api/artists' && String(r.options.method || 'GET').toUpperCase() === 'POST'), 'artist browsing does not call POST /api/artists');
  document.getElementById('artists-close-btn').click();
  await tick(10);
  assert(document.getElementById('screen-artists').classList.contains('hidden') && window.location.pathname === '/', 'artists page closes back to home');

  console.log('share modal + poster');
  document.getElementById('result-share-btn').click();
  await tick(40);
  const shareRequest = requests.find((r) => r.url === '/api/share');
  assert(shareRequest, 'share button requests /api/share');
  assert(!document.getElementById('share-modal').classList.contains('hidden'), 'share modal opens');
  assert(document.getElementById('share-image').src.startsWith('blob:mock-'), 'share image gets generated poster blob URL');
  assert(!document.getElementById('share-save-btn').disabled, 'save button enabled after poster generated');
  assert(document.getElementById('share-loading').classList.contains('hidden'), 'loading overlay hidden after generation');
  assert(canvasCalls.includes('drawImage'), 'poster draws QR image onto canvas');
  assert(canvasCalls.includes('fillText'), 'poster draws text onto canvas');

  document.getElementById('share-save-btn').click();
  assert(downloads.length === 1, 'save button triggers a download link click');
  assert(downloads[0].download === 'UDGLINK-分享.png', 'home share poster download filename drops the cleared match result');

  document.getElementById('share-close-btn').click();
  assert(document.getElementById('share-modal').classList.contains('hidden'), 'close button hides share modal');

  console.log('logout + re-login with nickname/password');
  document.getElementById('logout-btn').click();
  await tick(20);
  assert(!document.getElementById('profile-form').classList.contains('hidden'), 'logout shows auth form');
  assert(document.getElementById('logged-panel').classList.contains('hidden'), 'logout hides account panel');
  assert(document.getElementById('tab-login').classList.contains('is-active'), 'logout returns to login tab');
  assert(document.getElementById('register-fields').classList.contains('hidden'), 'logout hides register-only fields');
  assert(document.getElementById('start-btn-label').textContent === '登录', 'logout resets submit label to login');
  document.getElementById('artists-btn').click();
  await tick(20);
  assert(window.location.pathname === '/artists', 'logged-out user can open the artists page');
  assert(document.getElementById('artists-list').textContent.includes('Taco'), 'logged-out user can still browse artists');
  assert(!document.getElementById('artist-submit-form'), 'logged-out user sees no artist submission form');
  document.getElementById('artists-close-btn').click();
  await tick(10);
  nickname.value = '耳机党';
  password.value = 'wrong-pass';
  age.value = '';
  gender.value = '';
  wechat.value = '';
  form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await tick(15);
  assert(document.getElementById('form-error').textContent.includes('账号不存在或密码错误'), 'login shows server error for wrong password');
  assert(document.getElementById('logged-panel').classList.contains('hidden'), 'wrong password keeps user logged out');
  password.value = 'pass1234';
  form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await tick(30);
  const loginRequests = requests.filter((r) => r.url === '/api/enter');
  const loginPayload = JSON.parse(loginRequests[loginRequests.length - 1].options.body);
  assert(loginPayload.mode === 'login', 'login request carries mode=login');
  assert(loginPayload.nickname === '耳机党' && loginPayload.password === 'pass1234', 'login sends only nickname + password');
  assert(!Object.prototype.hasOwnProperty.call(loginPayload, 'age') && !Object.prototype.hasOwnProperty.call(loginPayload, 'gender') && !Object.prototype.hasOwnProperty.call(loginPayload, 'wechat'), 'login payload omits register-only fields');
  assert(!document.getElementById('logged-panel').classList.contains('hidden'), 're-login with nickname/password succeeds');
  assert(document.getElementById('logged-meta').textContent.includes('21 岁'), 're-login keeps saved age');

  console.log('friends page: list, requests, search, stats, invitations');
  document.getElementById('friends-btn').click();
  await tick(35);
  assert(window.location.pathname === '/friends' && document.body.dataset.screen === 'friends', 'friends nav opens the friends page');
  assert(document.getElementById('friends-list').textContent.includes('夜猫'), 'friends list renders friends');
  assert(document.getElementById('friends-list').textContent.includes('在线'), 'friends list shows presence');
  assert(document.getElementById('friends-count').textContent === '1', 'friends count starts at one');
  assert(document.getElementById('friend-online-count').textContent === '1', 'online friend count is shown');
  assert(document.getElementById('requests-badge').textContent === '1', 'incoming request badge is shown');

  document.querySelector('[data-friends-tab="requests"]').click();
  assert(!document.getElementById('friends-panel-requests').classList.contains('hidden'), 'requests tab opens');
  assert(document.getElementById('friend-request-list').textContent.includes('早八人'), 'incoming request renders requester');
  const acceptButton = [...document.querySelectorAll('#friend-request-list button')].find((button) => button.textContent === '同意');
  assert(acceptButton, 'incoming request has accept button');
  acceptButton.click();
  await tick(35);
  assert(
    requests.some((r) => r.url === '/api/friends/requests/101/accept' && String(r.options.method || 'GET').toUpperCase() === 'POST'),
    'accepting request posts to the accept endpoint'
  );
  assert(document.getElementById('friends-list').textContent.includes('早八人'), 'accepted requester joins friends list');
  assert(document.getElementById('friends-count').textContent === '2', 'friends count updates after accept');
  assert(document.getElementById('requests-badge').textContent === '0', 'request badge clears after accept');
  assert(!document.getElementById('friend-request-list').textContent.includes('早八人'), 'request disappears from incoming list');

  document.querySelector('[data-friends-tab="search"]').click();
  document.getElementById('friend-search-input').value = '夜猫';
  document.getElementById('friend-search-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await tick(35);
  assert(
    requests.some((r) => r.url === `/api/users/search?q=${encodeURIComponent('夜猫')}`),
    'friend search requests users by nickname query'
  );
  assert(document.getElementById('friend-search-status').textContent.includes('2 位玩家'), 'search result count is shown');
  let strangerCard = [...document.querySelectorAll('#friend-search-results .friend-card')]
    .find((card) => card.querySelector('strong')?.textContent === '夜猫粉');
  assert(strangerCard, 'search results render matching non-friend');
  const viewStatsButton = [...strangerCard.querySelectorAll('button')].find((button) => button.textContent === '查看战绩');
  assert(viewStatsButton, 'search result has view stats button');
  viewStatsButton.click();
  await tick(35);
  assert(window.location.pathname === '/user/10' && document.body.dataset.screen === 'user', 'view stats opens /user/:id page');
  assert(document.getElementById('user-profile-name').textContent === '夜猫粉', 'user page renders target nickname');
  assert(document.getElementById('user-games').textContent === '2', 'user page renders target stats');
  assert(document.getElementById('user-relationship-btn').textContent === '添加好友', 'non-friend sees add friend button');
  assert(document.getElementById('user-invite-btn').classList.contains('hidden'), 'non-friend cannot be invited');
  document.getElementById('user-back-btn').click();
  await tick(35);
  assert(window.location.pathname === '/friends' && document.body.dataset.screen === 'friends', 'user profile back returns to friends page');

  strangerCard = [...document.querySelectorAll('#friend-search-results .friend-card')]
    .find((card) => card.querySelector('strong')?.textContent === '夜猫粉');
  assert(strangerCard, 'search results persist after returning to friends');
  const addFriendButton = [...strangerCard.querySelectorAll('button')].find((button) => button.textContent === '添加好友');
  assert(addFriendButton, 'non-friend has add friend button');
  addFriendButton.click();
  await tick(35);
  const addFriendRequest = [...requests].reverse().find((r) => r.url === '/api/friends/requests');
  assert(addFriendRequest && JSON.parse(addFriendRequest.options.body).userId === 10, 'add friend posts target userId');
  assert(document.getElementById('toast').textContent.includes('好友申请已发送'), 'add friend shows confirmation toast');
  assert(document.querySelector('#friend-search-results button[disabled]')?.textContent === '申请已发送', 'outgoing request disables add button');

  document.querySelector('[data-friends-tab="list"]').click();
  let inviteButton = document.querySelector('#friends-list .js-invite-btn[data-user-id="8"]');
  assert(inviteButton && !inviteButton.disabled, 'online idle friend can be invited');
  inviteButton.click();
  await tick(40);
  const inviteSend = MockWebSocket.sent.filter((message) => message.type === 'invite:send').at(-1);
  assert(inviteSend && inviteSend.payload.userId === 8, 'invite send carries friend userId over WebSocket');
  const activeSocket = MockWebSocket.instances[MockWebSocket.instances.length - 1];
  assert(activeSocket.readyState === 1, 'WebSocket is open for invitations');
  activeSocket.serverSend({
    type: 'invite:sent',
    payload: { inviteId: 'inv-1', to: socialFriend, expiresAt: Date.now() + 30000 },
  });
  await tick(15);
  inviteButton = document.querySelector('#friends-list .js-invite-btn[data-user-id="8"]');
  assert(inviteButton.textContent.includes('等待回应') && inviteButton.disabled, 'sent invite shows waiting state and disables button');
  activeSocket.serverSend({ type: 'invite:closed', payload: { inviteId: 'inv-1', reason: 'declined' } });
  await tick(15);
  assert(document.getElementById('toast').textContent.includes('拒绝了你的对战邀请'), 'declined invite shows toast');
  inviteButton = document.querySelector('#friends-list .js-invite-btn[data-user-id="8"]');
  assert(!inviteButton.disabled && inviteButton.textContent === '邀请对战', 'declined invite restores invite button');
  activeSocket.serverSend({
    type: 'invite:received',
    payload: { inviteId: 'inv-2', from: socialFriend, expiresAt: Date.now() + 30000 },
  });
  await tick(15);
  assert(!document.getElementById('invite-modal').classList.contains('hidden'), 'incoming invite opens modal');
  assert(document.getElementById('invite-title').textContent === '夜猫', 'incoming invite names friend');
  document.getElementById('invite-decline-btn').click();
  await tick(10);
  const declineSend = MockWebSocket.sent.filter((message) => message.type === 'invite:decline').at(-1);
  assert(declineSend && declineSend.payload.inviteId === 'inv-2', 'decline sends inviteId');
  assert(document.getElementById('invite-modal').classList.contains('hidden'), 'declining closes invite modal');

  console.log('\nUI smoke test passed ✅');
  window.close();
})().catch((error) => {
  console.error('\nUI smoke test failed ❌');
  console.error(error);
  process.exitCode = 1;
  try { window.close(); } catch {}
});
