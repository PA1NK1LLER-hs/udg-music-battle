'use strict';

/**
 * 首页背景音乐（像素风白色 MP3 弹窗）+ 音效开关 + 首页布局 DOM 测试。
 * 独立 JSDOM，不依赖真实网络/音频设备。
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
const appSource = fs.readFileSync(path.join(root, 'public/app.js'), 'utf8');
const dom = new JSDOM(html, {
  url: 'http://127.0.0.1:3100/',
  runScripts: 'outside-only',
  pretendToBeVisual: true,
});
const { window } = dom;
const { document } = window;

function tick(ms = 0) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function jsonResponse(body, { ok = true, status = 200 } = {}) {
  return { ok, status, json: async () => body };
}

const requests = [];
const homeSongs = [
  { id: 11, name: '第一首歌', artistName: '歌手甲', album: '专辑一', cover: 'https://example.test/cover-11.jpg', duration: 185000 },
  { id: 22, name: '第二首歌', artistName: '歌手乙', album: '专辑二', cover: 'https://example.test/cover-22.jpg', duration: 205000 },
];

window.fetch = async (url) => {
  const target = String(url);
  requests.push(target);
  if (target === '/api/me') {
    return jsonResponse({ ok: true, user: null, region: '浙江', pass: false, presence: { online: 2, matching: 0 } });
  }
  if (target === '/api/home-bgm') {
    return jsonResponse({ ok: true, songs: homeSongs, startIndex: 1 });
  }
  if (target === '/api/home-bgm/11') {
    return jsonResponse({ ok: true, id: 11, url: 'https://example.test/home-11.mp3' });
  }
  if (target === '/api/home-bgm/22') {
    return jsonResponse({ ok: true, id: 22, url: 'https://example.test/home-22.mp3' });
  }
  if (target === '/api/verify') return jsonResponse({ ok: true });
  return jsonResponse({ ok: false, error: `unexpected fetch: ${target}`, code: 'NOT_FOUND' }, { ok: false, status: 404 });
};

class MockAudio {
  static instances = [];
  static playCalls = [];
  constructor() {
    this.listeners = {};
    this.preload = '';
    this._src = '';
    this.paused = true;
    this.currentTime = 0;
    this.duration = 185;
    this.volume = 1;
    this.loop = false;
    MockAudio.instances.push(this);
  }
  set src(value) { this._src = value; }
  get src() { return this._src; }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  emit(type) { for (const fn of this.listeners[type] || []) fn({ type }); }
  removeAttribute(name) { if (name === 'src') this._src = ''; }
  load() {}
  pause() { this.paused = true; this.emit('pause'); }
  play() {
    MockAudio.playCalls.push({ src: this._src, audio: this });
    this.paused = false;
    return Promise.resolve().then(() => this.emit('play'));
  }
}
window.Audio = MockAudio;

let oscillatorStarts = 0;
class MockAudioContext {
  constructor() {
    this.state = 'running';
    this.currentTime = 0;
    this.destination = {};
  }
  resume() { this.state = 'running'; return Promise.resolve(); }
  createGain() {
    return {
      gain: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} },
      connect() {},
    };
  }
  createOscillator() {
    return {
      type: 'sine',
      frequency: { setValueAtTime() {} },
      connect() {},
      start() { oscillatorStarts += 1; },
      stop() {},
    };
  }
}
window.AudioContext = MockAudioContext;

window.HTMLCanvasElement.prototype.getContext = function getContext() {
  return new Proxy({}, {
    get(target, prop) {
      if (prop in target) return target[prop];
      if (prop === 'measureText') return (text) => ({ width: String(text).length * 20 });
      return () => {};
    },
    set(target, prop, value) { target[prop] = value; return true; },
  });
};
window.HTMLCanvasElement.prototype.toBlob = function toBlob(callback) {
  callback(new window.Blob(['mock-png'], { type: 'image/png' }));
};
window.URL.createObjectURL = () => 'blob:mock';
window.URL.revokeObjectURL = () => {};

try { window.localStorage.clear(); } catch { /* ignore */ }
const altcha = document.getElementById('altcha');
altcha.verify = () => {};
altcha.reset = () => {};

window.eval(appSource);

async function main() {
  await tick(40);
  console.log('[test] 首页背景音乐 + 首页布局 + 音效');

  // 首页布局：四个入口同一行，规则/入场提示已删除，扁平黑白灰 MP3 位于导航下方、登录卡片上方。
  assert(document.querySelectorAll('.entry-nav .entry-nav-btn').length === 4, '首页顶部保留四个入口按钮');
  assert(!document.querySelector('.hero-rules') && !document.querySelector('.rule-chip'), '首页规则提示已删除');
  assert(!document.querySelector('.card-head') && !document.querySelector('.step-badge'), '入场 / ENTER 与「先过这一关」提示已删除');
  assert(document.getElementById('altcha')?.getAttribute('theme') === 'light', '人机校验使用扁平浅色主题');
  const player = document.getElementById('bgm-player');
  assert(player.classList.contains('pixel-mp3'), '首页音乐使用扁平黑白灰像素 MP3 样式');
  assert(document.querySelector('#screen-entry > .entry-nav + #bgm-player') === player, 'MP3 播放器位于导航下方、登录卡片上方');
  assert(player.nextElementSibling?.classList.contains('entry-card'), 'MP3 播放器紧邻登录卡片上方');
  assert(!document.getElementById('bgm-switch-btn') && !document.getElementById('sfx-toggle-btn'), '顶部音乐与音效按钮已移除');
  assert(document.getElementById('bgm-sfx-btn'), '音效开关移入 MP3 播放栏');
  assert(document.getElementById('bgm-list-btn') && document.getElementById('bgm-popover'), 'MP3 列表按钮与歌曲弹窗存在');
  assert(!document.getElementById('bgm-cover-btn'), '像素风 MP3 不再使用旧封面按钮');
  assert(document.querySelectorAll('#bgm-progress i').length === 20, 'MP3 进度条由 20 个像素段组成');
  assert(document.querySelectorAll('#bgm-volume i').length === 10, 'MP3 音量条由 10 个像素段组成');
  assert(document.querySelectorAll('#bgm-volume i.is-on').length === 6, '默认音量显示 6 格');

  // 启动：读取 /api/home-bgm，按 startIndex 选中第二首，并尝试默认播放。
  assert(requests.includes('/api/home-bgm'), '启动读取新的首页音乐接口');
  assert(requests.includes('/api/home-bgm/22'), '按 startIndex 读取对应歌曲播放地址');
  assert(!document.getElementById('bgm-player').classList.contains('hidden'), '有歌曲时首页 MP3 显示');
  assert(document.getElementById('bgm-title').textContent.includes('第二首歌'), 'MP3 显示随机起始歌曲');
  assert(MockAudio.instances.length === 1, '首页音乐只创建一个 Audio 实例');
  assert(MockAudio.playCalls.at(-1)?.src === 'https://example.test/home-22.mp3', '首页音乐默认尝试播放完整歌曲地址');
  assert(document.getElementById('bgm-status').textContent.includes('正在播放'), '播放状态正常显示');
  assert(document.getElementById('bgm-sfx-btn').textContent === 'SFX', 'MP3 栏音效开关初始显示 SFX');

  // 播放/暂停。
  document.getElementById('bgm-toggle-btn').click();
  await tick(5);
  assert(MockAudio.instances[0].paused === true, '点击暂停会暂停首页音乐');
  assert(document.getElementById('bgm-status').textContent.includes('已暂停'), '暂停后状态更新');
  document.getElementById('bgm-toggle-btn').click();
  await tick(5);
  assert(MockAudio.instances[0].paused === false, '再次点击继续播放');
  assert(document.getElementById('bgm-status').textContent.includes('正在播放'), '继续播放后状态更新');

  // 音量格：键盘左方向键降低音量并同步 Audio.volume 与本地偏好。
  document.getElementById('bgm-volume').dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
  await tick(5);
  assert(document.querySelectorAll('#bgm-volume i.is-on').length === 5, '音量键盘调整后显示 5 格');
  assert(Math.abs(MockAudio.instances[0].volume - 0.5) < 0.001, '音量调整同步到 Audio.volume');
  assert(window.localStorage.getItem('udg_bgm_volume') === '0.5', '音量偏好写入 localStorage');

  // 切页不暂停背景音乐：进入名册页后 MP3 仍播放，返回首页继续播放。
  document.getElementById('artists-btn').click();
  await tick(10);
  assert(document.body.dataset.screen === 'artists', '切换到音乐人名册页面');
  assert(MockAudio.instances[0].paused === false, '切到名册页背景音乐不暂停');
  document.getElementById('artists-close-btn').click();
  await tick(10);
  assert(document.body.dataset.screen === 'entry', '从名册页返回首页');
  assert(MockAudio.instances[0].paused === false, '返回首页背景音乐继续播放');

  // 弹窗歌曲列表：点击列表按钮打开；选歌切换完整播放地址；点击外部/关闭/Esc 收起。
  document.getElementById('bgm-list-btn').click();
  await tick(5);
  assert(!document.getElementById('bgm-popover').classList.contains('hidden'), '点击列表按钮打开歌曲弹窗');
  assert(document.querySelectorAll('#bgm-playlist .bgm-playlist-btn').length === 2, '弹窗渲染全部首页歌曲');
  assert(document.querySelector('#bgm-playlist .bgm-playlist-btn.is-current')?.textContent.includes('第二首歌'), '弹窗高亮当前歌曲');
  document.querySelector('#bgm-playlist button[data-bgm-index="1"]').click();
  await tick(10);
  assert(document.getElementById('bgm-popover').classList.contains('hidden'), '点击当前歌曲会收起弹窗');
  assert(MockAudio.instances[0].paused === false, '点击当前正在播放的歌曲不会反向暂停');
  assert(document.getElementById('bgm-title').textContent.includes('第二首歌'), '点击当前歌曲仍保持当前曲目');
  document.getElementById('bgm-list-btn').click();
  await tick(5);
  const firstTrackButton = document.querySelector('#bgm-playlist button[data-bgm-index="0"]');
  firstTrackButton.click();
  await tick(15);
  assert(document.getElementById('bgm-title').textContent.includes('第一首歌'), '在弹窗点歌后切换到对应歌曲');
  assert(MockAudio.playCalls.at(-1)?.src === 'https://example.test/home-11.mp3', '在弹窗点歌后播放对应完整歌曲地址');
  assert(document.getElementById('bgm-popover').classList.contains('hidden'), '选歌后弹窗自动关闭');
  document.getElementById('screen-entry').click();
  await tick(5);
  assert(document.getElementById('bgm-popover').classList.contains('hidden'), '点击弹窗外部收起歌曲列表');
  document.getElementById('bgm-list-btn').click();
  await tick(5);
  document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await tick(5);
  assert(document.getElementById('bgm-popover').classList.contains('hidden'), '按 Esc 收起歌曲列表');
  document.getElementById('bgm-list-btn').click();
  await tick(5);
  document.getElementById('bgm-popover-close').click();
  await tick(5);
  assert(document.getElementById('bgm-popover').classList.contains('hidden'), '关闭按钮收起歌曲列表');

  // 下一首 / 上一首 / 自然播完：两首歌时随机切到另一首，上一首回到历史。
  document.getElementById('bgm-next-btn').click();
  await tick(15);
  assert(document.getElementById('bgm-title').textContent.includes('第二首歌'), '下一首在两首歌之间随机切到另一首');
  document.getElementById('bgm-prev-btn').click();
  await tick(15);
  assert(document.getElementById('bgm-title').textContent.includes('第一首歌'), '上一首回到上一首历史歌曲');
  const audio = MockAudio.instances[0];
  audio.duration = 200;
  audio.currentTime = 100;
  audio.emit('timeupdate');
  assert(document.querySelectorAll('#bgm-progress i.is-on').length === 10, '播放进度按时间更新为 10/20 段');
  assert(document.getElementById('bgm-current').textContent === '01:40', '当前播放时间按时间更新');
  assert(document.getElementById('bgm-total').textContent === '03:20', '总时长按音频元数据更新');
  audio.emit('ended');
  await tick(15);
  assert(document.getElementById('bgm-title').textContent.includes('第二首歌'), '播完后自动切到下一首首页歌曲');
  assert(MockAudio.playCalls.at(-1)?.src === 'https://example.test/home-22.mp3', '播完自动续播下一首完整歌曲');

  // 音效：普通按钮触发合成音；关闭开关后不再发声；重新开启有确认音。
  oscillatorStarts = 0;
  document.getElementById('feedback-btn').click();
  await tick(5);
  assert(oscillatorStarts > 0, '点击普通按钮会触发 Web Audio 音效');
  document.getElementById('bgm-sfx-btn').click();
  await tick(5);
  assert(document.getElementById('bgm-sfx-btn').textContent === 'OFF', '音效开关显示 OFF');
  assert(document.getElementById('bgm-sfx-btn').getAttribute('aria-pressed') === 'false', '音效开关 aria 状态同步');
  assert(window.localStorage.getItem('udg_sfx_enabled') === '0', '音效开关持久化');
  const afterMute = oscillatorStarts;
  document.getElementById('feedback-btn').click();
  await tick(5);
  assert(oscillatorStarts === afterMute, '关闭音效后普通按钮不再发声');
  document.getElementById('bgm-sfx-btn').click();
  await tick(5);
  assert(document.getElementById('bgm-sfx-btn').textContent === 'SFX', '音效开关显示 SFX');
  assert(oscillatorStarts > afterMute, '重新开启音效会有确认提示音');

  console.log('[test] 首页背景音乐完整播放/随机切歌/弹窗/开关与音效开关全部通过 ✅');
}

main().catch((error) => {
  console.error('[test] 首页音乐/音效测试失败 ❌', error);
  process.exitCode = 1;
});
