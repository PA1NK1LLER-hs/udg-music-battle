'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const net = require('net');
const { DatabaseSync } = require('node:sqlite');
const defaultConfig = require('./config');
const { validateNickname, validateProfile, validatePassword } = require('./validation');

let geoip = null;
try {
  // 离线 GeoLite2 数据；未安装时仍可启动，地区显示“未知”。
  geoip = require('geoip-lite');
} catch {
  geoip = null;
}

const PROVINCE_NAMES = {
  BJ: '北京',
  TJ: '天津',
  HE: '河北',
  SX: '山西',
  NM: '内蒙古',
  LN: '辽宁',
  JL: '吉林',
  HL: '黑龙江',
  SH: '上海',
  JS: '江苏',
  ZJ: '浙江',
  AH: '安徽',
  FJ: '福建',
  JX: '江西',
  SD: '山东',
  HA: '河南',
  HB: '湖北',
  HN: '湖南',
  GD: '广东',
  GX: '广西',
  HI: '海南',
  CQ: '重庆',
  SC: '四川',
  GZ: '贵州',
  YN: '云南',
  XZ: '西藏',
  SN: '陕西',
  GS: '甘肃',
  QH: '青海',
  NX: '宁夏',
  XJ: '新疆',
  TW: '台湾',
  HK: '香港',
  MO: '澳门',
};

const CITY_PROVINCE = {
  Beijing: '北京',
  Shanghai: '上海',
  Tianjin: '天津',
  Chongqing: '重庆',
  Guangzhou: '广东',
  Shenzhen: '广东',
  Dongguan: '广东',
  Foshan: '广东',
  Zhuhai: '广东',
  Hangzhou: '浙江',
  Ningbo: '浙江',
  Wenzhou: '浙江',
  Nanjing: '江苏',
  Suzhou: '江苏',
  Wuxi: '江苏',
  Wuhan: '湖北',
  Chengdu: '四川',
  "Xi'an": '陕西',
  Xian: '陕西',
  Changsha: '湖南',
  Zhengzhou: '河南',
  Jinan: '山东',
  Qingdao: '山东',
  Shenyang: '辽宁',
  Dalian: '辽宁',
  Harbin: '黑龙江',
  Changchun: '吉林',
  Fuzhou: '福建',
  Xiamen: '福建',
  Hefei: '安徽',
  Nanchang: '江西',
  Kunming: '云南',
  Guiyang: '贵州',
  Nanning: '广西',
  Haikou: '海南',
  Taiyuan: '山西',
  Shijiazhuang: '河北',
  Hohhot: '内蒙古',
  Urumqi: '新疆',
  Lanzhou: '甘肃',
  Xining: '青海',
  Yinchuan: '宁夏',
  Lhasa: '西藏',
};

const regionDisplayNames = (() => {
  try {
    return new Intl.DisplayNames(['zh-CN'], { type: 'region' });
  } catch {
    return null;
  }
})();

function normalizeIp(raw) {
  if (typeof raw !== 'string') return '';
  let ip = raw.trim();
  if (!ip) return '';
  // 处理 [IPv6]:port、IPv6 zone id、IPv4-mapped IPv6
  if (ip.startsWith('[')) {
    const end = ip.indexOf(']');
    if (end > 0) ip = ip.slice(1, end);
  } else if (/^\d{1,3}(?:\.\d{1,3}){3}:\d+$/.test(ip)) {
    ip = ip.slice(0, ip.lastIndexOf(':'));
  }
  const zone = ip.indexOf('%');
  if (zone >= 0) ip = ip.slice(0, zone);
  if (ip.toLowerCase().startsWith('::ffff:')) ip = ip.slice(7);
  return ip;
}

function regionFromIp(rawIp, config = defaultConfig) {
  if (config.REGION_OVERRIDE) return String(config.REGION_OVERRIDE);
  const ip = normalizeIp(rawIp);
  if (!ip || !geoip) return '未知';
  let hit = null;
  try {
    hit = geoip.lookup(ip);
  } catch {
    hit = null;
  }
  if (!hit || !hit.country) return '未知';
  const country = String(hit.country).toUpperCase();
  if (country === 'CN') {
    const code = String(hit.region || '').toUpperCase();
    if (PROVINCE_NAMES[code]) return PROVINCE_NAMES[code];
    const city = String(hit.city || '').trim();
    if (city && CITY_PROVINCE[city]) return CITY_PROVINCE[city];
    // 少数 GeoLite 数据会直接给出中文省名
    if (/^[\u4e00-\u9fff]{2,8}$/.test(code)) return code;
    return '未知';
  }
  if (country === 'HK') return '香港';
  if (country === 'MO') return '澳门';
  if (country === 'TW') return '台湾';
  if (regionDisplayNames) {
    try {
      const name = regionDisplayNames.of(country);
      if (name) return name;
    } catch {
      // ignore
    }
  }
  return '未知';
}

function getClientIp(req, config = defaultConfig) {
  if (!req) return '';
  let ip = req.socket?.remoteAddress || req.connection?.remoteAddress || '';
  if (config.TRUST_PROXY) {
    const forwarded = req.headers?.['x-forwarded-for'];
    const header = Array.isArray(forwarded) ? forwarded.join(',') : forwarded;
    if (typeof header === 'string' && header.trim()) {
      // 只信任可信代理写在最右侧的客户端地址。若代理采用追加方式，
      // 左侧可能是客户端伪造的 X-Forwarded-For，不能取第一个。
      const entries = header.split(',').map((entry) => entry.trim()).filter(Boolean);
      const candidate = normalizeIp(entries[entries.length - 1] || '');
      if (net.isIP(candidate)) ip = candidate;
    }
  }
  const normalized = normalizeIp(ip);
  return net.isIP(normalized) ? normalized : '';
}

class AuthError extends Error {
  constructor(message, code = 'AUTH_ERROR', status = 400) {
    super(message);
    this.name = 'AuthError';
    this.code = code;
    this.status = status;
  }
}

function scryptAsync(password, salt) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 }, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

function isUniqueError(error) {
  return Boolean(error && (error.code === 'ERR_SQLITE_ERROR' || /sqlite/i.test(String(error.name || ''))) &&
    /UNIQUE constraint failed/i.test(String(error.message || '')));
}

function winRateOf(row) {
  if (!row || !row.games_played) return 0;
  return Math.round((row.wins / row.games_played) * 1000) / 10;
}

function rankScoreOf(row, sampleWeight = 2) {
  if (!row || !row.games_played) return 0;
  const weight = Math.max(0, Number.isFinite(Number(sampleWeight)) ? Number(sampleWeight) : 2);
  return Math.round(((row.wins * 100) / (row.games_played + weight)) * 10) / 10;
}

function toPublicUser(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    nickname: row.nickname,
    age: Number(row.age),
    gender: row.gender,
    wechat: row.wechat || '',
    region: row.region || '未知',
    gamesPlayed: Number(row.games_played) || 0,
    wins: Number(row.wins) || 0,
    winRate: winRateOf(row),
    createdAt: Number(row.created_at) || 0,
  };
}

function toPublicProfile(row) {
  if (!row) return null;
  const { wechat: _wechat, ...profile } = toPublicUser(row);
  return profile;
}

function createAuth({ config = defaultConfig, dbPath = config.DB_PATH, geo = geoip } = {}) {
  if (!dbPath) throw new Error('缺少数据库路径 DB_PATH');
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA busy_timeout = 5000;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nickname TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      password_salt TEXT NOT NULL,
      age INTEGER NOT NULL,
      gender TEXT NOT NULL,
      wechat TEXT NOT NULL DEFAULT '',
      region TEXT NOT NULL DEFAULT '未知',
      games_played INTEGER NOT NULL DEFAULT 0,
      wins INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_users_leaderboard ON users(games_played, wins);
    CREATE TABLE IF NOT EXISTS friend_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      from_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      to_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'accepted')),
      created_at INTEGER NOT NULL,
      responded_at INTEGER,
      UNIQUE(from_user_id, to_user_id),
      CHECK(from_user_id <> to_user_id)
    );
    CREATE INDEX IF NOT EXISTS idx_friend_requests_to ON friend_requests(to_user_id, status);
    CREATE TABLE IF NOT EXISTS friendships (
      user_low INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      user_high INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at INTEGER NOT NULL,
      PRIMARY KEY(user_low, user_high),
      CHECK(user_low < user_high)
    );
    CREATE INDEX IF NOT EXISTS idx_friendships_high ON friendships(user_high);
    CREATE TABLE IF NOT EXISTS match_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      opponent_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      opponent_name TEXT NOT NULL DEFAULT '',
      your_score INTEGER NOT NULL DEFAULT 0,
      opponent_score INTEGER NOT NULL DEFAULT 0,
      result TEXT NOT NULL CHECK(result IN ('win', 'loss', 'draw')),
      forfeit INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_match_history_user ON match_history(user_id, created_at, id);
  `);

  const stmt = {
    byId: db.prepare('SELECT * FROM users WHERE id = ?'),
    byNickname: db.prepare('SELECT * FROM users WHERE nickname = ?'),
    insert: db.prepare(`
      INSERT INTO users (nickname, password_hash, password_salt, age, gender, wechat, region, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `),
    updateRegion: db.prepare('UPDATE users SET region = ?, updated_at = ? WHERE id = ?'),
    updateProfile: db.prepare(`
      UPDATE users SET nickname = ?, age = ?, gender = ?, wechat = ?, updated_at = ? WHERE id = ?
    `),
    recordGame: db.prepare('UPDATE users SET games_played = games_played + 1, wins = wins + ?, updated_at = ? WHERE id = ?'),
    insertMatch: db.prepare(`
      INSERT INTO match_history (user_id, opponent_id, opponent_name, your_score, opponent_score, result, forfeit, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `),
    searchUsers: db.prepare(`
      SELECT * FROM users
      WHERE id <> ? AND lower(nickname) LIKE lower(?) ESCAPE '\\'
      ORDER BY nickname COLLATE NOCASE ASC
      LIMIT ?
    `),
    friendExists: db.prepare('SELECT * FROM friendships WHERE user_low = ? AND user_high = ?'),
    friendByEither: db.prepare('SELECT * FROM friendships WHERE (user_low = ? AND user_high = ?) OR (user_low = ? AND user_high = ?)'),
    insertFriend: db.prepare('INSERT OR IGNORE INTO friendships (user_low, user_high, created_at) VALUES (?, ?, ?)'),
    pendingBetween: db.prepare("SELECT * FROM friend_requests WHERE from_user_id = ? AND to_user_id = ? AND status = 'pending'"),
    pendingById: db.prepare("SELECT * FROM friend_requests WHERE id = ? AND status = 'pending'"),
    insertRequest: db.prepare("INSERT INTO friend_requests (from_user_id, to_user_id, status, created_at) VALUES (?, ?, 'pending', ?)"),
    deleteRequest: db.prepare('DELETE FROM friend_requests WHERE id = ?'),
    friendsOf: db.prepare(`
      SELECT u.*, f.created_at AS friends_since
      FROM friendships f
      JOIN users u ON u.id = CASE WHEN f.user_low = ? THEN f.user_high ELSE f.user_low END
      WHERE f.user_low = ? OR f.user_high = ?
      ORDER BY u.nickname COLLATE NOCASE ASC
    `),
    incomingRequests: db.prepare(`
      SELECT r.id AS request_id, r.created_at AS request_created_at, u.*
      FROM friend_requests r
      JOIN users u ON u.id = r.from_user_id
      WHERE r.to_user_id = ? AND r.status = 'pending'
      ORDER BY r.created_at DESC, r.id DESC
    `),
    outgoingRequests: db.prepare(`
      SELECT r.id AS request_id, r.created_at AS request_created_at, u.*
      FROM friend_requests r
      JOIN users u ON u.id = r.to_user_id
      WHERE r.from_user_id = ? AND r.status = 'pending'
      ORDER BY r.created_at DESC, r.id DESC
    `),
    matchSummaryRows: db.prepare(`
      SELECT result, your_score FROM match_history
      WHERE user_id = ?
      ORDER BY created_at ASC, id ASC
    `),
    recentMatches: db.prepare(`
      SELECT m.*, u.nickname AS opponent_current_name
      FROM match_history m
      LEFT JOIN users u ON u.id = m.opponent_id
      WHERE m.user_id = ?
      ORDER BY m.created_at DESC, m.id DESC
      LIMIT ?
    `),
  };

  function getRow(id) {
    const numericId = Number(id);
    if (!Number.isInteger(numericId) || numericId <= 0) return null;
    return stmt.byId.get(numericId) || null;
  }

  function getUser(id) {
    return toPublicUser(getRow(id));
  }

  function getPublicProfile(id) {
    return toPublicProfile(getRow(id));
  }

  function pairOf(left, right) {
    const a = Number(left);
    const b = Number(right);
    if (!Number.isInteger(a) || !Number.isInteger(b) || a <= 0 || b <= 0 || a === b) return null;
    return a < b ? [a, b] : [b, a];
  }

  function areFriends(left, right) {
    const pair = pairOf(left, right);
    if (!pair) return false;
    return Boolean(stmt.friendExists.get(pair[0], pair[1]));
  }

  function getRelationship(viewerId, targetId) {
    const viewer = Number(viewerId);
    const target = Number(targetId);
    if (!Number.isInteger(viewer) || !Number.isInteger(target) || viewer <= 0 || target <= 0) return 'none';
    if (viewer === target) return 'self';
    if (areFriends(viewer, target)) return 'friend';
    if (stmt.pendingBetween.get(viewer, target)) return 'outgoing';
    if (stmt.pendingBetween.get(target, viewer)) return 'incoming';
    return 'none';
  }

  function searchUsers(viewerId, rawQuery, { limit = 20 } = {}) {
    const viewer = Number(viewerId);
    if (!Number.isInteger(viewer) || viewer <= 0) return [];
    const query = String(rawQuery ?? '').trim();
    if (!query) return [];
    const escaped = query.replace(/[\\%_]/g, (char) => `\\${char}`);
    const lim = Math.min(30, Math.max(1, Number.isInteger(Number(limit)) ? Number(limit) : 20));
    const rows = stmt.searchUsers.all(viewer, `%${escaped}%`, lim);
    return rows.map((row) => ({
      ...toPublicProfile(row),
      relationship: getRelationship(viewer, row.id),
    }));
  }

  function getFriends(userId) {
    const id = Number(userId);
    if (!Number.isInteger(id) || id <= 0) return [];
    return stmt.friendsOf.all(id, id, id).map((row) => ({
      ...toPublicProfile(row),
      friendsSince: Number(row.friends_since) || 0,
    }));
  }

  function formatRequest(row) {
    return {
      id: Number(row.request_id),
      user: toPublicProfile(row),
      createdAt: Number(row.request_created_at) || 0,
    };
  }

  function getIncomingRequests(userId) {
    const id = Number(userId);
    if (!Number.isInteger(id) || id <= 0) return [];
    return stmt.incomingRequests.all(id).map(formatRequest);
  }

  function getOutgoingRequests(userId) {
    const id = Number(userId);
    if (!Number.isInteger(id) || id <= 0) return [];
    return stmt.outgoingRequests.all(id).map(formatRequest);
  }

  function sendFriendRequest(fromUserId, toUserId) {
    const from = Number(fromUserId);
    const to = Number(toUserId);
    if (!Number.isInteger(from) || from <= 0) throw new AuthError('请先登录', 'UNAUTHENTICATED', 401);
    if (!Number.isInteger(to) || to <= 0) throw new AuthError('用户不存在', 'USER_NOT_FOUND', 404);
    if (from === to) throw new AuthError('不能添加自己为好友', 'FRIEND_SELF', 400);
    const target = getRow(to);
    if (!target) throw new AuthError('用户不存在', 'USER_NOT_FOUND', 404);
    if (areFriends(from, to)) throw new AuthError('你们已经是好友了', 'ALREADY_FRIENDS', 409);
    const outgoing = stmt.pendingBetween.get(from, to);
    if (outgoing) throw new AuthError('好友申请已发送，等待对方回应', 'REQUEST_EXISTS', 409);
    const incoming = stmt.pendingBetween.get(to, from);
    const now = Date.now();
    if (incoming) {
      // 双方互相申请时直接成为好友，避免留下两条方向相反的待处理申请。
      const pair = pairOf(from, to);
      db.exec('BEGIN IMMEDIATE');
      try {
        stmt.insertFriend.run(pair[0], pair[1], now);
        stmt.deleteRequest.run(incoming.id);
        db.exec('COMMIT');
      } catch (error) {
        try { db.exec('ROLLBACK'); } catch { /* ignore */ }
        throw error;
      }
      return { autoAccepted: true, user: toPublicProfile(target), request: null };
    }
    let result;
    try {
      result = stmt.insertRequest.run(from, to, now);
    } catch (error) {
      if (isUniqueError(error)) throw new AuthError('好友申请已发送，等待对方回应', 'REQUEST_EXISTS', 409);
      throw error;
    }
    return {
      autoAccepted: false,
      user: toPublicProfile(target),
      request: { id: Number(result.lastInsertRowid), fromUserId: from, toUserId: to, createdAt: now },
    };
  }

  function respondFriendRequest(userId, requestId, accept) {
    const uid = Number(userId);
    const rid = Number(requestId);
    if (!Number.isInteger(uid) || uid <= 0) throw new AuthError('请先登录', 'UNAUTHENTICATED', 401);
    if (!Number.isInteger(rid) || rid <= 0) throw new AuthError('好友申请不存在或已处理', 'REQUEST_NOT_FOUND', 404);
    const row = stmt.pendingById.get(rid);
    if (!row || Number(row.to_user_id) !== uid) {
      throw new AuthError('好友申请不存在或已处理', 'REQUEST_NOT_FOUND', 404);
    }
    const sender = getRow(row.from_user_id);
    if (!sender) {
      stmt.deleteRequest.run(rid);
      throw new AuthError('用户不存在', 'USER_NOT_FOUND', 404);
    }
    const now = Date.now();
    let friendCreated = false;
    db.exec('BEGIN IMMEDIATE');
    try {
      if (accept) {
        const pair = pairOf(row.from_user_id, row.to_user_id);
        const before = stmt.friendExists.get(pair[0], pair[1]);
        stmt.insertFriend.run(pair[0], pair[1], now);
        friendCreated = !before;
      }
      stmt.deleteRequest.run(rid);
      db.exec('COMMIT');
    } catch (error) {
      try { db.exec('ROLLBACK'); } catch { /* ignore */ }
      throw error;
    }
    return {
      accepted: Boolean(accept),
      friendCreated,
      friend: accept ? toPublicProfile(sender) : null,
      user: toPublicProfile(sender),
    };
  }

  function getUserProfile(viewerId, targetId) {
    const viewer = Number(viewerId);
    const target = Number(targetId);
    if (!Number.isInteger(target) || target <= 0) throw new AuthError('用户不存在', 'USER_NOT_FOUND', 404);
    const row = getRow(target);
    if (!row) throw new AuthError('用户不存在', 'USER_NOT_FOUND', 404);
    const relationship = getRelationship(viewer, target);
    const history = stmt.matchSummaryRows.all(target);
    let bestStreak = 0;
    let currentStreak = 0;
    let totalPoints = 0;
    for (const item of history) {
      totalPoints += Number(item.your_score) || 0;
      if (item.result === 'win') {
        currentStreak += 1;
        if (currentStreak > bestStreak) bestStreak = currentStreak;
      } else {
        currentStreak = 0;
      }
    }
    let friendsSince = null;
    if (relationship === 'friend') {
      const pair = pairOf(viewer, target);
      const link = stmt.friendExists.get(pair[0], pair[1]);
      friendsSince = link ? Number(link.created_at) || 0 : null;
    }
    const recentMatches = stmt.recentMatches.all(target, 10).map((match) => ({
      id: Number(match.id),
      opponentId: match.opponent_id ? Number(match.opponent_id) : null,
      opponentName: match.opponent_current_name || match.opponent_name || '对手',
      yourScore: Number(match.your_score) || 0,
      opponentScore: Number(match.opponent_score) || 0,
      result: match.result,
      forfeit: Boolean(match.forfeit),
      createdAt: Number(match.created_at) || 0,
    }));
    return {
      user: toPublicProfile(row),
      relationship,
      friendsSince,
      stats: {
        gamesPlayed: Number(row.games_played) || 0,
        wins: Number(row.wins) || 0,
        winRate: winRateOf(row),
        bestStreak,
        totalPoints,
      },
      recentMatches,
    };
  }

  async function verifyPassword(password, row) {
    if (!row) return false;
    const salt = row.password_salt;
    const expectedHex = row.password_hash;
    if (typeof salt !== 'string' || typeof expectedHex !== 'string') return false;
    const expected = Buffer.from(expectedHex, 'hex');
    if (expected.length !== 64) return false;
    const actual = await scryptAsync(password, salt);
    return crypto.timingSafeEqual(actual, expected);
  }

  function resolveRegion(ip) {
    if (config.REGION_OVERRIDE) return String(config.REGION_OVERRIDE);
    if (!geo) return '未知';
    return regionFromIp(ip, { ...config, REGION_OVERRIDE: '' });
  }

  async function enter(input, { ip = '' } = {}) {
    const nickname = validateNickname(input?.nickname, config);
    const password = validatePassword(input?.password, config);
    const region = resolveRegion(ip);
    const rawMode = input?.mode === undefined || input?.mode === null ? '' : String(input.mode);
    if (rawMode && rawMode !== 'login' && rawMode !== 'register' && rawMode !== 'auto') {
      throw new AuthError('不支持的登录方式', 'INVALID_MODE', 400);
    }
    const mode = rawMode || 'auto';

    function validateRegistrationProfile() {
      try {
        return validateProfile(input, config);
      } catch (error) {
        throw new AuthError(error.message, error.code || 'INVALID_PROFILE', 400);
      }
    }

    async function loginExisting(existing, failureMessage) {
      const valid = await verifyPassword(password, existing);
      if (!valid) throw new AuthError(failureMessage, 'AUTH_FAILED', 409);
      if (region && region !== '未知' && region !== existing.region) {
        stmt.updateRegion.run(region, Date.now(), existing.id);
      }
      return { user: getUser(existing.id), created: false };
    }

    const existing = stmt.byNickname.get(nickname);

    if (mode === 'login') {
      // 登录入口只接受已有账号；不把新昵称静默注册。
      if (!existing) throw new AuthError('账号不存在或密码错误', 'AUTH_FAILED', 409);
      return loginExisting(existing, '账号不存在或密码错误');
    }

    if (mode === 'register') {
      // 注册入口必须补全资料，且不会把同名账号当作登录。
      const profile = validateRegistrationProfile();
      if (existing) throw new AuthError('昵称已被注册，请直接登录或更换昵称', 'NICKNAME_TAKEN', 409);
      const salt = crypto.randomBytes(16).toString('hex');
      const hash = await scryptAsync(password, salt);
      const now = Date.now();
      try {
        const result = stmt.insert.run(
          profile.nickname,
          hash.toString('hex'),
          salt,
          profile.age,
          profile.gender,
          profile.wechat,
          region,
          now,
          now
        );
        return { user: getUser(result.lastInsertRowid), created: true };
      } catch (error) {
        if (!isUniqueError(error)) throw error;
        throw new AuthError('昵称已被注册，请直接登录或更换昵称', 'NICKNAME_TAKEN', 409);
      }
    }

    // 兼容未传 mode 的旧客户端：已存在则按密码登录，不存在则自动注册。
    if (existing) return loginExisting(existing, '昵称重复或密码错误');
    const profile = validateRegistrationProfile();

    const salt = crypto.randomBytes(16).toString('hex');
    const hash = await scryptAsync(password, salt);
    const now = Date.now();
    try {
      const result = stmt.insert.run(
        profile.nickname,
        hash.toString('hex'),
        salt,
        profile.age,
        profile.gender,
        profile.wechat,
        region,
        now,
        now
      );
      return { user: getUser(result.lastInsertRowid), created: true };
    } catch (error) {
      if (!isUniqueError(error)) throw error;
      const row = stmt.byNickname.get(profile.nickname);
      return loginExisting(row, '昵称重复或密码错误');
    }
  }

  function updateProfile(userId, input) {
    const row = getRow(userId);
    if (!row) throw new AuthError('请先登录', 'UNAUTHENTICATED', 401);
    let profile;
    try {
      profile = validateProfile(input, config);
    } catch (error) {
      throw new AuthError(error.message, error.code || 'INVALID_PROFILE', 400);
    }
    const conflict = stmt.byNickname.get(profile.nickname);
    if (conflict && Number(conflict.id) !== Number(row.id)) {
      throw new AuthError('昵称已被使用', 'NICKNAME_TAKEN', 409);
    }
    try {
      stmt.updateProfile.run(profile.nickname, profile.age, profile.gender, profile.wechat, Date.now(), row.id);
    } catch (error) {
      if (isUniqueError(error)) throw new AuthError('昵称已被使用', 'NICKNAME_TAKEN', 409);
      throw error;
    }
    return getUser(row.id);
  }

  function refreshRegion(userId, ip) {
    const row = getRow(userId);
    if (!row) return null;
    const region = resolveRegion(ip);
    if (region && region !== '未知' && region !== row.region) {
      stmt.updateRegion.run(region, Date.now(), row.id);
      return getUser(row.id);
    }
    return toPublicUser(row);
  }

  function recordGame({ playerIds = [], winnerId = null, entries = [] } = {}) {
    const ids = [];
    for (const value of playerIds) {
      const id = Number(value);
      if (Number.isInteger(id) && id > 0 && !ids.includes(id)) ids.push(id);
    }
    const cleanEntries = [];
    const entryUsers = new Set();
    const validEntries = Array.isArray(entries) ? entries : [];
    for (const entry of validEntries) {
      if (!entry || typeof entry !== 'object') continue;
      const uid = Number(entry.userId);
      if (!Number.isInteger(uid) || uid <= 0 || entryUsers.has(uid)) continue;
      if (!getRow(uid)) continue;
      entryUsers.add(uid);
      if (!ids.includes(uid)) ids.push(uid);
      const oppId = Number(entry.opponentId);
      const opponentId = Number.isInteger(oppId) && oppId > 0 && oppId !== uid ? oppId : null;
      cleanEntries.push({
        userId: uid,
        opponentId,
        opponentName: String(entry.opponentName || '对手').slice(0, 60),
        yourScore: Math.max(0, Math.floor(Number(entry.yourScore) || 0)),
        opponentScore: Math.max(0, Math.floor(Number(entry.opponentScore) || 0)),
        result: ['win', 'loss', 'draw'].includes(entry.result) ? entry.result : 'draw',
        forfeit: entry.forfeit ? 1 : 0,
      });
    }
    if (ids.length === 0) return;
    const winner = Number(winnerId);
    const now = Date.now();
    db.exec('BEGIN IMMEDIATE');
    try {
      for (const id of ids) {
        stmt.recordGame.run(id === winner ? 1 : 0, now, id);
      }
      for (const entry of cleanEntries) {
        stmt.insertMatch.run(
          entry.userId,
          entry.opponentId,
          entry.opponentName,
          entry.yourScore,
          entry.opponentScore,
          entry.result,
          entry.forfeit,
          now
        );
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
  }

  function getLeaderboard({ limit = config.LEADERBOARD_LIMIT, minGames = config.LEADERBOARD_MIN_GAMES } = {}) {
    const min = Math.max(0, Number.isFinite(Number(minGames)) ? Math.floor(Number(minGames)) : config.LEADERBOARD_MIN_GAMES);
    const lim = Math.min(100, Math.max(1, Number.isFinite(Number(limit)) ? Math.floor(Number(limit)) : config.LEADERBOARD_LIMIT));
    const sampleWeight = Math.max(0, Number.isFinite(Number(config.LEADERBOARD_SAMPLE_WEIGHT)) ? Number(config.LEADERBOARD_SAMPLE_WEIGHT) : 2);
    const rows = db.prepare(`
      SELECT nickname, age, gender, region, games_played, wins
      FROM users
      WHERE games_played >= ?
      ORDER BY (CAST(wins AS REAL) * 100.0 / (games_played + ?)) DESC, games_played DESC, wins DESC, nickname COLLATE NOCASE ASC
      LIMIT ?
    `).all(min, sampleWeight, lim);
    return rows.map((row, index) => ({
      rank: index + 1,
      nickname: row.nickname,
      age: Number(row.age),
      gender: row.gender,
      region: row.region || '未知',
      gamesPlayed: Number(row.games_played) || 0,
      wins: Number(row.wins) || 0,
      winRate: winRateOf(row),
      rankScore: rankScoreOf(row, sampleWeight),
    }));
  }

  function listUsers({ query = '', limit = 300 } = {}) {
    const lim = Math.max(1, Math.min(1000, Number(limit) || 300));
    const raw = String(query || '').trim();
    let rows;
    if (!raw) {
      rows = db.prepare('SELECT * FROM users ORDER BY id DESC LIMIT ?').all(lim);
    } else {
      const escaped = raw.replace(/[\\%_]/g, '\\$&');
      const pattern = `%${escaped}%`;
      if (/^\d{1,12}$/.test(raw)) {
        rows = db.prepare("SELECT * FROM users WHERE id = ? OR nickname LIKE ? ESCAPE '\\' ORDER BY id DESC LIMIT ?").all(Number(raw), pattern, lim);
      } else {
        rows = db.prepare("SELECT * FROM users WHERE nickname LIKE ? ESCAPE '\\' ORDER BY id DESC LIMIT ?").all(pattern, lim);
      }
    }
    return rows.map((row) => ({
      ...toPublicUser(row),
      updatedAt: Number(row.updated_at) || 0,
    }));
  }

  function getStats() {
    const row = db.prepare('SELECT COUNT(*) AS users, COALESCE(SUM(games_played), 0) AS played FROM users').get();
    return {
      users: Number(row?.users) || 0,
      gamesPlayed: Math.floor((Number(row?.played) || 0) / 2),
    };
  }

  function signSession(body) {
    return crypto.createHmac('sha256', config.SESSION_SECRET).update(body).digest('base64url');
  }

  function createSessionToken(userId, now = Date.now()) {
    const expiresAt = now + config.USER_COOKIE_SECONDS * 1000;
    const body = Buffer.from(JSON.stringify({ uid: Number(userId), exp: expiresAt, iat: now })).toString('base64url');
    return { token: `${body}.${signSession(body)}`, expiresAt };
  }

  function verifySessionToken(token, now = Date.now()) {
    if (typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [body, signature] = parts;
    const expected = signSession(body);
    const a = Buffer.from(signature);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    try {
      const data = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
      if (!Number.isFinite(data.exp) || data.exp <= now) return null;
      const uid = Number(data.uid);
      return Number.isInteger(uid) && uid > 0 ? uid : null;
    } catch {
      return null;
    }
  }

  function getUserByToken(token) {
    const uid = verifySessionToken(token);
    if (!uid) return null;
    return getUser(uid);
  }

  function sameSecret(left, right) {
    const a = crypto.createHash('sha256').update(String(left ?? '')).digest();
    const b = crypto.createHash('sha256').update(String(right ?? '')).digest();
    return crypto.timingSafeEqual(a, b);
  }

  function verifyAdminCredentials(username, password) {
    const configuredUser = String(config.ADMIN_USERNAME || '');
    const configuredPassword = String(config.ADMIN_PASSWORD || '');
    if (configuredUser === '' || configuredPassword === '') return null;
    const usernameOk = sameSecret(String(username ?? ''), configuredUser);
    const passwordOk = sameSecret(String(password ?? ''), configuredPassword);
    if (!usernameOk || !passwordOk) return null;
    return { username: configuredUser };
  }

  function createAdminSessionToken(now = Date.now()) {
    const expiresAt = now + (Number(config.ADMIN_COOKIE_SECONDS) || 8 * 60 * 60) * 1000;
    const body = Buffer.from(
      JSON.stringify({ adm: true, sub: String(config.ADMIN_USERNAME || 'admin'), exp: expiresAt, iat: now })
    ).toString('base64url');
    return { token: `${body}.${signSession(body)}`, expiresAt };
  }

  function verifyAdminSessionToken(token, now = Date.now()) {
    if (typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [body, signature] = parts;
    const expected = signSession(body);
    const a = Buffer.from(signature);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    try {
      const data = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
      if (data.adm !== true) return null;
      if (!Number.isFinite(data.exp) || data.exp <= now) return null;
      const username = String(config.ADMIN_USERNAME || '');
      if (!username || String(data.sub || '') !== username) return null;
      return { username, exp: data.exp };
    } catch {
      return null;
    }
  }

  function getAdminByToken(token) {
    return verifyAdminSessionToken(token);
  }

  function close() {
    try {
      db.close();
    } catch {
      // ignore
    }
  }

  return {
    enter,
    getUser,
    getPublicProfile,
    getUserByToken,
    updateProfile,
    refreshRegion,
    recordGame,
    getLeaderboard,
    listUsers,
    getStats,
    createSessionToken,
    verifySessionToken,
    verifyAdminCredentials,
    createAdminSessionToken,
    verifyAdminSessionToken,
    getAdminByToken,
    areFriends,
    getRelationship,
    searchUsers,
    getFriends,
    getIncomingRequests,
    getOutgoingRequests,
    sendFriendRequest,
    respondFriendRequest,
    getUserProfile,
    resolveRegion,
    close,
    _db: db,
  };
}

module.exports = {
  AuthError,
  createAuth,
  regionFromIp,
  getClientIp,
  normalizeIp,
  PROVINCE_NAMES,
  CITY_PROVINCE,
};
