'use strict';

const defaultConfig = require('./config');
const defaultMusic = require('./music');
const { ArtistLinkError, resolveArtistShareLink } = require('./artist-link');

class ArtistError extends Error {
  constructor(message, code = 'ARTIST_ERROR', status = 400) {
    super(message);
    this.name = 'ArtistError';
    this.code = code;
    this.status = status;
  }
}

function normalizeArtistName(raw) {
  if (typeof raw !== 'string') return '';
  const clean = Array.from(raw).filter((ch) => {
    const code = ch.charCodeAt(0);
    return code >= 32 && code !== 127;
  }).join('');
  return clean
    .replace(/[　 ]+/g, ' ')
    .trim();
}

function normalizeArtistKey(raw) {
  return normalizeArtistName(raw).toLowerCase();
}

function isUniqueError(error) {
  return Boolean(
    error &&
      String(error.name || error.code || '').toLowerCase().includes('sqlite') &&
      String(error.message || '').includes('UNIQUE constraint failed')
  );
}

function safeAliasList(raw) {
  if (Array.isArray(raw)) return raw.map((item) => String(item || '').trim()).filter(Boolean);
  if (typeof raw !== 'string' || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map((item) => String(item || '').trim()).filter(Boolean) : [];
  } catch {
    return raw.split(/[,，]/).map((item) => item.trim()).filter(Boolean);
  }
}

function metadataFromDetail(detail) {
  const rawAvatar = String(detail?.avatar || '').trim();
  let avatar = rawAvatar;
  if (avatar.startsWith('//')) avatar = `https:${avatar}`;
  else if (avatar.startsWith('http://')) avatar = `https://${avatar.slice(7)}`;
  const alias = Array.isArray(detail?.alias)
    ? detail.alias.map((item) => String(item || '').trim()).filter(Boolean)
    : [];
  return {
    avatar,
    alias: JSON.stringify([...new Set(alias)]),
    briefDesc: String(detail?.briefDesc || '').trim().slice(0, 1000),
    musicSize: Math.max(0, Number(detail?.musicSize) || 0),
    albumSize: Math.max(0, Number(detail?.albumSize) || 0),
  };
}

/**
 * 音乐人名册：SQLite artists 表是运行时唯一数据源。
 * - 仅当 artists 表完全为空时，把 config.ARTIST_POOL 写入 source='seed'（JS 种子只负责首次建库）；
 * - 管理员通过网易云分享链接/ID 导入，写入 source='admin'；
 * - 删除采用 status='deleted' 软删除，避免重启后种子回灌；
 * - 头像等资料在导入时写入；历史种子由 refreshMetadata() 后台补齐。
 */
function createArtistStore({ db, config = defaultConfig, music = defaultMusic, logger = console } = {}) {
  if (!db) throw new Error('createArtistStore 需要数据库连接');

  db.exec(`
    CREATE TABLE IF NOT EXISTS artists (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      name_key TEXT NOT NULL UNIQUE,
      netease_id TEXT NOT NULL UNIQUE,
      source TEXT NOT NULL DEFAULT 'seed',
      status TEXT NOT NULL DEFAULT 'verified',
      submitted_by INTEGER,
      created_at INTEGER NOT NULL,
      verified_at INTEGER,
      avatar TEXT NOT NULL DEFAULT '',
      alias TEXT NOT NULL DEFAULT '[]',
      brief_desc TEXT NOT NULL DEFAULT '',
      music_size INTEGER NOT NULL DEFAULT 0,
      album_size INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_artists_status ON artists(status, id);
  `);

  // 兼容上一版数据库：给旧表增加资料字段。
  const columns = new Set(db.prepare('PRAGMA table_info(artists)').all().map((column) => column.name));
  const additions = [
    ['avatar', "TEXT NOT NULL DEFAULT ''"],
    ['alias', "TEXT NOT NULL DEFAULT '[]'"],
    ['brief_desc', "TEXT NOT NULL DEFAULT ''"],
    ['music_size', 'INTEGER NOT NULL DEFAULT 0'],
    ['album_size', 'INTEGER NOT NULL DEFAULT 0'],
    ['updated_at', 'INTEGER NOT NULL DEFAULT 0'],
  ];
  for (const [name, ddl] of additions) {
    if (!columns.has(name)) db.exec(`ALTER TABLE artists ADD COLUMN ${name} ${ddl}`);
  }

  const stmt = {
    byNameKey: db.prepare('SELECT * FROM artists WHERE name_key = ?'),
    byNeteaseId: db.prepare('SELECT * FROM artists WHERE netease_id = ?'),
    byId: db.prepare('SELECT * FROM artists WHERE id = ?'),
    countAll: db.prepare('SELECT COUNT(*) AS n FROM artists'),
    countActive: db.prepare("SELECT COUNT(*) AS n FROM artists WHERE status = 'verified'"),
    listActive: db.prepare("SELECT * FROM artists WHERE status = 'verified' ORDER BY id ASC"),
    listMissingMetadata: db.prepare("SELECT * FROM artists WHERE status = 'verified' AND updated_at = 0 ORDER BY id ASC"),
    insert: db.prepare(`
      INSERT INTO artists (
        name, name_key, netease_id, source, status, submitted_by, created_at, verified_at,
        avatar, alias, brief_desc, music_size, album_size, updated_at
      )
      VALUES (?, ?, ?, ?, 'verified', ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `),
    updateMetadata: db.prepare(`
      UPDATE artists
      SET avatar = ?, alias = ?, brief_desc = ?, music_size = ?, album_size = ?, updated_at = ?
      WHERE id = ?
    `),
    reactivate: db.prepare(`
      UPDATE artists
      SET name = ?, name_key = ?, netease_id = ?, source = ?, status = 'verified', submitted_by = ?,
          verified_at = ?, avatar = ?, alias = ?, brief_desc = ?, music_size = ?, album_size = ?, updated_at = ?
      WHERE id = ?
    `),
    markDeleted: db.prepare("UPDATE artists SET status = 'deleted', updated_at = ? WHERE id = ? AND status = 'verified'"),
    purgeDeleted: db.prepare("DELETE FROM artists WHERE id = ? AND status = 'deleted'"),
  };

  function toPublic(row) {
    if (!row) return null;
    return {
      id: Number(row.id),
      name: row.name,
      neteaseId: row.netease_id,
      source: row.source,
      avatar: row.avatar || '',
      alias: safeAliasList(row.alias),
      briefDesc: row.brief_desc || '',
      musicSize: Number(row.music_size) || 0,
      albumSize: Number(row.album_size) || 0,
      createdAt: Number(row.created_at) || 0,
      verifiedAt: Number(row.verified_at) || 0,
      updatedAt: Number(row.updated_at) || 0,
    };
  }

  function syncSeed() {
    const existing = Number(stmt.countAll.get()?.n) || 0;
    if (existing > 0) return { seeded: false, count: existing };
    const seeds = Array.isArray(config.ARTIST_POOL) ? config.ARTIST_POOL : [];
    const now = Date.now();
    let inserted = 0;
    db.exec('BEGIN IMMEDIATE');
    try {
      for (const entry of seeds) {
        const name = normalizeArtistName(entry?.name);
        const key = normalizeArtistKey(name);
        const rawId = entry?.id ?? entry?.netease_id;
        const neteaseId = rawId === undefined || rawId === null ? '' : String(rawId).trim();
        if (!name || !key || !neteaseId) continue;
        if (stmt.byNameKey.get(key) || stmt.byNeteaseId.get(neteaseId)) continue;
        stmt.insert.run(name, key, neteaseId, 'seed', null, now, now, '', '[]', '', 0, 0, 0);
        inserted += 1;
      }
      db.exec('COMMIT');
    } catch (error) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // ignore
      }
      throw error;
    }
    return { seeded: true, count: inserted };
  }

  const seedResult = syncSeed();

  function listActive() {
    return stmt.listActive.all().map(toPublic);
  }

  function getPool() {
    return listActive().map((artist) => ({ name: artist.name, id: artist.neteaseId }));
  }

  function getStats() {
    const row = db.prepare(`
      SELECT
        COUNT(*) AS total,
        COALESCE(SUM(CASE WHEN source = 'seed' THEN 1 ELSE 0 END), 0) AS seed,
        COALESCE(SUM(CASE WHEN source = 'user' THEN 1 ELSE 0 END), 0) AS user,
        COALESCE(SUM(CASE WHEN source = 'admin' THEN 1 ELSE 0 END), 0) AS admin
      FROM artists WHERE status = 'verified'
    `).get();
    return {
      total: Number(row?.total) || 0,
      seed: Number(row?.seed) || 0,
      user: Number(row?.user) || 0,
      admin: Number(row?.admin) || 0,
    };
  }

  let refreshPromise = null;

  async function refreshMetadata({ force = false } = {}) {
    if (refreshPromise) return refreshPromise;
    refreshPromise = (async () => {
      const rows = force ? stmt.listActive.all() : stmt.listMissingMetadata.all();
      if (rows.length === 0) return { updated: 0, failed: 0, total: 0 };
      let cursor = 0;
      let updated = 0;
      let failed = 0;
      async function worker() {
        while (cursor < rows.length) {
          const row = rows[cursor];
          cursor += 1;
          try {
            const detail = await music.getArtistDetail(row.netease_id);
            const meta = metadataFromDetail(detail);
            stmt.updateMetadata.run(
              meta.avatar, meta.alias, meta.briefDesc, meta.musicSize, meta.albumSize, Date.now(), Number(row.id)
            );
            updated += 1;
          } catch (error) {
            failed += 1;
            logger.warn?.(`[artists] 更新音乐人资料失败（${row.name}）：${error.message}`);
          }
        }
      }
      await Promise.all(Array.from({ length: 4 }, () => worker()));
      return { updated, failed, total: rows.length };
    })();
    try {
      return await refreshPromise;
    } finally {
      refreshPromise = null;
    }
  }

  /**
   * 管理员导入：解析分享文本/主页/短链接中的歌手 ID，抓取资料与热门歌曲校验后入库。
   */
  async function importArtist(rawInput, { actorId = null } = {}) {
    let resolved;
    try {
      resolved = await resolveArtistShareLink(rawInput);
    } catch (error) {
      if (error instanceof ArtistLinkError) throw error;
      throw new ArtistLinkError('无法解析分享链接，请检查后重试', 'INVALID_ARTIST_LINK', 400);
    }
    const artistId = resolved.id;
    const existingById = stmt.byNeteaseId.get(artistId);
    if (existingById && existingById.status === 'verified') {
      throw new ArtistError('该音乐人已在名单中', 'ARTIST_EXISTS', 409);
    }

    let detail;
    try {
      detail = await music.getArtistDetail(artistId);
    } catch (error) {
      logger.warn?.(`[artists] 读取音乐人资料失败：${error.message}`);
      if (error?.code === 'ARTIST_NOT_FOUND' || error?.code === 'ARTIST_ID_INVALID') {
        throw new ArtistError('网易云未找到该歌手，请检查链接是否正确', 'ARTIST_NOT_FOUND', 404);
      }
      throw new ArtistError('音乐人资料服务暂时不可用，请稍后重试', 'ARTIST_LOOKUP_FAILED', 503);
    }
    const name = normalizeArtistName(detail.name);
    const key = normalizeArtistKey(name);
    if (!name || name.length > 60) {
      throw new ArtistError('网易云返回的音乐人名称无效', 'INVALID_ARTIST_NAME', 422);
    }
    const existingByName = stmt.byNameKey.get(key);
    if (existingByName && String(existingByName.netease_id) !== artistId && existingByName.status === 'verified') {
      throw new ArtistError(
        `名册中已有同名音乐人“${existingByName.name}”（网易云 ID：${existingByName.netease_id}），请先删除旧条目再导入`,
        'ARTIST_EXISTS',
        409
      );
    }

    let songs;
    try {
      songs = await music.getArtistSongs({ name, id: artistId });
    } catch (error) {
      logger.warn?.(`[artists] 读取音乐人歌曲失败：${error.message}`);
      throw new ArtistError('读取该音乐人的歌曲失败，请稍后重试', 'ARTIST_LOOKUP_FAILED', 503);
    }
    if (!Array.isArray(songs) || songs.length === 0) {
      throw new ArtistError('该音乐人暂无可用的歌曲，暂不能加入题库', 'ARTIST_NO_SONGS', 422);
    }

    // 校验期间可能已被另一个请求导入。
    const latestById = stmt.byNeteaseId.get(artistId);
    if (latestById && latestById.status === 'verified') {
      throw new ArtistError('该音乐人已在名单中', 'ARTIST_EXISTS', 409);
    }
    const latestByName = stmt.byNameKey.get(key);
    if (latestByName && String(latestByName.netease_id) !== artistId && latestByName.status === 'verified') {
      throw new ArtistError(
        `名册中已有同名音乐人“${latestByName.name}”（网易云 ID：${latestByName.netease_id}），请先删除旧条目再导入`,
        'ARTIST_EXISTS',
        409
      );
    }

    const meta = metadataFromDetail(detail);
    const now = Date.now();
    const source = 'admin';
    try {
      let rowId;
      db.exec('BEGIN IMMEDIATE');
      try {
        // 已删除行只是占位记录，不应阻止管理员重新导入。
        // 同名同 ID：恢复原行；同名不同 ID：复用已删除行写入新歌手。
        // 如果目标 ID 与目标名称各有一条不同的已删除占位行，清掉名称占位行。
        const deletedNameRow = latestByName && String(latestByName.netease_id) !== artistId ? latestByName : null;
        if (latestById && deletedNameRow && Number(deletedNameRow.id) !== Number(latestById.id)) {
          stmt.purgeDeleted.run(Number(deletedNameRow.id));
        }
        const reuseRow = latestById || deletedNameRow;
        if (reuseRow) {
          stmt.reactivate.run(
            name, key, artistId, source, actorId, now,
            meta.avatar, meta.alias, meta.briefDesc, meta.musicSize, meta.albumSize, now,
            Number(reuseRow.id)
          );
          rowId = Number(reuseRow.id);
        } else {
          const result = stmt.insert.run(
            name, key, artistId, source, actorId, now, now,
            meta.avatar, meta.alias, meta.briefDesc, meta.musicSize, meta.albumSize, now
          );
          rowId = Number(result.lastInsertRowid);
        }
        db.exec('COMMIT');
      } catch (error) {
        try {
          db.exec('ROLLBACK');
        } catch {
          // ignore
        }
        throw error;
      }
      return { ...toPublic(stmt.byId.get(rowId)), songCount: songs.length };
    } catch (error) {
      if (isUniqueError(error)) throw new ArtistError('该音乐人已在名单中', 'ARTIST_EXISTS', 409);
      throw error;
    }
  }

  function remove(id) {
    const numericId = Number(id);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      throw new ArtistError('音乐人不存在', 'ARTIST_NOT_FOUND', 404);
    }
    const row = stmt.byId.get(numericId);
    if (!row || row.status !== 'verified') {
      throw new ArtistError('音乐人不存在或已删除', 'ARTIST_NOT_FOUND', 404);
    }
    const activeCount = Number(stmt.countActive.get()?.n) || 0;
    const minimum = Math.max(1, Number(config.QUESTION_COUNT) || 10);
    if (activeCount <= minimum) {
      throw new ArtistError(`至少需要保留 ${minimum} 位音乐人才能出题`, 'ARTIST_MINIMUM', 409);
    }
    stmt.markDeleted.run(Date.now(), numericId);
    return toPublic(stmt.byId.get(numericId));
  }

  // 旧版按名称提交（保留给已有测试/内部调用；对外入口由管理员导入替代）。
  async function submit(rawName, { userId } = {}) {
    if (!userId) throw new ArtistError('请先登录', 'UNAUTHENTICATED', 401);
    const input = normalizeArtistName(rawName);
    if (input.length < 2 || input.length > 60) {
      throw new ArtistError('请填写 2–60 个字符的音乐人名称', 'INVALID_ARTIST_NAME', 400);
    }
    const key = normalizeArtistKey(input);
    if (stmt.byNameKey.get(key)) {
      throw new ArtistError('该音乐人已在名单中', 'ARTIST_EXISTS', 409);
    }

    let candidates;
    try {
      candidates = await music.searchArtists(input, 20);
    } catch (error) {
      logger.warn?.(`[artists] 搜索音乐人失败：${error.message}`);
      throw new ArtistError('音乐人校验服务暂时不可用，请稍后重试', 'ARTIST_LOOKUP_FAILED', 503);
    }
    const exact = [];
    const seenIds = new Set();
    for (const candidate of candidates) {
      if (normalizeArtistKey(candidate.name) !== key) continue;
      if (seenIds.has(candidate.id)) continue;
      seenIds.add(candidate.id);
      exact.push(candidate);
    }
    if (exact.length === 0) {
      throw new ArtistError('网易云未找到同名音乐人，请填写完整的网易云歌手名', 'ARTIST_NOT_FOUND', 404);
    }
    if (exact.length > 1) {
      throw new ArtistError('网易云存在多个同名音乐人，请填写更完整的名称或使用歌手主页链接导入', 'ARTIST_AMBIGUOUS', 409);
    }
    const candidate = exact[0];
    if (stmt.byNeteaseId.get(candidate.id)) {
      throw new ArtistError('该音乐人已在名单中', 'ARTIST_EXISTS', 409);
    }

    let songs;
    try {
      songs = await music.getArtistSongs({ name: candidate.name, id: candidate.id });
    } catch (error) {
      logger.warn?.(`[artists] 读取音乐人歌曲失败：${error.message}`);
      throw new ArtistError('读取该音乐人的歌曲失败，请稍后重试', 'ARTIST_LOOKUP_FAILED', 503);
    }
    if (!Array.isArray(songs) || songs.length === 0) {
      throw new ArtistError('该音乐人暂无可用的歌曲，暂不能加入题库', 'ARTIST_NO_SONGS', 422);
    }
    if (stmt.byNameKey.get(normalizeArtistKey(candidate.name)) || stmt.byNeteaseId.get(candidate.id)) {
      throw new ArtistError('该音乐人已在名单中', 'ARTIST_EXISTS', 409);
    }
    const now = Date.now();
    try {
      const result = stmt.insert.run(
        candidate.name, normalizeArtistKey(candidate.name), candidate.id, 'user', userId, now, now,
        '', '[]', '', 0, 0, now
      );
      const row = stmt.byId.get(Number(result.lastInsertRowid));
      return { ...toPublic(row), songCount: songs.length };
    } catch (error) {
      if (isUniqueError(error)) throw new ArtistError('该音乐人已在名单中', 'ARTIST_EXISTS', 409);
      throw error;
    }
  }

  function close() {
    // 数据库连接由 auth 统一管理。
  }

  return {
    listActive,
    getPool,
    submit,
    importArtist,
    remove,
    refreshMetadata,
    getStats,
    syncSeed,
    close,
    _seedResult: seedResult,
  };
}

module.exports = {
  ArtistError,
  createArtistStore,
  normalizeArtistName,
  normalizeArtistKey,
};
