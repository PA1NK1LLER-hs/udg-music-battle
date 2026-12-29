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
      }, 2000).unref();
    });
  ws.receive = (message) => {
    ws.emit('message', Buffer.from(JSON.stringify(message)));
  };
  ws.disconnect = () => {
    ws.readyState = 3;
    ws.emit('close');
  };
  return ws;
}

const pool = Array.from({ length: 16 }, (_, index) => ({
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

function makeGame(overrides = {}) {
  const config = {
    ...defaultConfig,
    QUESTION_COUNT: 1,
    ANSWER_MS: 1000,
    REVEAL_MS: 10,
    PREPARE_TIMEOUT_MS: 100,
    PREPARE_WAIT_MS: 500,
    POSTGAME_IDLE_MS: 140,
    BOT_POSTGAME_WAIT_MS: 40,
    BOT_REMATCH_ACCEPT_MS: 10,
    ...overrides,
  };
  const packs = {
    async takePack() {
      return {
        questions: buildQuestions(pool, { count: config.QUESTION_COUNT, optionCount: 4 }),
        pool,
        backup: [],
      };
    },
  };
  return createGame({ music, config, packs });
}

function attachHuman(game, id, nickname) {
  const socket = createFakeSocket();
  game.attach(socket, {
    user: { id, nickname, age: 20 + id, gender: id === 1 ? '男' : '女', region: '浙江' },
  });
  return socket;
}

async function match(game, p1, p2) {
  p1.receive({ type: 'queue:join', payload: {} });
  p2.receive({ type: 'queue:join', payload: {} });
  const [m1, m2] = await Promise.all([p1.waitFor('match:found'), p2.waitFor('match:found')]);
  assert.equal(m1.payload.opponentIsBot, false);
  assert.equal(m2.payload.opponentIsBot, false);
}

async function finishGame(game, p1, p2, index = 0) {
  const room = [...game._state.rooms.values()][0];
  await Promise.all([p1.waitFor('question:prepare', index), p2.waitFor('question:prepare', index)]);
  p1.receive({ type: 'question:ready', payload: { index } });
  p2.receive({ type: 'question:ready', payload: { index } });
  await Promise.all([p1.waitFor('question:start', index), p2.waitFor('question:start', index)]);
  await sleep(Math.max(0, room.startAt - Date.now() + 5));
  const question = room.questions[room.currentIndex];
  p1.receive({ type: 'answer', payload: { index, optionId: question.correctOptionId } });
  p2.receive({ type: 'answer', payload: { index, optionId: question.correctOptionId } });
  await Promise.all([p1.waitFor('question:complete', index), p2.waitFor('question:complete', index)]);
  return Promise.all([p1.waitFor('game:end'), p2.waitFor('game:end')]);
}

async function testLastPlayerLeaveDeletesRoom() {
  const game = makeGame();
  const p1 = attachHuman(game, 1, '甲');
  const p2 = attachHuman(game, 2, '乙');
  await match(game, p1, p2);
  const [end1, end2] = await finishGame(game, p1, p2);
  assert.equal(end1.payload.postgame, true);
  assert.equal(end1.payload.chatAvailable, true);
  assert.equal(end1.payload.rematchAvailable, true);
  assert.equal(end2.payload.postgame, true);
  assert.equal(game._state.rooms.size, 1);

  p1.receive({ type: 'postgame:leave', payload: {} });
  await p1.waitFor('postgame:left');
  const closed = await p2.waitFor('postgame:closed');
  assert.equal(closed.payload.reason, 'opponent_left');
  assert.equal(closed.payload.chatAvailable, false);
  assert.equal(closed.payload.rematchAvailable, false);
  const room = [...game._state.rooms.values()][0];
  assert.equal(room.players.length, 2, 'leaving keeps the other player in the postgame room');
  assert.equal(room.chatOpen, false);
  assert.equal(room.players[0].room, null);
  assert.equal(room.players[1].room, room);

  p2.receive({ type: 'chat:send', payload: { text: '还在吗' } });
  const chatError = await p2.waitFor('error');
  assert.equal(chatError.payload.code, 'CHAT_UNAVAILABLE');
  assert(chatError.payload.message.includes('仅可查看聊天记录'));

  p2.receive({ type: 'rematch:invite', payload: {} });
  const rematchError = await p2.waitFor('error');
  assert.equal(rematchError.payload.code, 'REMATCH_UNAVAILABLE');

  p2.receive({ type: 'postgame:leave', payload: {} });
  await p2.waitFor('postgame:left');
  assert.equal(game._state.rooms.size, 0, 'the last player leaving deletes the room');
  game.shutdown();
  console.log('✓ 一方离开保留房间，最后一人离开才删房');
}

async function testForfeitKeepsRoomReadOnly() {
  const game = makeGame({ POSTGAME_IDLE_MS: 1000 });
  const p1 = attachHuman(game, 1, '甲');
  const p2 = attachHuman(game, 2, '乙');
  await match(game, p1, p2);
  p2.disconnect();
  const end = await p1.waitFor('game:end');
  assert.equal(end.payload.forfeit, true);
  assert.equal(end.payload.postgame, true);
  assert.equal(end.payload.chatAvailable, false);
  assert.equal(end.payload.rematchAvailable, false);
  const room = [...game._state.rooms.values()][0];
  assert.equal(room.phase, 'postgame');
  assert.equal(room.chatOpen, false);
  assert.equal(room.players.length, 2);
  assert.equal(room.players[1].room, null, 'the disconnected forfeiter is no longer active in the room');
  assert.equal(room.players[0].room, room);
  p1.receive({ type: 'postgame:leave', payload: {} });
  await p1.waitFor('postgame:left');
  assert.equal(game._state.rooms.size, 0);
  game.shutdown();
  console.log('✓ 认输/掉线后另一方保留只读赛后房间');
}

async function testIdleExpiryAndChatRefresh() {
  const game = makeGame({ POSTGAME_IDLE_MS: 160 });
  const p1 = attachHuman(game, 1, '甲');
  const p2 = attachHuman(game, 2, '乙');
  await match(game, p1, p2);
  await finishGame(game, p1, p2);
  await sleep(90);
  p1.receive({ type: 'chat:send', payload: { text: '再聊一句' } });
  await p1.waitFor('chat:message');
  await sleep(90);
  assert.equal(game._state.rooms.size, 1, 'postgame chat resets the idle timer');
  const [expired1, expired2] = await Promise.all([p1.waitFor('postgame:expired'), p2.waitFor('postgame:expired')]);
  assert.equal(expired1.payload.reason, 'idle_timeout');
  assert.equal(expired2.payload.reason, 'idle_timeout');
  assert.equal(game._state.rooms.size, 0);
  game.shutdown();
  console.log('✓ 空闲计时超时通知双方并删除房间，聊天会重置计时');
}

async function testBotRoom() {
  const game = makeGame({ POSTGAME_IDLE_MS: 180, BOT_POSTGAME_WAIT_MS: 70, BOT_AFTER_MS: 20, CHAT_MIN_INTERVAL_MS: 10 });
  const human = attachHuman(game, 1, '甲');
  human.receive({ type: 'queue:join', payload: {} });
  const found = await human.waitFor('match:found');
  assert.equal(found.payload.opponentIsBot, true);
  await human.waitFor('question:prepare', 0);
  human.receive({ type: 'question:ready', payload: { index: 0 } });
  await human.waitFor('question:start', 0);
  const room = [...game._state.rooms.values()][0];
  await sleep(Math.max(0, room.startAt - Date.now() + 5));
  const question = room.questions[room.currentIndex];
  human.receive({ type: 'answer', payload: { index: 0, optionId: question.correctOptionId } });
  await human.waitFor('question:complete', 0);
  const end = await human.waitFor('game:end');
  assert.equal(end.payload.opponentIsBot, true);
  assert.equal(end.payload.postgame, true);
  assert.equal(end.payload.chatAvailable, true);
  assert.equal(end.payload.rematchAvailable, true);

  human.receive({ type: 'chat:send', payload: { text: '你好' } });
  const ownChat = await human.waitFor('chat:message');
  assert.equal(ownChat.payload.from, 'you');
  assert.equal(ownChat.payload.text, '你好');
  assert.equal(human.inbox.filter((message) => message.type === 'chat:message').length, 0, 'the bot sends no automatic chat reply');
  await sleep(20);
  human.receive({ type: 'chat:send', payload: { text: '再来一句' } });
  const secondChat = await human.waitFor('chat:message');
  assert.equal(secondChat.payload.from, 'you');
  assert.equal(game._state.rooms.size, 1, 'human chatting keeps the bot postgame room alive');

  const closed = await human.waitFor('postgame:closed');
  assert.equal(closed.payload.reason, 'opponent_left');
  assert.equal(closed.payload.chatAvailable, false);
  assert.equal(game._state.rooms.size, 1, 'the bot leaving keeps the history-only room for the human');
  const roomAfterBotLeft = [...game._state.rooms.values()][0];
  assert.equal(roomAfterBotLeft.chatOpen, false);
  human.receive({ type: 'chat:send', payload: { text: '你还在吗' } });
  const chatError = await human.waitFor('error');
  assert.equal(chatError.payload.code, 'CHAT_UNAVAILABLE');
  assert(chatError.payload.message.includes('仅可查看聊天记录'));
  const expired = await human.waitFor('postgame:expired');
  assert.equal(expired.payload.reason, 'idle_timeout');
  assert.equal(game._state.rooms.size, 0, 'idle timeout cleans the history-only room');
  game.shutdown();
  console.log('✓ 人机房允许人类发言、没有自动回复，机器人离开后保留历史并随空闲超时清理');
}

async function main() {
  const keepAlive = setInterval(() => {}, 1000);
  await testLastPlayerLeaveDeletesRoom();
  await testForfeitKeepsRoomReadOnly();
  await testIdleExpiryAndChatRefresh();
  await testBotRoom();
  clearInterval(keepAlive);
  console.log('赛后房间生命周期测试通过 ✅');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
