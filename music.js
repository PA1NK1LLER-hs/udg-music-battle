'use strict';

const config = require('./config');
const { createAudioProbe } = require('./audio-probe');

/**
 * 音乐适配层：目前对接 MFC 网易云 API（非官方）。
 * 后续换授权音源时，只需保持 getSongPool() / getSongUrl() 的返回结构。
 */

const state = {
  artistIdCache: new Map(), // normalized name -> { id, expiresAt }
  artistSongsCache: new Map(), // artistId / normalized name -> { songs, expiresAt }
  urlCache: new Map(), // songId -> { url, expiresAt }
  urlInflight: new Map(), // songId -> Promise<url>
  badSongs: new Map(), // songId -> expiresAt（短时负缓存，避免反复取到坏歌）
  catalog: null, // { value, expiresAt }
  catalogPromise: null,
  catalogVersion: 0,
  artistPoolProvider: null,
  active: 0,
  waiters: [],
};

const audioProbe = createAudioProbe({ config });

class MusicError extends Error {
  constructor(message, code = 'MUSIC_ERROR', cause) {
    super(message);
    this.name = 'MusicError';
    this.code = code;
    this.cause = cause;
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function withLimit(fn) {
  if (state.active >= config.MUSIC_MAX_CONCURRENCY) {
    await new Promise((resolve) => state.waiters.push(resolve));
  }
  state.active += 1;
  try {
    return await fn();
  } finally {
    state.active -= 1;
    const next = state.waiters.shift();
    if (next) next();
  }
}

async function requestJson(pathname, params = {}) {
  const url = new URL(config.MUSIC_API_BASE + pathname);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
  }
  let lastError;
  for (let attempt = 0; attempt <= config.MUSIC_RETRIES; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), config.MUSIC_TIMEOUT_MS);
    try {
      const response = await fetch(url, {
        signal: controller.signal,
        headers: { accept: 'application/json' },
      });
      const text = await response.text();
      let body;
      try {
        body = JSON.parse(text);
      } catch {
        throw new MusicError(`音乐接口返回非 JSON（HTTP ${response.status}）`, 'MUSIC_BAD_RESPONSE');
      }
      if (!response.ok) {
        throw new MusicError(
          `音乐接口 HTTP ${response.status}：${String(body.message || body.msg || '').slice(0, 80)}`,
          'MUSIC_HTTP_ERROR'
        );
      }
      if (body.code !== undefined && body.code !== 200) {
        throw new MusicError(
          `音乐接口业务错误 code=${body.code}：${String(body.message || body.msg || '').slice(0, 80)}`,
          'MUSIC_BUSINESS_ERROR'
        );
      }
      return body;
    } catch (error) {
      lastError =
        error && error.name === 'AbortError'
          ? new MusicError(`音乐接口超时（${config.MUSIC_TIMEOUT_MS}ms）`, 'MUSIC_TIMEOUT', error)
          : error instanceof MusicError
            ? error
            : new MusicError(`音乐接口请求失败：${error.message}`, 'MUSIC_NETWORK_ERROR', error);
      if (attempt < config.MUSIC_RETRIES) await sleep(150 * (attempt + 1));
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError;
}

const BLOCKED_TITLE_PATTERN =
  /(live|现场|演唱会|伴奏|纯音乐|翻唱|remix|dj|合唱|串烧|铃声|试听|片段|instrumental|karaoke|cover|伴奏版|演唱会版)/i;

function isEligibleSong(raw) {
  if (!raw || raw.id === undefined || raw.id === null) return false;
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (name.length < 2 || name.length > 60) return false;
  if (BLOCKED_TITLE_PATTERN.test(name)) return false;
  const rawDuration = Number(raw.duration ?? raw.dt) || 0;
  if (rawDuration > 0 && rawDuration < 45 * 1000) return false;
  return true;
}

function normalizeSong(raw) {
  const coverRaw = String(raw.al?.picUrl || '').trim();
  return {
    id: String(raw.id),
    name: String(raw.name).trim(),
    artistName: String(raw.ar?.[0]?.name || '').trim(),
    // 网易云 /song/detail 实际返回 dt（毫秒），部分测试/其他接口使用 duration。
    duration: Number(raw.duration ?? raw.dt) || 0,
    album: String(raw.al?.name || '').trim(),
    cover: coverRaw ? coverRaw.replace(/^http:\/\//i, 'https://') : '',
  };
}

function normalizeArtistKey(value) {
  return String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

async function searchArtists(keywords, limit = 10) {
  const body = await requestJson('/search', {
    type: 100,
    keywords: String(keywords || '').trim(),
    limit,
  });
  const artists = Array.isArray(body.result?.artists) ? body.result.artists : [];
  return artists
    .filter((item) => item && item.id !== undefined && item.id !== null && typeof item.name === 'string')
    .map((item) => ({
      id: String(item.id),
      name: item.name,
      alias: Array.isArray(item.alias) ? item.alias : [],
      musicSize: Number(item.musicSize) || 0,
      albumSize: Number(item.albumSize) || 0,
      fansSize: Number(item.fansSize) || 0,
    }));
}

/**
 * 严格按名称查找网易云音乐人；找不到同名账号时返回 null，绝不拿第一个模糊结果凑数。
 * 用于用户提交入口，避免把名字相近但完全无关的歌手加入题库。
 */
async function findExactArtist(name) {
  const key = normalizeArtistKey(name);
  if (!key) return null;
  const candidates = await searchArtists(name, 20);
  const exact = candidates.filter((item) => normalizeArtistKey(item.name) === key);
  if (!exact.length) return null;
  if (exact.length > 1) {
    throw new MusicError(`网易云存在多个同名歌手「${name}」，无法按名称确定身份`, 'ARTIST_AMBIGUOUS');
  }
  return exact[0];
}

async function resolveArtistId(artist) {
  if (artist.id) return String(artist.id);
  const key = normalizeArtistKey(artist.name);
  const cached = state.artistIdCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.id;
  const candidates = await searchArtists(artist.name, 20);
  const exact = candidates.filter((item) => normalizeArtistKey(item.name) === key);
  if (!exact.length) {
    throw new MusicError(`找不到歌手：${artist.name}`, 'ARTIST_NOT_FOUND');
  }
  if (exact.length > 1) {
    throw new MusicError(`网易云存在多个同名歌手「${artist.name}」，请使用指定的网易云 id`, 'ARTIST_AMBIGUOUS');
  }
  const id = String(exact[0].id);
  state.artistIdCache.set(key, {
    id,
    expiresAt: Date.now() + 24 * 60 * 60 * 1000,
  });
  return id;
}

async function getArtistSongs(artist) {
  const idKey = artist.id !== undefined && artist.id !== null && String(artist.id).trim() !== ''
    ? `id:${String(artist.id).trim()}`
    : `name:${normalizeArtistKey(artist.name)}`;
  const cached = state.artistSongsCache.get(idKey);
  if (cached && cached.expiresAt > Date.now()) return cached.songs;
  const artistId = await resolveArtistId(artist);
  const body = await requestJson('/artist/top/song', { id: artistId });
  const rawSongs = Array.isArray(body.songs) ? body.songs : [];
  const seen = new Set();
  const songs = [];
  const hotLimit = Math.max(1, Number(config.ARTIST_HOT_SONG_LIMIT) || 5);
  for (const raw of rawSongs) {
    if (!isEligibleSong(raw)) continue;
    const song = normalizeSong(raw);
    const key = song.name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    songs.push(song);
    if (songs.length >= hotLimit) break;
  }
  state.artistSongsCache.set(idKey, {
    songs,
    expiresAt: Date.now() + config.ARTIST_SONGS_TTL_MS,
  });
  return songs;
}

function normalizeImageUrl(url) {
  const raw = String(url || '').trim();
  if (!raw) return '';
  if (raw.startsWith('//')) return `https:${raw}`;
  return raw.replace(/^http:\/\//i, 'https://');
}

/**
 * 获取网易云歌手资料（头像、别名、简介等）。
 * 管理台导入歌手和给历史种子补头像时使用。
 */
async function getArtistDetail(rawId) {
  const artistId = String(rawId ?? '').trim();
  if (!/^\d{1,20}$/.test(artistId)) {
    throw new MusicError('歌手 ID 格式不正确', 'ARTIST_ID_INVALID');
  }
  const body = await requestJson('/artist/detail', { id: artistId });
  const data = body.data || {};
  const raw = data.artist || {};
  if (!raw || raw.id === undefined || raw.id === null || !String(raw.name || '').trim()) {
    throw new MusicError('网易云未找到该歌手', 'ARTIST_NOT_FOUND');
  }
  const aliases = [];
  for (const value of [...(Array.isArray(raw.alias) ? raw.alias : []), ...(Array.isArray(raw.transNames) ? raw.transNames : [])]) {
    const alias = String(value || '').trim();
    if (alias && !aliases.includes(alias)) aliases.push(alias);
  }
  return {
    id: String(raw.id),
    name: String(raw.name).trim(),
    avatar: normalizeImageUrl(raw.avatar || raw.cover || data.identify?.imageUrl || ''),
    alias: aliases,
    briefDesc: String(raw.briefDesc || '').trim(),
    musicSize: Number(raw.musicSize) || 0,
    albumSize: Number(raw.albumSize) || 0,
  };
}

async function getSongPool() {
  const catalog = await getArtistCatalog();
  const seenIds = new Set();
  const seenNames = new Set();
  const pool = [];
  for (const entry of catalog) {
    for (const song of entry.songs) {
      const nameKey = song.name.trim().toLowerCase();
      if (seenIds.has(song.id) || seenNames.has(nameKey)) continue;
      seenIds.add(song.id);
      seenNames.add(nameKey);
      pool.push(song);
    }
  }
  return pool;
}

/**
 * 本地歌手名册的完整目录：{ artist, songs }[]。
 * 目录缓存一段时间；并发调用共享同一个加载 Promise。
 */
async function getArtistCatalog({ force = false } = {}) {
  if (!force && state.catalog && state.catalog.expiresAt > Date.now()) return state.catalog.value;
  if (!force && state.catalogPromise) return state.catalogPromise;

  const version = state.catalogVersion;
  const artistPool = getArtistPool();
  let promise;
  promise = (async () => {
    const results = await Promise.allSettled(
      artistPool.map((artist) =>
        withLimit(async () => {
          try {
            return { artist, songs: await getArtistSongs(artist) };
          } catch (error) {
            console.warn(`[music] 歌手「${artist.name}」加载失败：${error.message}`);
            return null;
          }
        })
      )
    );
    const catalog = [];
    for (const result of results) {
      if (result.status !== 'fulfilled' || !result.value) continue;
      const { artist, songs } = result.value;
      if (!songs.length) continue;
      catalog.push({ artist, songs });
    }
    if (catalog.length < config.QUESTION_COUNT) {
      throw new MusicError(`可用歌手不足：需要至少 ${config.QUESTION_COUNT} 位，当前 ${catalog.length} 位`, 'CATALOG_TOO_SMALL');
    }
    // 如果加载期间名册被修改（用户提交了新歌手），不要把旧结果写回缓存。
    if (version === state.catalogVersion) {
      state.catalog = { value: catalog, expiresAt: Date.now() + config.ARTIST_CATALOG_TTL_MS };
    }
    return catalog;
  })();
  state.catalogPromise = promise;
  try {
    return await promise;
  } finally {
    if (state.catalogPromise === promise) state.catalogPromise = null;
  }
}

function getArtistPool() {
  if (state.artistPoolProvider) {
    try {
      const provided = state.artistPoolProvider();
      if (Array.isArray(provided)) {
        // 运行时名册以 SQLite 为唯一数据源；即使管理员把名册清空，也不应悄悄回退到 JS 种子。
        return provided
          .map((item) => ({
            name: String(item?.name || '').trim(),
            id: item?.id ?? item?.netease_id ?? item?.neteaseId,
          }))
          .filter((item) => item.name && item.id !== undefined && item.id !== null && item.id !== '');
      }
    } catch (error) {
      console.warn(`[music] 读取音乐人名册失败：${error.message}`);
      return [];
    }
  }
  return config.ARTIST_POOL;
}

function setArtistPoolProvider(provider) {
  state.artistPoolProvider = typeof provider === 'function' ? provider : null;
  state.catalog = null;
  state.catalogPromise = null;
  state.catalogVersion += 1;
}

function invalidateArtistCatalog() {
  state.catalog = null;
  state.catalogPromise = null;
  state.catalogVersion += 1;
}

function normalizeAudioUrl(url) {
  if (!url || typeof url !== 'string') return '';
  if (config.FORCE_HTTPS_AUDIO && url.startsWith('http://')) return 'https://' + url.slice('http://'.length);
  return url;
}

async function getSongUrl(songId, { force = false } = {}) {
  const key = String(songId);
  const cached = state.urlCache.get(key);
  if (!force && cached && cached.expiresAt > Date.now()) return cached.url;
  if (force) state.urlCache.delete(key);
  const pending = state.urlInflight.get(key);
  if (pending) return pending;

  let promise;
  promise = (async () => {
    let body;
    try {
      body = await requestJson('/song/url/v1', { id: key, level: 'standard' });
    } catch (error) {
      // 部分 MFC 版本/部署没有可用的 xeapi 公钥，/song/url/v1 会返回 404；
      // 回退到经典接口（128kbps），生产仍优先使用 v1。
      if (error?.code !== 'MUSIC_HTTP_ERROR' || !/HTTP 404/.test(error.message)) throw error;
      body = await requestJson('/song/url', { id: key, br: 128000 });
    }
    const item = Array.isArray(body.data) ? body.data.find((entry) => String(entry.id) === key) || body.data[0] : null;
    const url = normalizeAudioUrl(item?.url);
    if (!url) {
      throw new MusicError(`歌曲 ${key} 没有可用试听链接`, 'SONG_URL_MISSING');
    }
    state.urlCache.set(key, { url, expiresAt: Date.now() + config.SONG_URL_TTL_MS });
    if (state.urlCache.size > config.SONG_URL_CACHE_MAX) {
      const oldest = state.urlCache.keys().next().value;
      if (oldest !== undefined) state.urlCache.delete(oldest);
    }
    return url;
  })();
  state.urlInflight.set(key, promise);
  try {
    return await promise;
  } finally {
    if (state.urlInflight.get(key) === promise) state.urlInflight.delete(key);
  }
}

/**
 * 取一个已确认可播放的音频地址。
 * 先取 MFC 链接，再对音频 CDN 做 Range 探测；探测失败会清掉该曲的 URL 缓存。
 * 返回给前端的 URL 必须经过这里（浏览器仍保留 audio_error 作为最后兜底）。
 */
async function getPlayableSongUrl(songId, { force = false } = {}) {
  const key = String(songId);
  const url = await getSongUrl(key, { force });
  if (!config.AUDIO_PROBE_ENABLED) return url;
  const result = await audioProbe.checkUrl(url, { force });
  if (!result.ok) {
    state.urlCache.delete(key);
    throw new MusicError(`歌曲 ${key} 音频不可用（${result.reason}）`, 'AUDIO_PROBE_FAILED');
  }
  return url;
}

// 首页 BGM 必须完整播放：额外要求音频探测确认至少 90 秒，避免把试听片段当作整首歌。
const HOME_BGM_MIN_DURATION_SECONDS = 90;

async function getPlayableBgmUrl(songId, { force = false } = {}) {
  const key = String(songId);
  const url = await getSongUrl(key, { force });
  if (!config.AUDIO_PROBE_ENABLED) return url;
  const result = await audioProbe.checkUrl(url, { force, minDurationSeconds: HOME_BGM_MIN_DURATION_SECONDS });
  if (!result.ok) {
    state.urlCache.delete(key);
    throw new MusicError(
      `歌曲 ${key} 不满足首页音乐播放要求（${result.reason}）`,
      result.reason === 'duration_too_short' ? 'BGM_DURATION_TOO_SHORT' : 'AUDIO_PROBE_FAILED'
    );
  }
  return url;
}

async function getSongDetail(songId) {
  const id = String(songId || '').trim();
  if (!/^\d{1,20}$/.test(id) || id === '0') {
    throw new MusicError('歌曲 ID 不合法', 'SONG_ID_INVALID');
  }
  const body = await requestJson('/song/detail', { ids: id });
  const raw = Array.isArray(body.songs) ? body.songs[0] : null;
  if (!raw) throw new MusicError('网易云未找到这首歌', 'SONG_NOT_FOUND');
  return normalizeSong(raw);
}

function markSongBad(songId, ttlMs = config.AUDIO_PROBE_NEGATIVE_TTL_MS) {
  const key = String(songId);
  const ttl = Math.max(1000, Number(ttlMs) || 60000);
  state.badSongs.set(key, Date.now() + ttl);
  if (state.badSongs.size > 2000) {
    const oldest = state.badSongs.keys().next().value;
    if (oldest !== undefined) state.badSongs.delete(oldest);
  }
}

function isSongBad(songId) {
  const key = String(songId);
  const expiresAt = state.badSongs.get(key);
  if (!expiresAt) return false;
  if (expiresAt <= Date.now()) {
    state.badSongs.delete(key);
    return false;
  }
  return true;
}

function clearSongBad(songId) {
  state.badSongs.delete(String(songId));
}

module.exports = {
  MusicError,
  getSongPool,
  getArtistCatalog,
  getSongUrl,
  getPlayableSongUrl,
  getPlayableBgmUrl,
  getSongDetail,
  audioProbe,
  markSongBad,
  isSongBad,
  clearSongBad,
  getArtistSongs,
  getArtistDetail,
  searchArtists,
  findExactArtist,
  resolveArtistId,
  getArtistPool,
  setArtistPoolProvider,
  invalidateArtistCatalog,
  isEligibleSong,
  normalizeAudioUrl,
  normalizeImageUrl,
  _state: state,
};
