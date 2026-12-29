'use strict';

const crypto = require('crypto');
const config = require('./config');

function randomInt(max) {
  return crypto.randomInt(0, max);
}

function shuffle(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function uniqueByText(songs) {
  const seen = new Set();
  const out = [];
  for (const song of songs) {
    const key = String(song.name || '').trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(song);
  }
  return out;
}

function buildQuestionForSong(song, pool, optionCount = config.OPTION_COUNT) {
  if (!song || !song.name) throw new Error('缺少正确歌曲');
  if (optionCount < 2) throw new Error('optionCount 至少为 2');
  const candidates = uniqueByText(Array.isArray(pool) ? pool : []);
  const distractors = [];
  const usedTexts = new Set([song.name.trim().toLowerCase()]);

  const tryPush = (candidate) => {
    if (distractors.length >= optionCount - 1) return;
    const key = String(candidate.name || '').trim().toLowerCase();
    if (!key || usedTexts.has(key)) return;
    usedTexts.add(key);
    distractors.push(candidate);
  };

  // 优先同歌手其他歌，不够再跨歌手
  for (const candidate of shuffle(
    candidates.filter((item) => item.id !== song.id && item.artistName === song.artistName)
  )) {
    tryPush(candidate);
  }
  for (const candidate of shuffle(
    candidates.filter((item) => item.id !== song.id && item.artistName !== song.artistName)
  )) {
    tryPush(candidate);
  }
  if (distractors.length < optionCount - 1) {
    throw new Error(`无法为歌曲 ${song.id} 生成足够的干扰项`);
  }

  const optionSources = shuffle([song, ...distractors]);
  const questionOptions = optionSources.map((item, index) => ({
    id: `o${index + 1}`,
    text: item.name,
    artistName: item.artistName || '',
    cover: item.cover || '',
  }));
  const correctOptionId = questionOptions.find((item) => item.text === song.name).id;
  return {
    song: {
      id: String(song.id),
      name: song.name,
      artistName: song.artistName || '',
      album: song.album || '',
      cover: song.cover || '',
    },
    options: questionOptions,
    correctOptionId,
  };
}

/**
 * 从歌曲池抽 count 题；每题 1 个正确歌名 + optionCount-1 个干扰歌名。
 * 返回对象中的 correctOptionId 只允许留在服务端。
 */
function buildQuestions(pool, options = {}) {
  const count = options.count ?? config.QUESTION_COUNT;
  const optionCount = options.optionCount ?? config.OPTION_COUNT;
  const candidates = uniqueByText(
    Array.isArray(pool) ? pool.filter((song) => song && song.id !== undefined && song.name) : []
  );
  if (optionCount < 2) throw new Error('optionCount 至少为 2');
  if (candidates.length < Math.max(count, optionCount)) {
    throw new Error(`歌曲池不足：需要至少 ${Math.max(count, optionCount)} 首，当前 ${candidates.length} 首`);
  }

  const chosen = shuffle(candidates).slice(0, count);
  return chosen.map((song) => buildQuestionForSong(song, candidates, optionCount));
}

/**
 * 从歌手目录构建一个题包：每局 count 位不同歌手、每位 1 首、每题 4 个选项。
 * 选项池只使用本局选中的歌手，干扰项优先同歌手其他歌。
 * artistNames 通常来自洗牌袋；缺失或无效时从目录剩余歌手中补足。
 */
function buildQuestionPack(catalog, options = {}) {
  const count = options.count ?? config.QUESTION_COUNT;
  const optionCount = options.optionCount ?? config.OPTION_COUNT;
  if (optionCount < 2) throw new Error('optionCount 至少为 2');
  const entries = (Array.isArray(catalog) ? catalog : []).filter(
    (entry) =>
      entry &&
      entry.artist &&
      typeof entry.artist.name === 'string' &&
      entry.artist.name.trim() &&
      Array.isArray(entry.songs) &&
      entry.songs.length > 0
  );
  if (entries.length < count) {
    throw new Error(`可用歌手不足：需要至少 ${count} 位，当前 ${entries.length} 位`);
  }

  const byName = new Map(entries.map((entry) => [entry.artist.name, entry]));
  const selected = [];
  const selectedNames = new Set();
  if (Array.isArray(options.artistNames)) {
    for (const name of options.artistNames) {
      if (selected.length >= count) break;
      const entry = byName.get(name);
      if (entry && !selectedNames.has(entry.artist.name)) {
        selected.push(entry);
        selectedNames.add(entry.artist.name);
      }
    }
  }
  if (selected.length < count) {
    for (const entry of shuffle(entries)) {
      if (selected.length >= count) break;
      if (selectedNames.has(entry.artist.name)) continue;
      selected.push(entry);
      selectedNames.add(entry.artist.name);
    }
  }
  if (selected.length < count) throw new Error('可用歌手不足，无法构建题包');

  const seenIds = new Set();
  const pool = [];
  for (const entry of selected) {
    for (const song of entry.songs) {
      if (!song || song.id === undefined || song.id === null) continue;
      const id = String(song.id);
      if (seenIds.has(id)) continue;
      seenIds.add(id);
      pool.push(song);
    }
  }

  const questions = [];
  const usedIds = new Set();
  for (const entry of selected) {
    const candidates = shuffle(entry.songs.filter((song) => !usedIds.has(String(song.id))));
    let built = null;
    for (const song of candidates) {
      try {
        built = buildQuestionForSong(song, pool, optionCount);
        break;
      } catch {
        // 这首歌凑不够干扰项时换同歌手的下一首
      }
    }
    if (!built) throw new Error(`歌手「${entry.artist.name}」没有可出题的歌曲`);
    questions.push(built);
    usedIds.add(built.song.id);
  }

  return {
    questions,
    pool,
    artists: selected.map((entry) => entry.artist.name),
    backup: pool.filter((song) => !usedIds.has(String(song.id))),
  };
}

function publicOptions(question) {
  return question.options.map((option) => ({
    id: option.id,
    text: option.text,
    artistName: option.artistName || '',
    cover: option.cover || '',
  }));
}

module.exports = { buildQuestions, buildQuestionPack, buildQuestionForSong, shuffle, uniqueByText, publicOptions };
