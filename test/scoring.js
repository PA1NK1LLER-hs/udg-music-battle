'use strict';

const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const defaultConfig = require('../config');
const { createGame } = require('../game');
const { buildQuestions } = require('../questions');

function createFakeSocket() {
  const ws = new EventEmitter();
  ws.readyState = 1;
  ws.inbox = [];
  ws.waiters = [];
  ws.send = (raw) => {
    const message = JSON.parse(raw);
    for (let index = 0; index < ws.waiters.length; index += 1) {
      const waiter = ws.waiters[index];
      if (waiter.match(message)) {
        ws.waiters.splice(index, 1);
        waiter.resolve(message);
        return;
      }
    }
    ws.inbox.push(message);
  };
  ws.waitFor = (type, index) =>
    new Promise((resolve, reject) => {
      const match = (message) =>
        message.type === type && (index === undefined || Number(message.payload?.index) === index);
      const found = ws.inbox.findIndex(match);
      if (found >= 0) {
        resolve(ws.inbox.splice(found, 1)[0]);
        return;
      }
      const waiter = { match, resolve };
      ws.waiters.push(waiter);
      setTimeout(() => {
        const at = ws.waiters.indexOf(waiter);
        if (at >= 0) ws.waiters.splice(at, 1);
        reject(new Error(`等待 ${type} ${index ?? ''} 超时`));
      }, 3000).unref();
    });
  ws.receive = (message) => {
    ws.emit('message', Buffer.from(JSON.stringify(message)));
  };
  return ws;
}

const pool = Array.from({ length: 24 }, (_, index) => ({
  id: String(index + 1),
  name: `测试歌曲${index + 1}`,
  artistName: '测试歌手',
  duration: 60000,
}));

const music = {
  async getSongPool() {
    return pool;
  },
  async getSongUrl(songId) {
    return `https://example.test/audio/${songId}.mp3`;
  },
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const config = {
    ...defaultConfig,
    QUESTION_COUNT: 4,
    ANSWER_MS: 1000,
    REVEAL_MS: 20,
    PREPARE_TIMEOUT_MS: 200,
  };
  const pack = {
    questions: buildQuestions(pool, { count: 4, optionCount: 4 }),
    pool,
    backup: [],
  };
  const packs = { takePack: async () => pack };
  const game = createGame({ music, config, packs });
  const p1 = createFakeSocket();
  const p2 = createFakeSocket();
  game.attach(p1, { user: { id: 1, nickname: '甲', age: 20, gender: '男', region: '浙江' } });
  game.attach(p2, { user: { id: 2, nickname: '乙', age: 21, gender: '女', region: '广东' } });

  p1.receive({ type: 'queue:join', payload: {} });
  p2.receive({ type: 'queue:join', payload: {} });
  await Promise.all([p1.waitFor('match:found'), p2.waitFor('match:found')]);

  // 每题 [p1 是否答对, p2 是否答对, 谁先提交]
  const plan = [
    { p1Correct: true, p2Correct: true, first: 'p1' },
    { p1Correct: false, p2Correct: true, first: 'p1' },
    { p1Correct: false, p2Correct: false, first: 'p1' },
    { p1Correct: true, p2Correct: true, first: 'p2' },
  ];
  const expectedP1Deltas = [10, 0, 0, 6];
  const expectedP2Deltas = [6, 10, 0, 10];
  const expectedP1Scores = [10, 10, 10, 16];
  const expectedP2Scores = [6, 16, 16, 26];

  for (let index = 0; index < plan.length; index += 1) {
    await Promise.all([p1.waitFor('question:prepare', index), p2.waitFor('question:prepare', index)]);
    p1.receive({ type: 'question:ready', payload: { index } });
    p2.receive({ type: 'question:ready', payload: { index } });
    await Promise.all([p1.waitFor('question:start', index), p2.waitFor('question:start', index)]);
    await sleep(320);

    const room = [...game._state.rooms.values()][0];
    const question = room.questions[room.currentIndex];
    const correctId = question.correctOptionId;
    const wrongId = question.options.find((option) => option.id !== correctId).id;
    const p1Option = plan[index].p1Correct ? correctId : wrongId;
    const p2Option = plan[index].p2Correct ? correctId : wrongId;
    const first = plan[index].first;
    const second = first === 'p1' ? 'p2' : 'p1';

    const sendAnswer = (socket, optionId) =>
      socket.receive({ type: 'answer', payload: { index, optionId } });
    sendAnswer(first === 'p1' ? p1 : p2, first === 'p1' ? p1Option : p2Option);
    await sleep(30);
    sendAnswer(second === 'p1' ? p1 : p2, second === 'p1' ? p1Option : p2Option);

    const [reveal1, reveal2] = await Promise.all([
      p1.waitFor('question:complete', index),
      p2.waitFor('question:complete', index),
    ]);
    assert.equal(reveal1.payload.yourDelta, expectedP1Deltas[index], `第 ${index + 1} 题甲得分`);
    assert.equal(reveal2.payload.yourDelta, expectedP2Deltas[index], `第 ${index + 1} 题乙得分`);
    assert.equal(reveal1.payload.yourScore, expectedP1Scores[index], `第 ${index + 1} 题后甲总分`);
    assert.equal(reveal2.payload.yourScore, expectedP2Scores[index], `第 ${index + 1} 题后乙总分`);
    console.log(
      `第 ${index + 1} 题：甲 +${reveal1.payload.yourDelta} / 乙 +${reveal2.payload.yourDelta}，总分 ${reveal1.payload.yourScore}:${reveal2.payload.yourScore}`
    );
  }

  const [end1, end2] = await Promise.all([p1.waitFor('game:end'), p2.waitFor('game:end')]);
  assert.equal(end1.payload.yourScore, 16);
  assert.equal(end1.payload.opponentScore, 26);
  assert.equal(end1.payload.winner, 'opponent');
  assert.equal(end2.payload.winner, 'you');
  assert.equal(end1.payload.summary.length, 4);
  console.log(`结算：甲 ${end1.payload.yourScore} : 乙 ${end1.payload.opponentScore}，winner(甲视角)=${end1.payload.winner}`);
  game.shutdown();
  console.log('计分单元测试通过 ✅');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
