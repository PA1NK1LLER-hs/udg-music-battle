'use strict';

/** 首页没有已启用音乐时：像素风 MP3 仍显示空态占位，不整块消失。 */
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
const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

function json(body, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

window.fetch = async (url) => {
  const target = String(url);
  if (target === '/api/me') return json({ ok: true, user: null, region: '未知', pass: false, presence: { online: 0, matching: 0 } });
  if (target === '/api/home-bgm') return json({ ok: true, songs: [], startIndex: 0 });
  return json({ ok: false, error: 'unexpected', code: 'NOT_FOUND' }, 404);
};

class MockAudio {
  constructor() {
    this.listeners = {};
    this.paused = true;
    this.currentTime = 0;
    this.duration = 0;
    this.volume = 1;
    this._src = '';
  }
  set src(value) { this._src = value; }
  get src() { return this._src; }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  removeAttribute(name) { if (name === 'src') this._src = ''; }
  load() {}
  pause() { this.paused = true; }
  play() { this.paused = false; return Promise.resolve(); }
}
window.Audio = MockAudio;

class MockAudioContext {
  constructor() { this.state = 'running'; this.currentTime = 0; this.destination = {}; }
  resume() { return Promise.resolve(); }
  createGain() { return { gain: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; }
  createOscillator() { return { type: 'sine', frequency: { setValueAtTime() {} }, connect() {}, start() {}, stop() {} }; }
}
window.AudioContext = MockAudioContext;
window.HTMLCanvasElement.prototype.getContext = () => ({});
window.HTMLCanvasElement.prototype.toBlob = (callback) => callback(new window.Blob(['mock-png'], { type: 'image/png' }));
window.URL.createObjectURL = () => 'blob:mock';
window.URL.revokeObjectURL = () => {};
try { window.localStorage.clear(); } catch { /* ignore */ }

const altcha = document.getElementById('altcha');
altcha.verify = () => {};
altcha.reset = () => {};

window.eval(appSource);

(async () => {
  await tick(40);
  const player = document.getElementById('bgm-player');
  assert(player, '空列表时首页 MP3 元素仍然存在');
  assert(!player.classList.contains('hidden'), '空列表时 MP3 不隐藏');
  assert(player.classList.contains('is-empty'), '空列表时显示空态样式');
  assert(document.getElementById('bgm-title').textContent === '暂无首页音乐', '空列表标题显示暂无首页音乐');
  assert(document.getElementById('bgm-state').textContent === 'EMPTY', '空列表状态徽标显示 EMPTY');
  assert(document.getElementById('bgm-status').textContent.includes('暂无首页音乐'), '空列表状态文案提示到歌曲维护台添加');
  assert(document.getElementById('bgm-toggle-btn').disabled, '空列表时播放按钮禁用');
  assert(document.getElementById('bgm-next-btn').disabled && document.getElementById('bgm-prev-btn').disabled, '空列表时切歌按钮禁用');
  assert(document.getElementById('bgm-list-btn').disabled, '空列表时列表按钮禁用');
  assert(document.querySelectorAll('#bgm-progress i').length === 20, '空列表时进度条像素段仍渲染');
  assert(document.querySelectorAll('#bgm-volume i').length === 10, '空列表时音量条像素段仍渲染');
  console.log('[test] 首页音乐空态占位（MP3 始终显示）通过 ✅');
})().catch((error) => {
  console.error('[test] 首页音乐空态测试失败 ❌', error);
  process.exitCode = 1;
});
