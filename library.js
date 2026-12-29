'use strict';

const { isAllowedNetEaseHost } = require('./artist-link');

class LibraryError extends Error {
  constructor(message, code = 'INVALID_INPUT', status = 400) {
    super(message);
    this.name = 'LibraryError';
    this.code = code;
    this.status = status;
  }
}

// 人机预设只决定“答对概率 / 作答延迟 / 跟答延迟”；不改变计分与题目数量。
const BOT_DIFFICULTIES = Object.freeze({
  easy: { key: 'easy', label: '简单', accuracy: 0.45, minMs: 3500, maxMs: 9000, followUpMs: 1400 },
  normal: { key: 'normal', label: '普通', accuracy: 0.65, minMs: 2500, maxMs: 7500, followUpMs: 1000 },
  hard: { key: 'hard', label: '困难', accuracy: 0.85, minMs: 1300, maxMs: 5200, followUpMs: 650 },
});

const FEEDBACK_WINDOW_MS = 60 * 1000;
const FEEDBACK_MAX_PER_WINDOW = 3;
const FEEDBACK_CATEGORIES = Object.freeze(['问题', '建议', '音乐人']);
const BGM_LIMIT = 20;
const HOME_BGM_MIN_DURATION_MS = 90 * 1000;

function charLength(value) {
  return Array.from(String(value ?? '')).length;
}

function extractSongIdFromUrl(url) {
  const candidates = [];
  const paramSets = [url.searchParams];
  const hash = String(url.hash || '').replace(/^#/, '');
  if (hash) {
    const hashQuery = hash.includes('?') ? hash.slice(hash.indexOf('?') + 1) : hash;
    if (hashQuery) paramSets.push(new URLSearchParams(hashQuery));
  }
  for (const params of paramSets) {
    for (const key of ['id', 'songId', 'song_id']) {
      if (params.has(key)) candidates.push(params.get(key));
    }
  }
  for (const candidate of candidates) {
    const value = String(candidate || '').trim();
    if (/^\d{1,20}$/.test(value) && value !== '0') return value;
  }
  const pathMatch = url.pathname.match(/\/song\/(\d{1,20})(?:\/|$)/i);
  if (pathMatch && pathMatch[1] !== '0') return pathMatch[1];
  return '';
}

async function resolveSongId(rawInput, { fetchImpl = globalThis.fetch, timeoutMs = 8000, maxRedirects = 5 } = {}) {
  const text = typeof rawInput === 'string' ? rawInput.trim() : '';
  if (!text) throw new LibraryError('请粘贴网易云歌曲分享文本、链接或歌曲 ID', 'INVALID_SONG_LINK', 400);
  if (/^\d{1,20}$/.test(text) && text !== '0') return text;
  const matches = text.match(/https?:\/\/[^\s<>"'，。；）】）]+/gi) || [];
  if (!matches.length) throw new LibraryError('文本里没有识别到链接，请粘贴完整的网易云分享内容', 'INVALID_SONG_LINK', 400);
  let current;
  try {
    current = new URL(matches[0].replace(/[.,;:!?)\]}》」』]+$/g, ''));
  } catch {
    throw new LibraryError('分享链接格式不正确', 'INVALID_SONG_LINK', 400);
  }
  if (!isAllowedNetEaseHost(current.hostname)) {
    throw new LibraryError('只支持网易云音乐歌曲链接或 163cn.tv 分享短链接', 'INVALID_SONG_LINK', 400);
  }
  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const direct = extractSongIdFromUrl(current);
    if (direct) return direct;
    let response;
    try {
      response = await fetchImpl(current.href, {
        redirect: 'manual',
        signal: AbortSignal.timeout(timeoutMs),
        headers: {
          accept: 'text/html,application/xhtml+xml',
          'user-agent': 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Mobile Safari/537.36',
        },
      });
    } catch {
      throw new LibraryError('无法访问分享链接，请稍后重试', 'SONG_LINK_FETCH_FAILED', 502);
    }
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get('location');
      if (!location) throw new LibraryError('分享链接没有返回有效跳转，请粘贴完整歌曲链接', 'INVALID_SONG_LINK', 400);
      if (hop >= maxRedirects) throw new LibraryError('分享链接跳转次数过多，请粘贴完整歌曲链接', 'INVALID_SONG_LINK', 400);
      let next;
      try {
        next = new URL(location, current);
      } catch {
        throw new LibraryError('分享链接跳转地址不正确', 'INVALID_SONG_LINK', 400);
      }
      if (!isAllowedNetEaseHost(next.hostname)) throw new LibraryError('分享链接跳转到了非网易云地址', 'INVALID_SONG_LINK', 400);
      current = next;
      continue;
    }
    if (!response.ok) throw new LibraryError(`分享链接打开失败（HTTP ${response.status}）`, 'SONG_LINK_FETCH_FAILED', 502);
    const html = typeof response.text === 'function' ? await response.text().catch(() => '') : '';
    const embedded = String(html || '').match(/https?:\/\/[^"'<>\\\s]*music\.163\.com[^"'<>\\\s]*song[^"'<>\\\s]*[?&]id=\d+/i);
    if (embedded && embedded[0]) {
      const next = new URL(embedded[0].replace(/&amp;/g, '&'));
      if (!isAllowedNetEaseHost(next.hostname)) throw new LibraryError('分享链接跳转到了非网易云地址', 'INVALID_SONG_LINK', 400);
      if (hop >= maxRedirects) throw new LibraryError('分享链接跳转次数过多，请粘贴完整歌曲链接', 'INVALID_SONG_LINK', 400);
      current = next;
      continue;
    }
    throw new LibraryError('链接里没有识别到歌曲 ID，请复制歌曲分享链接', 'SONG_ID_NOT_FOUND', 400);
  }
  throw new LibraryError('分享链接跳转次数过多，请粘贴完整歌曲链接', 'INVALID_SONG_LINK', 400);
}

function createLibrary({ db, artists, music, config = {}, logger = console } = {}) {
  if (!db) throw new Error('createLibrary 需要 db');
  db.exec(`
    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS songs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      netease_id TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      artist_name TEXT NOT NULL DEFAULT '',
      album TEXT NOT NULL DEFAULT '',
      cover TEXT NOT NULL DEFAULT '',
      duration INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'removed')),
      is_bgm INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS song_artists (
      song_id INTEGER NOT NULL,
      artist_id INTEGER NOT NULL,
      PRIMARY KEY(song_id, artist_id)
    );
    CREATE INDEX IF NOT EXISTS idx_song_artists_artist ON song_artists(artist_id);
    CREATE TABLE IF NOT EXISTS home_bgm_songs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      netease_id TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      artist_name TEXT NOT NULL DEFAULT '',
      album TEXT NOT NULL DEFAULT '',
      cover TEXT NOT NULL DEFAULT '',
      duration INTEGER NOT NULL DEFAULT 0,
      enabled INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS feedback (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      category TEXT NOT NULL DEFAULT '问题' CHECK(category IN ('问题', '建议', '音乐人')),
      content TEXT NOT NULL,
      admin_reply TEXT NOT NULL DEFAULT '',
      replied_by TEXT NOT NULL DEFAULT '',
      replied_at INTEGER,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'replied')),
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_feedback_status ON feedback(status, created_at);
  `);

  const activeArtists = () => (artists && typeof artists.listActive === 'function' ? artists.listActive() : []);
  const artistById = (id) => activeArtists().find((artist) => Number(artist.id) === Number(id)) || null;

  function getSetting(key) {
    const row = db.prepare('SELECT value FROM app_settings WHERE key = ?').get(String(key));
    return row ? String(row.value) : null;
  }

  function setSetting(key, value) {
    const now = Date.now();
    db.prepare(`
      INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
    `).run(String(key), String(value), now);
  }

  function getBotDifficulty() {
    const key = getSetting('bot_difficulty');
    if (!key || !BOT_DIFFICULTIES[key]) return null;
    return { ...BOT_DIFFICULTIES[key] };
  }

  function setBotDifficulty(key) {
    const normalized = String(key || '').trim();
    if (!BOT_DIFFICULTIES[normalized]) {
      throw new LibraryError('不支持的人机难度，请选择 easy / normal / hard', 'INVALID_BOT_DIFFICULTY', 400);
    }
    setSetting('bot_difficulty', normalized);
    return { ...BOT_DIFFICULTIES[normalized] };
  }

  function getBotDifficultyView() {
    const saved = getBotDifficulty();
    return {
      key: saved ? saved.key : 'normal',
      saved: Boolean(saved),
      presets: Object.values(BOT_DIFFICULTIES).map((item) => ({ ...item })),
    };
  }

  function mapArtistIds(raw) {
    if (!Array.isArray(raw)) return [];
    const ids = [];
    for (const value of raw) {
      const id = Number(value);
      if (!Number.isInteger(id) || id <= 0 || ids.includes(id)) continue;
      if (!artistById(id)) throw new LibraryError('选择的音乐人不存在或已移出名册', 'ARTIST_NOT_FOUND', 404);
      ids.push(id);
    }
    if (ids.length === 0) throw new LibraryError('至少选择一位音乐人来接收这首歌', 'SONG_ARTISTS_REQUIRED', 400);
    return ids;
  }

  function songArtists(songId) {
    const ids = db.prepare('SELECT artist_id FROM song_artists WHERE song_id = ?').all(songId).map((row) => Number(row.artist_id));
    return ids.map((id) => artistById(id)).filter(Boolean).map((artist) => ({ id: artist.id, name: artist.name, neteaseId: artist.neteaseId }));
  }

  function toSong(row, withArtists = true) {
    if (!row) return null;
    const song = {
      id: Number(row.id),
      neteaseId: String(row.netease_id),
      name: row.name,
      artistName: row.artist_name || '',
      album: row.album || '',
      cover: row.cover || '',
      duration: Number(row.duration) || 0,
      status: row.status || 'active',
      isBgm: Boolean(row.is_bgm),
      createdAt: Number(row.created_at) || 0,
      updatedAt: Number(row.updated_at) || 0,
    };
    if (withArtists) song.artists = songArtists(song.id);
    return song;
  }

  function listSongs({ query = '' } = {}) {
    const needle = String(query || '').trim().toLowerCase();
    const rows = db.prepare(`
      SELECT * FROM songs WHERE status = 'active' ORDER BY is_bgm DESC, id DESC
    `).all();
    const songs = rows.map((row) => toSong(row));
    if (!needle) return songs;
    return songs.filter((song) => {
      const haystack = [song.name, song.artistName, song.neteaseId, ...(song.artists || []).map((artist) => artist.name)].join(' ').toLowerCase();
      return haystack.includes(needle);
    });
  }

  async function addSong({ input, artistIds, isBgm } = {}) {
    const neteaseId = await resolveSongId(input);
    const ids = mapArtistIds(artistIds);
    let detail;
    try {
      detail = await music.getSongDetail(neteaseId);
    } catch (error) {
      throw new LibraryError(error?.message || '无法从网易云读取歌曲信息', error?.code || 'SONG_DETAIL_FAILED', 502);
    }
    if (!detail || !detail.name) throw new LibraryError('网易云未返回有效的歌曲信息', 'SONG_NOT_FOUND', 404);
    const now = Date.now();
    const existing = db.prepare('SELECT * FROM songs WHERE netease_id = ?').get(neteaseId);
    db.exec('BEGIN IMMEDIATE');
    let songId;
    try {
      if (existing) {
        songId = Number(existing.id);
        db.prepare(`
          UPDATE songs SET name = ?, artist_name = ?, album = ?, cover = ?, duration = ?, status = 'active', updated_at = ? WHERE id = ?
        `).run(detail.name, detail.artistName || '', detail.album || '', detail.cover || '', Number(detail.duration) || 0, now, songId);
      } else {
        const result = db.prepare(`
          INSERT INTO songs (netease_id, name, artist_name, album, cover, duration, status, is_bgm, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)
        `).run(neteaseId, detail.name, detail.artistName || '', detail.album || '', detail.cover || '', Number(detail.duration) || 0, isBgm ? 1 : 0, now, now);
        songId = Number(result.lastInsertRowid);
      }
      if (typeof isBgm === 'boolean') db.prepare('UPDATE songs SET is_bgm = ? WHERE id = ?').run(isBgm ? 1 : 0, songId);
      db.prepare('DELETE FROM song_artists WHERE song_id = ?').run(songId);
      for (const artistId of ids) db.prepare('INSERT OR IGNORE INTO song_artists (song_id, artist_id) VALUES (?, ?)').run(songId, artistId);
      db.exec('COMMIT');
    } catch (error) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // ignore
      }
      throw error;
    }
    return toSong(db.prepare('SELECT * FROM songs WHERE id = ?').get(songId));
  }

  function updateSongArtists(songId, artistIds) {
    const id = Number(songId);
    const row = db.prepare("SELECT * FROM songs WHERE id = ? AND status = 'active'").get(id);
    if (!row) throw new LibraryError('歌曲不存在', 'SONG_NOT_FOUND', 404);
    const ids = mapArtistIds(artistIds);
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('DELETE FROM song_artists WHERE song_id = ?').run(id);
      for (const artistId of ids) db.prepare('INSERT OR IGNORE INTO song_artists (song_id, artist_id) VALUES (?, ?)').run(id, artistId);
      db.prepare('UPDATE songs SET updated_at = ? WHERE id = ?').run(Date.now(), id);
      db.exec('COMMIT');
    } catch (error) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // ignore
      }
      throw error;
    }
    return toSong(db.prepare('SELECT * FROM songs WHERE id = ?').get(id));
  }

  function setBgm(songId, enabled) {
    const id = Number(songId);
    const row = db.prepare("SELECT * FROM songs WHERE id = ? AND status = 'active'").get(id);
    if (!row) throw new LibraryError('歌曲不存在', 'SONG_NOT_FOUND', 404);
    if (enabled) {
      const count = Number(db.prepare("SELECT COUNT(*) AS n FROM songs WHERE status = 'active' AND is_bgm = 1 AND id <> ?").get(id)?.n) || 0;
      if (count >= BGM_LIMIT) throw new LibraryError(`首页背景音乐最多 ${BGM_LIMIT} 首，请先移除其他歌曲`, 'BGM_LIMIT_REACHED', 400);
    }
    db.prepare('UPDATE songs SET is_bgm = ?, updated_at = ? WHERE id = ?').run(enabled ? 1 : 0, Date.now(), id);
    return toSong(db.prepare('SELECT * FROM songs WHERE id = ?').get(id));
  }

  function removeSong(songId) {
    const id = Number(songId);
    const row = db.prepare('SELECT * FROM songs WHERE id = ?').get(id);
    if (!row) throw new LibraryError('歌曲不存在', 'SONG_NOT_FOUND', 404);
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('DELETE FROM song_artists WHERE song_id = ?').run(id);
      db.prepare('DELETE FROM songs WHERE id = ?').run(id);
      db.exec('COMMIT');
    } catch (error) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // ignore
      }
      throw error;
    }
    return toSong(row);
  }

  function listBgm() {
    return listSongs().filter((song) => song.isBgm);
  }

  /* ---------- 首页背景音乐（独立于歌曲维护台） ---------- */

  function toHomeBgm(row) {
    if (!row) return null;
    return {
      id: Number(row.id),
      neteaseId: String(row.netease_id),
      name: String(row.name || ''),
      artistName: String(row.artist_name || ''),
      album: String(row.album || ''),
      cover: String(row.cover || ''),
      duration: Number(row.duration) || 0,
      enabled: Boolean(row.enabled),
      createdAt: Number(row.created_at) || 0,
      updatedAt: Number(row.updated_at) || 0,
    };
  }

  function listHomeBgm({ enabledOnly = false } = {}) {
    const sql = enabledOnly
      ? 'SELECT * FROM home_bgm_songs WHERE enabled = 1 ORDER BY id ASC'
      : 'SELECT * FROM home_bgm_songs ORDER BY id ASC';
    return db.prepare(sql).all().map(toHomeBgm);
  }

  function getHomeBgm(id) {
    const row = db.prepare('SELECT * FROM home_bgm_songs WHERE id = ?').get(Number(id));
    if (!row) throw new LibraryError('首页音乐不存在', 'HOME_BGM_NOT_FOUND', 404);
    return toHomeBgm(row);
  }

  async function addHomeBgmSong({ input } = {}) {
    const neteaseId = await resolveSongId(input);
    const existing = db.prepare('SELECT * FROM home_bgm_songs WHERE netease_id = ?').get(neteaseId);
    if (existing) throw new LibraryError('这首歌已经在首页音乐列表中', 'HOME_BGM_DUPLICATE', 409);
    const count = Number(db.prepare('SELECT COUNT(*) AS n FROM home_bgm_songs').get()?.n) || 0;
    if (count >= BGM_LIMIT) {
      throw new LibraryError(`首页背景音乐最多 ${BGM_LIMIT} 首，请先删除其他歌曲`, 'HOME_BGM_LIMIT_REACHED', 400);
    }
    let detail;
    try {
      detail = await music.getSongDetail(neteaseId);
    } catch (error) {
      throw new LibraryError(error?.message || '无法从网易云读取歌曲信息', error?.code || 'HOME_BGM_DETAIL_FAILED', 502);
    }
    if (!detail || !detail.name) throw new LibraryError('网易云未返回有效的歌曲信息', 'HOME_BGM_NOT_FOUND', 404);
    const duration = Number(detail.duration) || 0;
    if (duration < HOME_BGM_MIN_DURATION_MS) {
      throw new LibraryError('歌曲时长不足 90 秒，不能作为首页音乐', 'HOME_BGM_TOO_SHORT', 400);
    }
    const getUrl = typeof music.getPlayableBgmUrl === 'function'
      ? music.getPlayableBgmUrl.bind(music)
      : music.getPlayableSongUrl.bind(music);
    try {
      await getUrl(neteaseId, { force: true });
    } catch (error) {
      throw new LibraryError('这首歌当前无法完整播放（需要至少 90 秒），请换一首或稍后再试', 'HOME_BGM_NOT_PLAYABLE', 400);
    }
    const now = Date.now();
    const result = db.prepare(`
      INSERT INTO home_bgm_songs (netease_id, name, artist_name, album, cover, duration, enabled, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
    `).run(neteaseId, detail.name, detail.artistName || '', detail.album || '', detail.cover || '', duration, now, now);
    return getHomeBgm(Number(result.lastInsertRowid));
  }

  function setHomeBgmEnabled(id, enabled) {
    const song = getHomeBgm(id);
    db.prepare('UPDATE home_bgm_songs SET enabled = ?, updated_at = ? WHERE id = ?')
      .run(enabled ? 1 : 0, Date.now(), song.id);
    return getHomeBgm(song.id);
  }

  function removeHomeBgm(id) {
    const song = getHomeBgm(id);
    db.prepare('DELETE FROM home_bgm_songs WHERE id = ?').run(song.id);
    return song;
  }

  // 返回 { [neteaseArtistId]: songs[] }，仅包含管理员已分配过本地歌曲的音乐人。
  function getLocalArtistSongMap() {
    const rows = db.prepare(`
      SELECT s.netease_id, s.name, s.album, s.cover, s.duration, a.id AS artist_id, a.netease_id AS artist_netease_id, a.name AS artist_name
      FROM songs s
      JOIN song_artists sa ON sa.song_id = s.id
      JOIN artists a ON a.id = sa.artist_id
      WHERE s.status = 'active' AND a.status = 'verified'
      ORDER BY s.is_bgm DESC, s.id DESC
    `).all();
    const map = new Map();
    for (const row of rows) {
      const key = String(row.artist_netease_id || '');
      if (!key) continue;
      const list = map.get(key) || [];
      list.push({
        id: String(row.netease_id),
        name: row.name,
        artistName: row.artist_name,
        album: row.album || '',
        cover: row.cover || '',
        duration: Number(row.duration) || 0,
      });
      map.set(key, list);
    }
    return map;
  }

  function getArtistLocalSongs(artist) {
    if (!artist || !artist.neteaseId) return [];
    return getLocalArtistSongMap().get(String(artist.neteaseId)) || [];
  }

  function createFeedback(userId, { category, content } = {}) {
    const uid = Number(userId);
    if (!Number.isInteger(uid) || uid <= 0) throw new LibraryError('请先登录后再提交反馈', 'UNAUTHENTICATED', 401);
    const cleanCategory = String(category || '').trim() || '问题';
    if (!FEEDBACK_CATEGORIES.includes(cleanCategory)) {
      throw new LibraryError('反馈类型不正确，请选择问题、建议或音乐人', 'INVALID_FEEDBACK_CATEGORY', 400);
    }
    const text = String(content || '').trim();
    if (charLength(text) < 5) throw new LibraryError('反馈内容至少写 5 个字', 'FEEDBACK_TOO_SHORT', 400);
    if (charLength(text) > 1000) throw new LibraryError('反馈内容最多 1000 个字', 'FEEDBACK_TOO_LONG', 400);
    const now = Date.now();
    const recent = Number(db.prepare('SELECT COUNT(*) AS n FROM feedback WHERE user_id = ? AND created_at > ?').get(uid, now - FEEDBACK_WINDOW_MS)?.n) || 0;
    if (recent >= FEEDBACK_MAX_PER_WINDOW) throw new LibraryError('反馈提交过于频繁，请稍后再试', 'FEEDBACK_RATE_LIMITED', 429);
    const result = db.prepare(`
      INSERT INTO feedback (user_id, category, content, status, created_at, updated_at)
      VALUES (?, ?, ?, 'pending', ?, ?)
    `).run(uid, cleanCategory, text, now, now);
    return toFeedback(db.prepare('SELECT f.*, u.nickname FROM feedback f LEFT JOIN users u ON u.id = f.user_id WHERE f.id = ?').get(result.lastInsertRowid));
  }

  function toFeedback(row) {
    if (!row) return null;
    return {
      id: Number(row.id),
      userId: row.user_id ? Number(row.user_id) : null,
      nickname: row.nickname || '',
      category: row.category || '问题',
      content: row.content,
      adminReply: row.admin_reply || '',
      repliedBy: row.replied_by || '',
      repliedAt: row.replied_at ? Number(row.replied_at) : null,
      status: row.status,
      createdAt: Number(row.created_at) || 0,
      updatedAt: Number(row.updated_at) || 0,
    };
  }

  function listFeedback({ status = '', category = '', userId = null, limit = 200 } = {}) {
    const cleanStatus = ['pending', 'replied'].includes(status) ? status : '';
    const cleanCategory = FEEDBACK_CATEGORIES.includes(category) ? category : '';
    const clauses = [];
    const params = [];
    if (cleanStatus) {
      clauses.push('f.status = ?');
      params.push(cleanStatus);
    }
    if (cleanCategory) {
      clauses.push('f.category = ?');
      params.push(cleanCategory);
    }
    if (userId !== null && userId !== undefined) {
      const uid = Number(userId);
      if (!Number.isInteger(uid) || uid <= 0) return [];
      clauses.push('f.user_id = ?');
      params.push(uid);
    }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const order = userId === null || userId === undefined
      ? "ORDER BY CASE f.status WHEN 'pending' THEN 0 ELSE 1 END, f.created_at DESC, f.id DESC"
      : 'ORDER BY f.created_at DESC, f.id DESC';
    const max = Math.max(1, Math.min(500, Number(limit) || 200));
    const rows = db.prepare(`
      SELECT f.*, u.nickname FROM feedback f LEFT JOIN users u ON u.id = f.user_id
      ${where} ${order} LIMIT ${max}
    `).all(...params);
    return rows.map(toFeedback);
  }

  function getFeedbackStats() {
    const rows = db.prepare('SELECT status, COUNT(*) AS n FROM feedback GROUP BY status').all();
    const stats = { pending: 0, replied: 0, total: 0 };
    for (const row of rows) {
      const n = Number(row.n) || 0;
      stats[row.status] = n;
      stats.total += n;
    }
    return stats;
  }

  function replyFeedback(id, reply, repliedBy = 'admin') {
    const fid = Number(id);
    const row = db.prepare('SELECT * FROM feedback WHERE id = ?').get(fid);
    if (!row) throw new LibraryError('反馈不存在', 'FEEDBACK_NOT_FOUND', 404);
    const text = String(reply || '').trim();
    if (charLength(text) < 1) throw new LibraryError('请填写回复内容', 'REPLY_EMPTY', 400);
    if (charLength(text) > 1000) throw new LibraryError('回复内容最多 1000 个字', 'REPLY_TOO_LONG', 400);
    const now = Date.now();
    db.prepare("UPDATE feedback SET admin_reply = ?, replied_by = ?, replied_at = ?, status = 'replied', updated_at = ? WHERE id = ?")
      .run(text, String(repliedBy || 'admin').slice(0, 60), now, now, fid);
    return toFeedback(db.prepare('SELECT f.*, u.nickname FROM feedback f LEFT JOIN users u ON u.id = f.user_id WHERE f.id = ?').get(fid));
  }

  function deleteFeedback(id, { userId = null } = {}) {
    const fid = Number(id);
    const row = db.prepare('SELECT * FROM feedback WHERE id = ?').get(fid);
    if (!row) throw new LibraryError('反馈不存在', 'FEEDBACK_NOT_FOUND', 404);
    if (userId !== null && Number(row.user_id) !== Number(userId)) {
      throw new LibraryError('只能删除自己的反馈', 'FEEDBACK_FORBIDDEN', 403);
    }
    db.prepare('DELETE FROM feedback WHERE id = ?').run(fid);
    return toFeedback(row);
  }

  return {
    getSetting,
    setSetting,
    getBotDifficulty,
    setBotDifficulty,
    getBotDifficultyView,
    listSongs,
    addSong,
    updateSongArtists,
    setBgm,
    removeSong,
    listBgm,
    listHomeBgm,
    getHomeBgm,
    addHomeBgmSong,
    setHomeBgmEnabled,
    removeHomeBgm,
    getLocalArtistSongMap,
    getArtistLocalSongs,
    createFeedback,
    listFeedback,
    getFeedbackStats,
    replyFeedback,
    deleteFeedback,
    _resolveSongId: resolveSongId,
  };
}

module.exports = {
  LibraryError,
  BOT_DIFFICULTIES,
  FEEDBACK_CATEGORIES,
  createLibrary,
  resolveSongId,
};
