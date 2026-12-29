'use strict';

const http = require('http');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const { WebSocketServer } = require('ws');
const QRCode = require('qrcode');
const altchaV1 = require('altcha-lib/v1');
const config = require('./config');
const music = require('./music');
const { MusicError } = require('./music');
const { createGame } = require('./game');
const { createAuth, AuthError, getClientIp } = require('./auth');
const { createArtistStore, ArtistError } = require('./artists');
const { ArtistLinkError } = require('./artist-link');
const { createPackManager } = require('./packs');
const { createLibrary, LibraryError } = require('./library');

const app = express();
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  next();
});

app.use(express.json({ limit: '32kb' }));
app.use(express.static(path.join(__dirname, 'public')));

const auth = createAuth({ config });
const artists = createArtistStore({ db: auth._db, config, music, logger: console });
music.setArtistPoolProvider(() => artists.getPool());
const library = createLibrary({ db: auth._db, artists, music, config, logger: console });
const packs = createPackManager({ music, library, config });
const game = createGame({ config, auth, packs, library, onPresence: broadcastPresence });

app.get('/vendor/altcha.min.js', (req, res) => {
  res.sendFile(path.join(__dirname, 'node_modules/altcha/dist/main/altcha.i18n.min.js'));
});

function parseCookies(header) {
  const cookies = {};
  if (typeof header !== 'string') return cookies;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq < 0) continue;
    const key = part.slice(0, eq).trim();
    const value = part.slice(eq + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(value);
    } catch {
      cookies[key] = value;
    }
  }
  return cookies;
}

function sign(value) {
  return crypto.createHmac('sha256', config.SESSION_SECRET).update(value).digest('base64url');
}

function createPassToken(now = Date.now()) {
  const expiresAt = now + config.PASS_COOKIE_SECONDS * 1000;
  const body = Buffer.from(JSON.stringify({ exp: expiresAt, iat: now })).toString('base64url');
  return { token: `${body}.${sign(body)}`, expiresAt };
}

function verifyPassToken(token, now = Date.now()) {
  if (typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [body, signature] = parts;
  const expected = sign(body);
  const actualBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (actualBuffer.length !== expectedBuffer.length) return false;
  if (!crypto.timingSafeEqual(actualBuffer, expectedBuffer)) return false;
  try {
    const data = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    return Number.isFinite(data.exp) && data.exp > now;
  } catch {
    return false;
  }
}

function hasValidPass(req) {
  const cookies = parseCookies(req.headers.cookie);
  return verifyPassToken(cookies[config.PASS_COOKIE_NAME]);
}

function getUserFromRequest(req) {
  const cookies = parseCookies(req.headers.cookie);
  return auth.getUserByToken(cookies[config.USER_COOKIE_NAME]);
}

function getAdminFromRequest(req) {
  const cookies = parseCookies(req.headers.cookie);
  return auth.getAdminByToken(cookies[config.ADMIN_COOKIE_NAME]);
}

function requireAdmin(req, res) {
  const admin = getAdminFromRequest(req);
  if (!admin) {
    res.status(401).json({ ok: false, error: '请先登录管理员账号', code: 'ADMIN_REQUIRED' });
    return null;
  }
  return admin;
}

function safeSecretEqual(left, right) {
  const leftHash = crypto.createHash('sha256').update(String(left ?? '')).digest();
  const rightHash = crypto.createHash('sha256').update(String(right ?? '')).digest();
  return crypto.timingSafeEqual(leftHash, rightHash);
}

function createSongAdminToken(username, now = Date.now()) {
  const expiresAt = now + config.SONG_ADMIN_COOKIE_SECONDS * 1000;
  const body = Buffer.from(JSON.stringify({
    role: 'song',
    sub: username,
    exp: expiresAt,
    iat: now,
  })).toString('base64url');
  return { token: `${body}.${sign(body)}`, expiresAt };
}

function getSongAdminFromRequest(req) {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[config.SONG_ADMIN_COOKIE_NAME];
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, signature] = parts;
  const expected = sign(body);
  const actualBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (actualBuffer.length !== expectedBuffer.length) return null;
  if (!crypto.timingSafeEqual(actualBuffer, expectedBuffer)) return null;
  try {
    const data = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (data.role !== 'song' || data.exp <= Date.now()) return null;
    if (!config.SONG_ADMIN_USERNAME || data.sub !== config.SONG_ADMIN_USERNAME) return null;
    return { username: data.sub, role: 'song' };
  } catch {
    return null;
  }
}

// 歌曲维护台：主管理员或独立歌曲维护账号都可以使用名册/曲库接口。
function requireRosterAdmin(req, res) {
  const mainAdmin = getAdminFromRequest(req);
  if (mainAdmin) return { ...mainAdmin, role: 'admin' };
  const songAdmin = getSongAdminFromRequest(req);
  if (songAdmin) return songAdmin;
  res.status(401).json({ ok: false, error: '请先登录歌曲维护台或主管理员账号', code: 'ADMIN_REQUIRED' });
  return null;
}

function buildCookie(name, value, maxAge) {
  const cookie = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAge}`,
  ];
  if (config.COOKIE_SECURE) cookie.push('Secure');
  return cookie.join('; ');
}

function sendApiError(res, error) {
  if (
    error &&
    (error instanceof AuthError ||
      error instanceof ArtistError ||
      error instanceof ArtistLinkError ||
      error instanceof LibraryError ||
      error.code === 'INVALID_PROFILE' ||
      error.code === 'INVALID_PASSWORD')
  ) {
    return res.status(error.status || 400).json({ ok: false, error: error.message, code: error.code });
  }
  console.error('[server] 请求处理失败', error);
  return res.status(500).json({ ok: false, error: '服务暂时不可用' });
}

app.get('/api/health', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    ok: true,
    service: 'udg-music-battle',
    time: new Date().toISOString(),
    stats: {
      ...game.getStats(),
      packs: packs.getStats(),
      users: auth.getStats(),
      artists: artists.getStats(),
      audioProbe: music.audioProbe.getStats(),
    },
  });
});

app.get('/api/me', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const user = getUserFromRequest(req);
  const region = user ? user.region : auth.resolveRegion(getClientIp(req, config));
  res.json({
    ok: true,
    user,
    region,
    pass: hasValidPass(req),
    devSkipCaptcha: config.DEV_SKIP_CAPTCHA,
    presence: game.getPresence(),
  });
});

const adminLoginLog = new Map();

function allowAdminLogin(ip) {
  const now = Date.now();
  const windowMs = 10 * 60 * 1000;
  const max = 10;
  const key = String(ip || 'unknown');
  const recent = (adminLoginLog.get(key) || []).filter((ts) => now - ts < windowMs);
  if (recent.length >= max) {
    adminLoginLog.set(key, recent);
    return false;
  }
  recent.push(now);
  adminLoginLog.set(key, recent);
  if (adminLoginLog.size > 2000) {
    for (const [entryKey, timestamps] of adminLoginLog) {
      if (!timestamps.some((ts) => now - ts < windowMs)) adminLoginLog.delete(entryKey);
    }
  }
  return true;
}

app.post('/api/admin/login', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const ip = getClientIp(req, config) || 'unknown';
  if (!allowAdminLogin(ip)) {
    return res.status(429).json({ ok: false, error: '尝试次数过多，请稍后再试', code: 'ADMIN_RATE_LIMITED' });
  }
  const admin = auth.verifyAdminCredentials(req.body?.username, req.body?.password);
  if (!admin) {
    return res.status(401).json({ ok: false, error: '管理员账号或密码错误', code: 'ADMIN_AUTH_FAILED' });
  }
  adminLoginLog.delete(ip);
  const { token } = auth.createAdminSessionToken();
  res.setHeader('Set-Cookie', buildCookie(config.ADMIN_COOKIE_NAME, token, config.ADMIN_COOKIE_SECONDS));
  res.json({ ok: true, admin });
});

app.post('/api/admin/logout', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Set-Cookie', buildCookie(config.ADMIN_COOKIE_NAME, '', 0));
  res.json({ ok: true });
});

app.get('/api/admin/me', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const admin = requireAdmin(req, res);
  if (!admin) return;
  res.json({ ok: true, admin });
});

app.post('/api/song-admin/login', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const ip = getClientIp(req, config) || 'unknown';
  const rateKey = `song:${ip}`;
  if (!allowAdminLogin(rateKey)) {
    return res.status(429).json({ ok: false, error: '尝试次数过多，请稍后再试', code: 'SONG_ADMIN_RATE_LIMITED' });
  }
  const username = String(req.body?.username || '');
  const password = String(req.body?.password || '');
  // 主管理员也可以直接在这个入口登录，页面文案“主管理员也可进入”才成立。
  const mainAdmin = auth.verifyAdminCredentials(username, password);
  if (mainAdmin) {
    adminLoginLog.delete(rateKey);
    const { token } = auth.createAdminSessionToken();
    res.setHeader('Set-Cookie', buildCookie(config.ADMIN_COOKIE_NAME, token, config.ADMIN_COOKIE_SECONDS));
    return res.json({ ok: true, admin: { ...mainAdmin, role: 'admin' } });
  }
  if (!config.SONG_ADMIN_USERNAME || !config.SONG_ADMIN_PASSWORD) {
    return res.status(503).json({ ok: false, error: '歌曲维护台账号未启用，请联系主管理员配置', code: 'SONG_ADMIN_DISABLED' });
  }
  const ok = safeSecretEqual(username, config.SONG_ADMIN_USERNAME) &&
    safeSecretEqual(password, config.SONG_ADMIN_PASSWORD);
  if (!ok) {
    return res.status(401).json({ ok: false, error: '歌曲维护账号或密码错误', code: 'SONG_ADMIN_AUTH_FAILED' });
  }
  adminLoginLog.delete(rateKey);
  const { token } = createSongAdminToken(config.SONG_ADMIN_USERNAME);
  res.setHeader('Set-Cookie', buildCookie(config.SONG_ADMIN_COOKIE_NAME, token, config.SONG_ADMIN_COOKIE_SECONDS));
  res.json({ ok: true, admin: { username: config.SONG_ADMIN_USERNAME, role: 'song' } });
});

app.post('/api/song-admin/logout', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Set-Cookie', buildCookie(config.SONG_ADMIN_COOKIE_NAME, '', 0));
  res.json({ ok: true });
});

app.get('/api/song-admin/me', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const admin = requireRosterAdmin(req, res);
  if (!admin) return;
  res.json({ ok: true, admin });
});

app.post('/api/enter', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!hasValidPass(req)) {
    return res.status(401).json({ ok: false, error: '请先完成人机校验', code: 'CAPTCHA_REQUIRED' });
  }
  try {
    const result = await auth.enter(req.body || {}, { ip: getClientIp(req, config) });
    const { token } = auth.createSessionToken(result.user.id);
    res.setHeader('Set-Cookie', buildCookie(config.USER_COOKIE_NAME, token, config.USER_COOKIE_SECONDS));
    res.json({ ok: true, user: result.user, created: result.created });
  } catch (error) {
    sendApiError(res, error);
  }
});

function handleProfileUpdate(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const user = getUserFromRequest(req);
  if (!user) return res.status(401).json({ ok: false, error: '请先登录', code: 'UNAUTHENTICATED' });
  try {
    const updated = auth.updateProfile(user.id, req.body || {});
    res.json({ ok: true, user: updated });
  } catch (error) {
    sendApiError(res, error);
  }
}
app.patch('/api/profile', handleProfileUpdate);
app.post('/api/profile', handleProfileUpdate);

app.get('/api/profile', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const user = requireUser(req, res);
  if (!user) return;
  try {
    const profile = auth.getUserProfile(user.id, user.id);
    res.json({ ok: true, ...profile, user: withPresence(profile.user) });
  } catch (error) {
    sendApiError(res, error);
  }
});

function requireUser(req, res) {
  const user = getUserFromRequest(req);
  if (!user) {
    res.status(401).json({ ok: false, error: '请先登录', code: 'UNAUTHENTICATED' });
    return null;
  }
  return user;
}

function withPresence(user) {
  return user ? { ...user, presence: game.getUserActivity(user.id) } : null;
}

function presenceRank(item) {
  const presence = item?.presence || {};
  if (!presence.online) return 2;
  return presence.busy ? 1 : 0;
}

function notifyFriendChange(userId, type = 'friend:updated', extra = {}) {
  try {
    game.notifyUser(userId, type, extra);
  } catch {
    // 好友通知失败不影响已经完成的数据库操作。
  }
}

app.get('/api/friends', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const user = requireUser(req, res);
  if (!user) return;
  const friends = auth.getFriends(user.id)
    .map((friend) => withPresence(friend))
    .sort((left, right) => presenceRank(left) - presenceRank(right) ||
      String(left.nickname).localeCompare(String(right.nickname), 'zh-CN'));
  const incoming = auth.getIncomingRequests(user.id).map((request) => ({
    ...request,
    user: withPresence(request.user),
  }));
  const outgoing = auth.getOutgoingRequests(user.id).map((request) => ({
    ...request,
    user: withPresence(request.user),
  }));
  res.json({
    ok: true,
    friends,
    incoming,
    outgoing,
    counts: {
      friends: friends.length,
      online: friends.filter((friend) => friend.presence?.online).length,
      incoming: incoming.length,
    },
  });
});

app.get('/api/users/search', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const user = requireUser(req, res);
  if (!user) return;
  const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (Array.from(query).length > 30) {
    return res.status(400).json({ ok: false, error: '搜索内容过长', code: 'INVALID_SEARCH' });
  }
  const results = query
    ? auth.searchUsers(user.id, query, { limit: 20 }).map((result) => withPresence(result))
    : [];
  res.json({ ok: true, query, results });
});

app.get('/api/users/:id', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const viewer = requireUser(req, res);
  if (!viewer) return;
  const targetId = Number(req.params.id);
  if (!Number.isInteger(targetId) || targetId <= 0) {
    return res.status(404).json({ ok: false, error: '用户不存在', code: 'USER_NOT_FOUND' });
  }
  try {
    const profile = auth.getUserProfile(viewer.id, targetId);
    res.json({ ok: true, ...profile, user: withPresence(profile.user) });
  } catch (error) {
    sendApiError(res, error);
  }
});

app.post('/api/friends/requests', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const user = requireUser(req, res);
  if (!user) return;
  try {
    const result = auth.sendFriendRequest(user.id, Number(req.body?.userId));
    if (result.autoAccepted) {
      notifyFriendChange(user.id);
      notifyFriendChange(Number(req.body?.userId));
    } else if (result.request) {
      notifyFriendChange(Number(req.body?.userId), 'friend:request', {
        request: {
          id: result.request.id,
          user: auth.getPublicProfile(user.id),
          createdAt: result.request.createdAt,
        },
      });
    }
    res.status(result.request ? 201 : 200).json({ ok: true, ...result });
  } catch (error) {
    sendApiError(res, error);
  }
});

function handleFriendRequestResponse(accept) {
  return (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const user = requireUser(req, res);
    if (!user) return;
    try {
      const result = auth.respondFriendRequest(user.id, Number(req.params.id), accept);
      if (result.user) notifyFriendChange(result.user.id);
      notifyFriendChange(user.id);
      res.json({ ok: true, ...result });
    } catch (error) {
      sendApiError(res, error);
    }
  };
}

app.post('/api/friends/requests/:id/accept', handleFriendRequestResponse(true));
app.post('/api/friends/requests/:id/decline', handleFriendRequestResponse(false));

app.get('/api/feedback/mine', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const user = requireUser(req, res);
  if (!user) return;
  res.json({ ok: true, feedback: library.listFeedback({ userId: user.id }) });
});

app.post('/api/feedback', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const user = requireUser(req, res);
  if (!user) return;
  try {
    const feedback = library.createFeedback(user.id, req.body || {});
    res.status(201).json({ ok: true, feedback });
  } catch (error) {
    sendApiError(res, error);
  }
});

app.delete('/api/feedback/:id', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const user = requireUser(req, res);
  if (!user) return;
  try {
    const feedback = library.deleteFeedback(req.params.id, { userId: user.id });
    res.json({ ok: true, feedback });
  } catch (error) {
    sendApiError(res, error);
  }
});

app.get('/api/leaderboard', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const user = getUserFromRequest(req);
  res.json({
    ok: true,
    leaderboard: auth.getLeaderboard({
      limit: config.LEADERBOARD_LIMIT,
      minGames: config.LEADERBOARD_MIN_GAMES,
    }),
    minGames: config.LEADERBOARD_MIN_GAMES,
    sampleWeight: config.LEADERBOARD_SAMPLE_WEIGHT,
    currentUser: user ? user.nickname : null,
  });
});

app.post('/api/logout', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Set-Cookie', buildCookie(config.USER_COOKIE_NAME, '', 0));
  res.json({ ok: true });
});

app.get('/api/artists', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ ok: true, artists: artists.listActive(), stats: artists.getStats() });
});

app.get('/api/bgm', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ ok: true, songs: library.listBgm() });
});

// 首页音乐：独立于歌曲维护台的曲库与 BGM 标记。
app.get('/api/home-bgm', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const songs = library.listHomeBgm({ enabledOnly: true }).map((song) => ({
    id: song.id,
    name: song.name,
    artistName: song.artistName,
    album: song.album,
    cover: song.cover,
    duration: song.duration,
  }));
  const startIndex = songs.length ? Math.floor(Math.random() * songs.length) : 0;
  res.json({ ok: true, songs, startIndex });
});

app.get('/api/home-bgm/:id', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const song = library.getHomeBgm(req.params.id);
    if (!song.enabled) {
      return res.status(404).json({ ok: false, error: '首页音乐不存在或已停用', code: 'HOME_BGM_NOT_FOUND' });
    }
    const getUrl = typeof music.getPlayableBgmUrl === 'function'
      ? music.getPlayableBgmUrl.bind(music)
      : music.getPlayableSongUrl.bind(music);
    const url = await getUrl(song.neteaseId);
    res.json({ ok: true, id: song.id, url });
  } catch (error) {
    console.error('[server] 获取首页音乐地址失败', error?.message || error);
    res.status(error?.code === 'HOME_BGM_NOT_FOUND' ? 404 : 502).json({
      ok: false,
      error: error?.code === 'HOME_BGM_NOT_FOUND' ? '首页音乐不存在或已停用' : '音乐暂时无法播放，请稍后再试',
      code: error?.code === 'HOME_BGM_NOT_FOUND' ? 'HOME_BGM_NOT_FOUND' : 'HOME_BGM_UNAVAILABLE',
    });
  }
});

app.get('/api/music/url/:id', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const songId = String(req.params.id || '').trim();
  if (!/^\d{1,20}$/.test(songId) || songId === '0') {
    return res.status(400).json({ ok: false, error: '歌曲 ID 不合法', code: 'SONG_ID_INVALID' });
  }
  try {
    const url = await music.getPlayableSongUrl(songId);
    res.json({ ok: true, url });
  } catch (error) {
    console.error('[server] 获取背景音乐地址失败', error?.message || error);
    res.status(502).json({ ok: false, error: '音乐暂时无法播放，请稍后再试', code: 'AUDIO_UNAVAILABLE' });
  }
});

app.get('/api/artists/:id/songs', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const artist = artists.listActive().find((item) => String(item.id) === String(req.params.id));
  if (!artist) {
    return res.status(404).json({ ok: false, error: '音乐人不存在', code: 'ARTIST_NOT_FOUND' });
  }
  const localSongs = library.getArtistLocalSongs(artist);
  if (localSongs.length > 0) {
    return res.json({ ok: true, source: 'local', songs: localSongs });
  }
  try {
    const songs = await music.getArtistSongs(artist);
    res.json({ ok: true, source: 'netease', songs });
  } catch (error) {
    console.error('[server] 获取音乐人歌曲失败', error?.message || error);
    res.status(502).json({ ok: false, error: '歌曲列表暂时不可用，请稍后再试', code: 'ARTIST_SONGS_UNAVAILABLE' });
  }
});

function refreshArtistDependentCaches() {
  music.invalidateArtistCatalog();
  packs.reset();
  void packs.refill();
}

function refreshLibraryDependentCaches() {
  packs.reset();
  void packs.refill();
}

let adminImportBusy = false;

app.get('/api/admin/artists', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const admin = requireRosterAdmin(req, res);
  if (!admin) return;
  res.json({ ok: true, artists: artists.listActive(), stats: artists.getStats() });
});

app.post('/api/admin/artists', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const admin = requireRosterAdmin(req, res);
  if (!admin) return;
  if (adminImportBusy) {
    return res.status(429).json({ ok: false, error: '正在处理另一个导入请求，请稍后重试', code: 'ARTIST_IMPORT_BUSY' });
  }
  const input = req.body?.input ?? req.body?.text ?? req.body?.link ?? req.body?.name ?? '';
  adminImportBusy = true;
  try {
    const artist = await artists.importArtist(input, { actorId: admin.username });
    refreshArtistDependentCaches();
    res.status(201).json({ ok: true, artist });
  } catch (error) {
    sendApiError(res, error);
  } finally {
    adminImportBusy = false;
  }
});

app.delete('/api/admin/artists/:id', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const admin = requireRosterAdmin(req, res);
  if (!admin) return;
  try {
    const artist = artists.remove(req.params.id);
    refreshArtistDependentCaches();
    res.json({ ok: true, artist });
  } catch (error) {
    sendApiError(res, error);
  }
});

app.post('/api/admin/artists/refresh', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const admin = requireRosterAdmin(req, res);
  if (!admin) return;
  try {
    const result = await artists.refreshMetadata({ force: true });
    res.json({ ok: true, result });
  } catch (error) {
    sendApiError(res, error);
  }
});

app.get('/api/admin/users', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const admin = requireAdmin(req, res);
  if (!admin) return;
  try {
    const query = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 60) : '';
    const statusFilter = ['online', 'busy', 'offline'].includes(req.query.status) ? req.query.status : '';
    const users = auth.listUsers({ query, limit: 300 }).map((user) => {
      const presence = game.getUserActivity(user.id);
      return {
        ...user,
        presence,
        status: !presence.online ? 'offline' : presence.busy ? 'busy' : 'online',
      };
    }).filter((user) => !statusFilter || user.status === statusFilter);
    res.json({ ok: true, users, total: users.length });
  } catch (error) {
    sendApiError(res, error);
  }
});

app.get('/api/admin/feedback', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const admin = requireAdmin(req, res);
  if (!admin) return;
  const status = typeof req.query.status === 'string' ? req.query.status : '';
  const category = typeof req.query.category === 'string' ? req.query.category : '';
  res.json({
    ok: true,
    feedback: library.listFeedback({ status, category }),
    stats: library.getFeedbackStats(),
  });
});

app.post('/api/admin/feedback/:id/reply', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const admin = requireAdmin(req, res);
  if (!admin) return;
  try {
    const feedback = library.replyFeedback(req.params.id, req.body?.reply, admin.username);
    res.json({ ok: true, feedback });
  } catch (error) {
    sendApiError(res, error);
  }
});

app.delete('/api/admin/feedback/:id', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const admin = requireAdmin(req, res);
  if (!admin) return;
  try {
    const feedback = library.deleteFeedback(req.params.id);
    res.json({ ok: true, feedback });
  } catch (error) {
    sendApiError(res, error);
  }
});

app.get('/api/admin/settings/bot', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const admin = requireAdmin(req, res);
  if (!admin) return;
  res.json({ ok: true, ...library.getBotDifficultyView() });
});

app.put('/api/admin/settings/bot', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const admin = requireAdmin(req, res);
  if (!admin) return;
  try {
    const key = req.body?.preset ?? req.body?.key ?? req.body?.difficulty;
    library.setBotDifficulty(key);
    res.json({ ok: true, ...library.getBotDifficultyView() });
  } catch (error) {
    sendApiError(res, error);
  }
});

function songAdminPayload() {
  return { songs: library.listSongs(), bgm: library.listBgm() };
}

app.get('/api/admin/songs', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const admin = requireRosterAdmin(req, res);
  if (!admin) return;
  const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  res.json({
    ok: true,
    songs: library.listSongs({ query }),
    bgm: library.listBgm(),
  });
});

app.post('/api/admin/songs', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const admin = requireRosterAdmin(req, res);
  if (!admin) return;
  const input = req.body?.input ?? req.body?.link ?? req.body?.url ?? req.body?.songId ?? '';
  const artistIds = req.body?.artistIds ?? req.body?.artistId;
  try {
    let song = await library.addSong({ input, artistIds });
    // 首页音乐由主管理台单独维护；歌曲维护台不能借此开启/关闭 BGM。
    if (admin.role === 'admin' && typeof req.body?.isBgm === 'boolean') {
      song = library.setBgm(song.id, req.body.isBgm);
    }
    refreshLibraryDependentCaches();
    res.status(201).json({ ok: true, song, ...songAdminPayload() });
  } catch (error) {
    sendApiError(res, error);
  }
});

app.post('/api/admin/songs/:id/artists', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const admin = requireRosterAdmin(req, res);
  if (!admin) return;
  try {
    const song = library.updateSongArtists(req.params.id, req.body?.artistIds ?? req.body?.artistId);
    refreshLibraryDependentCaches();
    res.json({ ok: true, song, ...songAdminPayload() });
  } catch (error) {
    sendApiError(res, error);
  }
});

app.post('/api/admin/songs/:id/bgm', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const admin = requireAdmin(req, res);
  if (!admin) return;
  try {
    const song = library.setBgm(req.params.id, Boolean(req.body?.enabled));
    res.json({ ok: true, song, ...songAdminPayload() });
  } catch (error) {
    sendApiError(res, error);
  }
});

function homeBgmAdminPayload() {
  return { ok: true, songs: library.listHomeBgm() };
}

app.get('/api/admin/home-bgm', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const admin = requireRosterAdmin(req, res);
  if (!admin) return;
  res.json(homeBgmAdminPayload());
});

app.post('/api/admin/home-bgm', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const admin = requireRosterAdmin(req, res);
  if (!admin) return;
  try {
    const input = req.body?.input ?? req.body?.link ?? req.body?.url ?? req.body?.songId ?? '';
    const song = await library.addHomeBgmSong({ input });
    res.status(201).json({ ok: true, song, ...homeBgmAdminPayload() });
  } catch (error) {
    sendApiError(res, error);
  }
});

app.patch('/api/admin/home-bgm/:id', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const admin = requireRosterAdmin(req, res);
  if (!admin) return;
  if (typeof req.body?.enabled !== 'boolean') {
    return res.status(400).json({ ok: false, error: 'enabled 必须是布尔值', code: 'INVALID_INPUT' });
  }
  try {
    const song = library.setHomeBgmEnabled(req.params.id, req.body.enabled);
    res.json({ ok: true, song, ...homeBgmAdminPayload() });
  } catch (error) {
    sendApiError(res, error);
  }
});

app.delete('/api/admin/home-bgm/:id', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const admin = requireRosterAdmin(req, res);
  if (!admin) return;
  try {
    const song = library.removeHomeBgm(req.params.id);
    res.json({ ok: true, song, ...homeBgmAdminPayload() });
  } catch (error) {
    sendApiError(res, error);
  }
});

app.delete('/api/admin/songs/:id', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const admin = requireRosterAdmin(req, res);
  if (!admin) return;
  try {
    const song = library.removeSong(req.params.id);
    refreshLibraryDependentCaches();
    res.json({ ok: true, song, ...songAdminPayload() });
  } catch (error) {
    sendApiError(res, error);
  }
});

// 旧版普通用户提交入口已关闭，歌手名册只允许管理员维护。
app.post('/api/artists', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.status(403).json({ ok: false, error: '歌手名册仅管理员可维护', code: 'ADMIN_REQUIRED' });
});

app.get('/api/share', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  let base = config.PUBLIC_BASE_URL;
  if (!base) {
    const forwardedProto = String(req.get('x-forwarded-proto') || '').split(',')[0].trim();
    const protocol = forwardedProto || req.protocol;
    base = `${protocol}://${req.get('host')}`;
  }
  base = base.replace(/\/+$/, '');
  if (!/^https?:\/\/[^\s]+$/i.test(base)) {
    return res.status(400).json({ ok: false, error: '分享地址配置不正确' });
  }
  const url = `${base}/`;
  try {
    const qr = await QRCode.toDataURL(url, {
      errorCorrectionLevel: 'M',
      margin: 1,
      width: 480,
      color: { dark: '#0a0614', light: '#d7ff3f' },
    });
    res.json({ ok: true, url, qr });
  } catch (error) {
    console.error('[server] 生成分享二维码失败', error);
    res.status(500).json({ ok: false, error: '生成二维码失败，请稍后重试' });
  }
});

app.get('/api/altcha/challenge', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const challenge = await altchaV1.createChallenge({
      hmacKey: config.ALTCHA_HMAC_KEY,
      maxNumber: config.ALTCHA_MAX_NUMBER,
    });
    res.json(challenge);
  } catch (error) {
    console.error('[server] 生成人机校验挑战失败', error);
    res.status(500).json({ error: '无法生成人机校验，请稍后重试' });
  }
});

app.post('/api/verify', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const payload = typeof req.body?.payload === 'string' ? req.body.payload : '';
  let passed = false;
  if (config.DEV_SKIP_CAPTCHA) {
    passed = true;
  } else if (payload) {
    try {
      passed = await altchaV1.verifySolution(payload, config.ALTCHA_HMAC_KEY);
    } catch (error) {
      console.warn(`[server] 人机校验解析失败：${error.message}`);
      passed = false;
    }
  }
  if (!passed) {
    return res.status(400).json({ ok: false, error: '人机校验失败，请重试' });
  }
  const { token, expiresAt } = createPassToken();
  res.setHeader('Set-Cookie', buildCookie(config.PASS_COOKIE_NAME, token, config.PASS_COOKIE_SECONDS));
  res.json({ ok: true, expiresAt });
});

function sendAppPage(req, res) {
  res.setHeader('Cache-Control', 'no-cache');
  res.sendFile(path.join(__dirname, 'public/index.html'));
}

app.get('/profile', sendAppPage);
app.get('/friends', sendAppPage);
app.get('/user/:id', sendAppPage);
app.get('/feedback', sendAppPage);
app.get('/artists', sendAppPage);
app.get('/songs', (req, res) => {
  res.setHeader('Cache-Control', 'no-cache');
  res.sendFile(path.join(__dirname, 'public/songs.html'));
});

app.use((error, req, res, next) => {
  if (error && error.type === 'entity.parse.failed') {
    return res.status(400).json({ ok: false, error: '请求 JSON 格式不正确' });
  }
  console.error('[server] HTTP 未处理异常', error);
  res.status(500).json({ ok: false, error: '服务暂时不可用' });
});

const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 });
const connectionsByIp = new Map();
const MAX_CONNECTIONS_PER_IP = 30;

function broadcastPresence(presence) {
  const message = JSON.stringify({ type: 'presence', payload: presence });
  for (const client of wss.clients) {
    if (client.readyState !== 1) continue;
    try {
      client.send(message);
    } catch {
      // 单个客户端发送失败不影响其他在线用户
    }
  }
}

wss.on('connection', (ws, req) => {
  // TRUST_PROXY=true 时按可信代理传递的真实客户端 IP 计数；
  // 默认仍使用 TCP 来源地址，避免直连场景下伪造 X-Forwarded-For。
  const ip = getClientIp(req, config) || 'unknown';
  const count = connectionsByIp.get(ip) || 0;
  if (count >= MAX_CONNECTIONS_PER_IP) {
    ws.close(1013, 'too many connections');
    return;
  }
  connectionsByIp.set(ip, count + 1);
  ws.on('close', () => {
    const next = (connectionsByIp.get(ip) || 1) - 1;
    if (next <= 0) connectionsByIp.delete(ip);
    else connectionsByIp.set(ip, next);
  });
  game.attach(ws, { user: req.udgUser || getUserFromRequest(req) });
});

server.on('upgrade', (req, socket, head) => {
  let pathname = '';
  try {
    pathname = new URL(req.url, 'http://localhost').pathname;
  } catch {
    pathname = '';
  }
  if (pathname !== '/ws') {
    socket.write('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
    socket.destroy();
    return;
  }
  if (!hasValidPass(req)) {
    socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\nContent-Type: text/plain\r\n\r\n请先完成人机校验');
    socket.destroy();
    return;
  }
  const user = getUserFromRequest(req);
  if (!user) {
    socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\nContent-Type: text/plain\r\n\r\n请先登录');
    socket.destroy();
    return;
  }
  req.udgUser = user;
  wss.handleUpgrade(req, socket, head, (ws) => {
    wss.emit('connection', ws, req);
  });
});

function start(port = config.PORT, host = config.HOST) {
  return new Promise((resolve, reject) => {
    const onError = (error) => reject(error);
    server.once('error', onError);
    server.listen(port, host, () => {
      server.off('error', onError);
      const actualPort = server.address().port;
      console.log(`[server] UDG 音乐比赛已启动：http://${host === '0.0.0.0' ? 'localhost' : host}:${actualPort}`);
      console.log(`[server] 音乐接口：${config.MUSIC_API_BASE}`);
      console.log(`[server] 人机校验：${config.DEV_SKIP_CAPTCHA ? '已跳过（仅开发）' : 'Altcha 开启'}`);
      packs.start();
      if (config.ARTIST_METADATA_BACKFILL) {
        void artists.refreshMetadata().then((result) => {
          if (result.total > 0) {
            console.log(`[server] 音乐人资料补齐：成功 ${result.updated}，失败 ${result.failed}，共 ${result.total}`);
          }
        }).catch((error) => console.warn(`[server] 音乐人资料补齐失败：${error.message}`));
      }
      resolve(server);
    });
  });
}

function shutdown() {
  for (const client of wss.clients) {
    try {
      client.terminate();
    } catch {
      // ignore
    }
  }
  wss.close();
  packs.stop();
  game.shutdown();
  artists.close();
  auth.close();
  server.close();
}

if (require.main === module) {
  start().catch((error) => {
    console.error('[server] 启动失败', error);
    process.exit(1);
  });
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, () => {
      shutdown();
      process.exit(0);
    });
  }
}

module.exports = {
  app,
  server,
  wss,
  game,
  auth,
  artists,
  library,
  packs,
  start,
  shutdown,
  createPassToken,
  verifyPassToken,
  parseCookies,
};
