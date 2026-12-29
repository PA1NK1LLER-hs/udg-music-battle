'use strict';

/**
 * 切页背景音乐行为测试：排行榜/名册/好友/反馈/资料等页面不暂停，
 * 仅匹配进入对局（game）自动暂停，离开对局后自动续播。
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const appSource = fs.readFileSync(path.join(root, 'public/app.js'), 'utf8');
const match = appSource.match(/  function syncBgmForScreen\(name\) \{[\s\S]*?\n  \}/);
assert(match, 'app.js 中能找到 syncBgmForScreen');

const audio = {
  src: 'https://example.test/home.mp3',
  paused: false,
  playCalls: 0,
  pauseCalls: 0,
  play() {
    this.playCalls += 1;
    this.paused = false;
    return Promise.resolve();
  },
  pause() {
    this.pauseCalls += 1;
    this.paused = true;
  },
};
const bgmState = {
  songs: [{ id: 1, name: '测试歌曲' }],
  enabled: true,
  userPlaying: true,
  audio,
  audioIndex: 0,
  index: 0,
  loading: false,
  statusText: '',
};
let renderCalls = 0;
let playIndexCalls = 0;
const syncBgmForScreen = new Function(
  'bgmPlayer', 'bgmState', 'renderBgm', 'playBgmIndex',
  `${match[0]}\nreturn syncBgmForScreen;`,
)({}, bgmState, () => { renderCalls += 1; }, () => { playIndexCalls += 1; });

const readScreens = ['entry', 'queue', 'artists', 'feedback', 'profile', 'friends', 'user'];
for (const screen of readScreens) {
  audio.paused = true;
  audio.playCalls = 0;
  audio.pauseCalls = 0;
  syncBgmForScreen(screen);
  assert.equal(audio.paused, false, `切到 ${screen} 页背景音乐继续播放`);
  assert.equal(audio.playCalls, 1, `切到 ${screen} 页恢复暂停的音频`);
  assert.equal(audio.pauseCalls, 0, `切到 ${screen} 页不会暂停音频`);
}

audio.paused = false;
audio.pauseCalls = 0;
syncBgmForScreen('game');
assert.equal(audio.paused, true, '匹配进入对局时自动暂停背景音乐');
assert.equal(audio.pauseCalls, 1, '进入对局只暂停一次');
assert.equal(bgmState.userPlaying, true, '进入对局保留用户播放意图，便于返回后自动续播');

audio.paused = true;
audio.playCalls = 0;
syncBgmForScreen('entry');
assert.equal(audio.paused, false, '离开对局回到首页自动续播背景音乐');
assert.ok(renderCalls >= readScreens.length + 2, '每次切页都刷新 MP3 状态');
assert.equal(playIndexCalls, 0, '已有音频实例时不会重复加载歌曲');

console.log('[test] 切页背景音乐不暂停 / 仅对局暂停并自动续播全部通过 ✅');
