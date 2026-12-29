'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const defaultConfig = require('../config');
const { createAuth } = require('../auth');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'udg-leaderboard-test-'));
const dbPath = path.join(tmpDir, 'test.sqlite');
const config = {
  ...defaultConfig,
  DB_PATH: dbPath,
  LEADERBOARD_SAMPLE_WEIGHT: 2,
  LEADERBOARD_MIN_GAMES: 1,
  LEADERBOARD_LIMIT: 50,
};
const auth = createAuth({ config, dbPath, geo: { lookup: () => null } });

function insertUser(nickname, gamesPlayed, wins) {
  const now = Date.now();
  auth._db.prepare(`
    INSERT INTO users (nickname, password_hash, password_salt, age, gender, wechat, region, games_played, wins, created_at, updated_at)
    VALUES (?, 'x', 'y', 20, '保密', '', '未知', ?, ?, ?, ?)
  `).run(nickname, gamesPlayed, wins, now, now);
}

try {
  insertUser('一把全胜', 1, 1); // 100% 胜率，但样本太少
  insertUser('十局九胜', 10, 9); // 90% 胜率
  insertUser('五十局九十', 50, 45); // 90% 胜率，更稳定
  insertUser('百局五十五', 100, 55); // 55% 胜率，但局数多
  insertUser('零局', 0, 0);

  const board = auth.getLeaderboard({ limit: 50, minGames: 1 });
  const byName = Object.fromEntries(board.map((row) => [row.nickname, row]));

  assert(board.length === 4, 'zero-game users are excluded');
  assert.strictEqual(byName['一把全胜'].rankScore, 33.3, '1 win in 1 game scores 33.3 with weight 2');
  assert.strictEqual(byName['十局九胜'].rankScore, 75, '9 wins in 10 games scores 75 with weight 2');
  assert.strictEqual(byName['五十局九十'].rankScore, 86.5, '45 wins in 50 games scores 86.5 with weight 2');
  assert.strictEqual(byName['百局五十五'].rankScore, 53.9, '55 wins in 100 games scores 53.9 with weight 2');
  assert(byName['十局九胜'].rank < byName['一把全胜'].rank, '10 games at 90% ranks above 1 game at 100%');
  assert.strictEqual(board[0].nickname, '五十局九十', 'longer high-win-rate sample gets the top spot');
  assert(board.findIndex((row) => row.nickname === '一把全胜') === board.length - 1, 'one-game 100% ranks last among these players');
  assert.strictEqual(board[0].rank, 1, 'rank is recomputed after composite sorting');
  assert.strictEqual(board[0].winRate, 90, 'win rate is still exposed alongside composite score');
} finally {
  auth.close();
  try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch { /* ignore */ }
}

console.log('排行榜综合分测试通过 ✅（局数×胜率加权，避免一把 100% 压过多局 90%）');
