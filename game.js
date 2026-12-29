'use strict';

const crypto = require('crypto');
const defaultConfig = require('./config');
const defaultMusic = require('./music');
const { buildQuestions, buildQuestionForSong, publicOptions } = require('./questions');
const { createPackManager } = require('./packs');

const WS_OPEN = 1;

function createGame({ music = defaultMusic, config = defaultConfig, auth = null, packs = null, library = null, onPresence = null } = {}) {
  const queue = [];
  const rooms = new Map();
  const players = new Map();
  const invites = new Map();
  const ownsPacks = !packs;
  const packManager = packs || createPackManager({ music, config });
  const INVITE_TTL_MS = Math.max(50, Number(config.INVITE_TTL_MS) || 30000);
  const REMATCH_TTL_MS = Math.max(100, Number(config.REMATCH_TTL_MS) || 30000);
  const BOT_POSTGAME_WAIT_MS = Math.max(0, Number(config.BOT_POSTGAME_WAIT_MS) || 10000);
  const BOT_REMATCH_ACCEPT_MS = Math.max(0, Number(config.BOT_REMATCH_ACCEPT_MS) || 600);
  const POSTGAME_IDLE_MS = Math.max(50, Number(config.POSTGAME_IDLE_MS) || 5 * 60 * 1000);

  function randomInt(max) {
    return crypto.randomInt(0, Math.max(1, max));
  }

  function clearBotTimer(player) {
    if (player?.botTimer) {
      clearTimeout(player.botTimer);
      player.botTimer = null;
    }
  }

  function clearRematch(room) {
    const state = room?.rematch;
    if (!state) return false;
    const hadPending = Boolean(state.fromId);
    if (state.timer) clearTimeout(state.timer);
    state.timer = null;
    state.fromId = null;
    state.expiresAt = 0;
    state.starting = false;
    return hadPending;
  }

  function roomBroadcast(room, type, payload) {
    for (const player of room.players) send(player.ws, type, payload);
  }

  function getPresence() {
    return { online: players.size, matching: queue.length };
  }

  function notifyPresence() {
    if (typeof onPresence !== 'function') return;
    try {
      onPresence(getPresence());
    } catch {
      // 在线人数推送失败不影响对局主流程
    }
  }

  function createBotPlayer(human) {
    const names = Array.isArray(config.BOT_NAMES) && config.BOT_NAMES.length
      ? config.BOT_NAMES
      : ['夜航', '小满', '阿澈', '鹿鸣', '九月', '鱼丸', '南风', '木木', '星野', '阿七', '橘子', '回声'];
    const regions = Array.isArray(config.BOT_REGIONS) && config.BOT_REGIONS.length
      ? config.BOT_REGIONS
      : ['浙江', '广东', '江苏', '上海', '北京', '四川', '湖北', '福建', '山东', '湖南'];
    const genders = Array.isArray(config.GENDERS) && config.GENDERS.length ? config.GENDERS : ['男', '女'];
    const humanName = human?.profile?.nickname || '';
    const candidates = names.filter((name) => name !== humanName);
    const pool = candidates.length > 0 ? candidates : names;
    return {
      id: `bot-${crypto.randomUUID()}`,
      ws: null,
      userId: null,
      user: null,
      isBot: true,
      state: 'room',
      room: null,
      profile: {
        nickname: pool[randomInt(pool.length)],
        age: 18 + randomInt(9),
        gender: genders[randomInt(genders.length)],
        region: regions[randomInt(regions.length)],
        wechat: '',
      },
      queueAt: 0,
      chatCount: 0,
      lastChatAt: 0,
      connectedAt: Date.now(),
    };
  }

  function scheduleBotFallback(player) {
    clearBotTimer(player);
    const delay = Math.max(0, Number(config.BOT_AFTER_MS) || 10000);
    const timer = setTimeout(() => {
      player.botTimer = null;
      if (player.state !== 'queued' || player.room || !queue.includes(player)) return;
      if (!player.ws || player.ws.readyState !== WS_OPEN) return;
      const index = queue.indexOf(player);
      if (index >= 0) queue.splice(index, 1);
      notifyPresence();
      void createRoom(player, null, { bot: true });
    }, delay);
    if (typeof timer.unref === 'function') timer.unref();
    player.botTimer = timer;
  }

  function send(ws, type, payload) {
    if (ws && ws.readyState === WS_OPEN) {
      ws.send(JSON.stringify({ type, payload }));
    }
  }

  function sendError(player, code, message, extra = {}) {
    send(player.ws, 'error', { code, message, ...extra });
  }

  function connectionsOf(userId) {
    const uid = Number(userId);
    if (!Number.isInteger(uid) || uid <= 0) return [];
    return [...players.values()].filter(
      (player) => !player.isBot && player.userId === uid && player.ws && player.ws.readyState === WS_OPEN
    );
  }

  function idleConnectionsOf(userId) {
    return connectionsOf(userId).filter((player) => player.state === 'connected' && !player.room);
  }

  function getUserActivity(userId) {
    const connections = connectionsOf(userId);
    if (connections.length === 0) return { online: false, busy: false };
    return {
      online: true,
      busy: !connections.some((player) => player.state === 'connected' && !player.room),
    };
  }

  function notifyUser(userId, type, payload) {
    for (const player of connectionsOf(userId)) send(player.ws, type, payload);
  }

  function safePublicProfile(userId) {
    let profile = null;
    if (auth && typeof auth.getPublicProfile === 'function') {
      try {
        profile = auth.getPublicProfile(userId);
      } catch {
        profile = null;
      }
    }
    if (!profile) {
      const player = connectionsOf(userId).find((item) => item.user);
      if (player?.user) profile = player.user;
    }
    if (!profile) return null;
    const { wechat: _wechat, ...safe } = profile;
    return safe;
  }

  function hydrateRealPlayer(player) {
    if (!player || player.isBot) return true;
    if (!player.userId) return false;
    let account = player.user;
    if (auth && typeof auth.getUser === 'function') {
      try {
        account = auth.getUser(player.userId) || account;
      } catch {
        // 数据库暂不可用时沿用连接建立时的用户快照。
      }
    }
    if (!account) return false;
    try {
      player.profile = validateProfile(account);
      player.user = account;
      return true;
    } catch {
      return false;
    }
  }

  function hasActiveInvite(userId) {
    const uid = Number(userId);
    for (const invite of invites.values()) {
      if (invite.fromUserId === uid || invite.toUserId === uid) return true;
    }
    return false;
  }

  function closeInvite(invite, reason) {
    if (!invite || invites.get(invite.id) !== invite) return;
    invites.delete(invite.id);
    if (invite.timer) {
      clearTimeout(invite.timer);
      invite.timer = null;
    }
    const payload = { inviteId: invite.id, reason };
    notifyUser(invite.fromUserId, 'invite:closed', payload);
    if (invite.toUserId !== invite.fromUserId) notifyUser(invite.toUserId, 'invite:closed', payload);
  }

  function cancelInvitesForUser(userId, reason = 'unavailable') {
    const uid = Number(userId);
    if (!Number.isInteger(uid) || uid <= 0) return;
    for (const invite of [...invites.values()]) {
      if (invite.fromUserId === uid || invite.toUserId === uid) closeInvite(invite, reason);
    }
  }

  function handleInviteSend(player, payload) {
    if (!player.userId) return sendError(player, 'UNAUTHENTICATED', '请先登录');
    if (player.state !== 'connected' || player.room) {
      return sendError(player, 'ALREADY_IN_GAME', '你正在匹配或对局中，暂时无法邀请好友');
    }
    if (!hydrateRealPlayer(player)) return sendError(player, 'UNAUTHENTICATED', '请先登录');
    const targetId = Number(payload.userId);
    if (!Number.isInteger(targetId) || targetId <= 0) {
      return sendError(player, 'INVALID_INVITE_TARGET', '请选择要邀请的好友');
    }
    if (targetId === player.userId) {
      return sendError(player, 'INVALID_INVITE_TARGET', '不能邀请自己');
    }
    if (!auth || typeof auth.areFriends !== 'function' || !auth.areFriends(player.userId, targetId)) {
      return sendError(player, 'NOT_FRIENDS', '只能邀请好友进行对局');
    }
    if (hasActiveInvite(player.userId)) {
      return sendError(player, 'INVITE_PENDING', '你已有待处理的邀请，请稍后再试');
    }
    const targetActivity = getUserActivity(targetId);
    if (!targetActivity.online) {
      return sendError(player, 'INVITE_OFFLINE', '对方当前离线，暂时不能邀请');
    }
    if (targetActivity.busy) {
      return sendError(player, 'INVITE_BUSY', '对方正在匹配或对局中，暂时不能邀请');
    }
    if (hasActiveInvite(targetId)) {
      return sendError(player, 'INVITE_BUSY', '对方正在处理其他邀请，请稍后再试');
    }
    const targetProfile = safePublicProfile(targetId);
    if (!targetProfile) return sendError(player, 'USER_NOT_FOUND', '用户不存在');
    const fromProfile = safePublicProfile(player.userId);
    if (!fromProfile) return sendError(player, 'UNAUTHENTICATED', '请先登录');
    const id = crypto.randomUUID();
    const now = Date.now();
    const expiresAt = now + INVITE_TTL_MS;
    const invite = {
      id,
      fromUserId: player.userId,
      toUserId: targetId,
      fromPlayerId: player.id,
      createdAt: now,
      expiresAt,
      timer: null,
    };
    invite.timer = setTimeout(() => {
      invite.timer = null;
      closeInvite(invite, 'expired');
    }, INVITE_TTL_MS);
    if (typeof invite.timer.unref === 'function') invite.timer.unref();
    invites.set(id, invite);
    send(player.ws, 'invite:sent', { inviteId: id, to: targetProfile, expiresAt });
    const delivered = idleConnectionsOf(targetId);
    for (const target of delivered) {
      send(target.ws, 'invite:received', { inviteId: id, from: fromProfile, expiresAt });
    }
  }

  function handleInviteAccept(player, payload) {
    if (!player.userId) return sendError(player, 'UNAUTHENTICATED', '请先登录');
    const inviteId = typeof payload.inviteId === 'string' ? payload.inviteId : '';
    const invite = invites.get(inviteId);
    if (!invite || invite.toUserId !== player.userId) {
      return sendError(player, 'INVITE_NOT_FOUND', '邀请已失效');
    }
    if (Date.now() >= invite.expiresAt) {
      closeInvite(invite, 'expired');
      return sendError(player, 'INVITE_EXPIRED', '邀请已过期');
    }
    if (player.state !== 'connected' || player.room) {
      return sendError(player, 'ALREADY_IN_GAME', '你正在匹配或对局中，无法接受邀请');
    }
    const fromPlayer = [...players.values()].find(
      (item) => item.id === invite.fromPlayerId && item.userId === invite.fromUserId && !item.isBot
    );
    if (!fromPlayer || fromPlayer.ws.readyState !== WS_OPEN || fromPlayer.state !== 'connected' || fromPlayer.room) {
      closeInvite(invite, 'unavailable');
      return sendError(player, 'INVITE_UNAVAILABLE', '对方已离线或进入对局，邀请已失效');
    }
    if (!hydrateRealPlayer(player) || !hydrateRealPlayer(fromPlayer)) {
      closeInvite(invite, 'unavailable');
      return sendError(player, 'INVITE_UNAVAILABLE', '玩家状态异常，邀请已失效');
    }
    closeInvite(invite, 'accepted');
    void createRoom(fromPlayer, player);
  }

  function handleInviteDecline(player, payload) {
    const invite = invites.get(typeof payload.inviteId === 'string' ? payload.inviteId : '');
    if (!invite || invite.toUserId !== player.userId) {
      return sendError(player, 'INVITE_NOT_FOUND', '邀请已失效');
    }
    closeInvite(invite, 'declined');
  }

  function handleInviteCancel(player, payload) {
    const invite = invites.get(typeof payload.inviteId === 'string' ? payload.inviteId : '');
    if (!invite || invite.fromUserId !== player.userId) {
      return sendError(player, 'INVITE_NOT_FOUND', '邀请已失效');
    }
    closeInvite(invite, 'cancelled');
  }

  function removeFromQueue(player) {
    const index = queue.indexOf(player);
    if (index >= 0) queue.splice(index, 1);
  }

  function clearRoomTimers(room) {
    for (const key of ['prepareTimer', 'answerTimer', 'revealTimer', 'botTimer', 'botPostgameTimer', 'postgameIdleTimer']) {
      if (room.timers[key]) clearTimeout(room.timers[key]);
      room.timers[key] = null;
    }
    room.botPlan = null;
    room.postgameDeadline = 0;
    clearRematch(room);
  }

  function armPostgameIdleTimer(room) {
    if (!room || !rooms.has(room.id) || room.phase !== 'postgame') return;
    if (room.timers.postgameIdleTimer) clearTimeout(room.timers.postgameIdleTimer);
    room.timers.postgameIdleTimer = setTimeout(() => {
      room.timers.postgameIdleTimer = null;
      expirePostgameRoom(room);
    }, POSTGAME_IDLE_MS);
    if (typeof room.timers.postgameIdleTimer.unref === 'function') room.timers.postgameIdleTimer.unref();
  }

  function expirePostgameRoom(room) {
    if (!room || !rooms.has(room.id) || room.phase !== 'postgame') return;
    clearRoomTimers(room);
    room.phase = 'ended';
    const activeHumans = room.players.filter((player) => !player.isBot && player.room === room);
    for (const player of room.players) {
      player.room = null;
      if (player.isBot) continue;
      player.chatCount = 0;
      player.lastChatAt = 0;
    }
    for (const player of activeHumans) {
      player.state = 'connected';
      send(player.ws, 'postgame:expired', { reason: 'idle_timeout' });
    }
    rooms.delete(room.id);
    notifyPresence();
  }

  function scheduleBotPostgameExit(room) {
    if (!room?.bot || !rooms.has(room.id) || room.phase !== 'postgame') return;
    if (room.timers.botPostgameTimer) clearTimeout(room.timers.botPostgameTimer);
    const delay = Math.max(0, (Number(room.postgameDeadline) || 0) - Date.now());
    room.timers.botPostgameTimer = setTimeout(() => {
      room.timers.botPostgameTimer = null;
      if (!rooms.has(room.id) || room.phase !== 'postgame') return;
      if (room.rematch?.fromId || room.rematch?.starting) return;
      const bot = room.players.find((item) => item.isBot);
      if (bot) leavePostgameRoom(bot, { disconnected: true });
    }, delay);
    if (typeof room.timers.botPostgameTimer.unref === 'function') room.timers.botPostgameTimer.unref();
  }

  function validateProfile(input) {
    if (!input || typeof input !== 'object') {
      throw Object.assign(new Error('请填写昵称和年龄'), { code: 'INVALID_PROFILE' });
    }
    const nickname = typeof input.nickname === 'string' ? input.nickname.trim() : '';
    const nickLength = Array.from(nickname).length;
    if (nickLength < 1 || nickLength > config.NICKNAME_MAX) {
      throw Object.assign(new Error(`昵称长度需为 1–${config.NICKNAME_MAX} 个字符`), { code: 'INVALID_PROFILE' });
    }
    if (/[\u0000-\u001f\u007f]/.test(nickname)) {
      throw Object.assign(new Error('昵称包含不支持的控制字符'), { code: 'INVALID_PROFILE' });
    }
    const age = Number(input.age);
    if (!Number.isInteger(age) || age < config.AGE_MIN || age > config.AGE_MAX) {
      throw Object.assign(new Error(`年龄需为 ${config.AGE_MIN}–${config.AGE_MAX} 的整数`), { code: 'INVALID_PROFILE' });
    }
    const gender = typeof input.gender === 'string' ? input.gender.trim() : '';
    if (!config.GENDERS.includes(gender)) {
      throw Object.assign(new Error('请选择性别'), { code: 'INVALID_PROFILE' });
    }
    let wechat = '';
    if (input.wechat !== undefined && input.wechat !== null) {
      if (typeof input.wechat !== 'string') {
        throw Object.assign(new Error('微信号格式不正确'), { code: 'INVALID_PROFILE' });
      }
      wechat = input.wechat.trim();
      if (Array.from(wechat).length > config.WECHAT_MAX) {
        throw Object.assign(new Error(`微信号最多 ${config.WECHAT_MAX} 个字符`), { code: 'INVALID_PROFILE' });
      }
      if (/[\u0000-\u001f\u007f]/.test(wechat)) {
        throw Object.assign(new Error('微信号包含不支持的控制字符'), { code: 'INVALID_PROFILE' });
      }
    }
    let region = '';
    if (input.region !== undefined && input.region !== null) {
      if (typeof input.region !== 'string') {
        throw Object.assign(new Error('属地格式不正确'), { code: 'INVALID_PROFILE' });
      }
      region = input.region.trim().slice(0, 20);
    }
    return { nickname, age, gender, wechat, region };
  }

  async function createRoom(p1, p2 = null, { bot = false } = {}) {
    clearBotTimer(p1);
    if (p2) clearBotTimer(p2);
    if (!p2 || bot) p2 = createBotPlayer(p1);
    for (const player of [p1, p2]) {
      if (player && !player.isBot && !player.profile) hydrateRealPlayer(player);
    }
    if (!p1?.profile || !p2?.profile) {
      for (const player of [p1, p2]) {
        if (player && !player.isBot) {
          player.room = null;
          player.state = 'connected';
          sendError(player, 'MATCH_FAILED', '匹配失败：玩家资料不完整');
        }
      }
      notifyPresence();
      return;
    }
    p1.state = 'matching';
    p2.state = 'matching';
    try {
      const pack = await packManager.takePack();
      const { pool, questions, backup } = pack;
      if (!Array.isArray(questions) || questions.length < config.QUESTION_COUNT) {
        throw new Error('题包题目数量不足');
      }
      const room = {
        id: crypto.randomUUID(),
        players: [p1, p2],
        pool,
        backup: Array.isArray(backup) ? [...backup] : [],
        questions,
        currentIndex: -1,
        phase: 'created',
        attempt: 0,
        prepareRound: 0,
        answers: {},
        answerSeq: 0,
        ready: new Set(),
        scores: { [p1.id]: 0, [p2.id]: 0 },
        history: [],
        timers: { prepareTimer: null, answerTimer: null, revealTimer: null, botTimer: null, botPostgameTimer: null, postgameIdleTimer: null },
        startAt: 0,
        deadline: 0,
        audioRefreshing: false,
        audioInflight: new Map(),
        botPlan: null,
        bot: p2.isBot ? p2 : null,
        firstCorrectId: null,
        deltas: { [p1.id]: 0, [p2.id]: 0 },
        chatOpen: true,
        postgameDeadline: 0,
        round: 1,
        rematch: { fromId: null, expiresAt: 0, timer: null, starting: false },
        createdAt: Date.now(),
      };
      for (const player of [p1, p2]) {
        player.room = room;
        player.state = 'room';
        player.chatCount = 0;
        player.lastChatAt = 0;
      }
      rooms.set(room.id, room);
      notifyPresence();
      for (const [player, opponent] of [
        [p1, p2],
        [p2, p1],
      ]) {
        const opponentPublic = {
          nickname: opponent.profile.nickname,
          age: opponent.profile.age,
          gender: opponent.profile.gender,
          region: opponent.profile.region || '未知',
        };
        // 微信号选填：只有对方主动填写时，才展示给本局对手。
        if (opponent.profile.wechat) {
          opponentPublic.wechat = opponent.profile.wechat;
        }
        send(player.ws, 'match:found', {
          opponent: opponentPublic,
          opponentId: opponent.userId || null,
          opponentIsBot: Boolean(opponent.isBot),
          round: room.round,
          total: config.QUESTION_COUNT,
        });
      }
      void startQuestion(room, 0);
    } catch (error) {
      console.warn(`[game] 建房失败：${error.message}`);
      for (const player of [p1, p2]) {
        player.room = null;
        player.state = 'connected';
        sendError(player, 'MATCH_FAILED', `匹配失败：${error.message}`);
      }
      notifyPresence();
    }
  }

  function resetRoomForRematch(room, pack) {
    clearRoomTimers(room);
    const { pool, questions, backup } = pack;
    room.pool = pool;
    room.backup = Array.isArray(backup) ? [...backup] : [];
    room.questions = questions;
    room.currentIndex = -1;
    room.phase = 'created';
    room.attempt = 0;
    room.prepareRound = 0;
    room.answers = {};
    room.answerSeq = 0;
    room.ready = new Set();
    room.scores = {};
    room.deltas = {};
    for (const player of room.players) {
      room.scores[player.id] = 0;
      room.deltas[player.id] = 0;
      player.room = room;
      player.state = 'room';
      player.chatCount = 0;
      player.lastChatAt = 0;
    }
    room.history = [];
    room.startAt = 0;
    room.deadline = 0;
    room.audioRefreshing = false;
    room.audioInflight = new Map();
    room.botPlan = null;
    room.firstCorrectId = null;
    room.recorded = false;
    room.round = (Number(room.round) || 1) + 1;
    room.chatOpen = true;
    room.postgameDeadline = 0;
    room.rematch = { fromId: null, expiresAt: 0, timer: null, starting: false };
  }

  async function startRematch(room) {
    try {
      const pack = await packManager.takePack();
      if (!rooms.has(room.id) || room.phase !== 'postgame' || !room.rematch?.starting) return;
      if (
        !room.chatOpen ||
        room.players.length !== 2 ||
        !room.players.every((player) => player.isBot || (player.room === room && player.ws && player.ws.readyState === WS_OPEN))
      ) {
        room.rematch.starting = false;
        return;
      }
      if (!Array.isArray(pack.questions) || pack.questions.length < config.QUESTION_COUNT) {
        throw new Error('题包题目数量不足');
      }
      resetRoomForRematch(room, pack);
      room.rematch.starting = false;
      roomBroadcast(room, 'rematch:started', {
        roomId: room.id,
        round: room.round,
        total: config.QUESTION_COUNT,
      });
      notifyPresence();
      void startQuestion(room, 0);
    } catch (error) {
      if (!rooms.has(room.id) || room.phase !== 'postgame') return;
      clearRematch(room);
      if (room.bot) {
        const bot = room.players.find((item) => item.isBot);
        if (bot) leavePostgameRoom(bot, { disconnected: true });
      }
      for (const player of room.players) {
        sendError(player, 'REMATCH_FAILED', `再战失败：${error.message}`);
      }
    }
  }

  function beginRematch(room) {
    if (!rooms.has(room.id) || room.phase !== 'postgame' || !room.chatOpen || room.players.length !== 2) return false;
    const state = room.rematch;
    if (!state || state.starting) return false;
    if (state.timer) clearTimeout(state.timer);
    state.timer = null;
    state.fromId = null;
    state.expiresAt = 0;
    state.starting = true;
    void startRematch(room);
    return true;
  }

  function handleRematchInvite(player) {
    const room = player.room;
    if (!room || !rooms.has(room.id)) return sendError(player, 'NOT_IN_ROOM', '当前不在房间中');
    if (room.phase !== 'postgame' || !room.chatOpen || room.players.length !== 2) {
      return sendError(player, 'REMATCH_UNAVAILABLE', '对方已离开，无法再来一局');
    }
    const state = room.rematch;
    if (!state || state.starting) return sendError(player, 'REMATCH_STARTING', '正在开始下一局，请稍候');
    if (state.fromId === player.id) {
      send(player.ws, 'rematch:sent', { expiresAt: state.expiresAt });
      return;
    }
    if (state.fromId) {
      if (!beginRematch(room)) sendError(player, 'REMATCH_UNAVAILABLE', '暂时无法开始下一局');
      return;
    }
    if (room.bot) {
      const expiresAt = Date.now() + REMATCH_TTL_MS;
      state.fromId = player.id;
      state.expiresAt = expiresAt;
      state.timer = setTimeout(() => {
        if (!rooms.has(room.id) || room.phase !== 'postgame' || room.rematch !== state || state.fromId !== player.id) return;
        state.timer = null;
        if (!beginRematch(room)) {
          clearRematch(room);
          roomBroadcast(room, 'rematch:expired', {});
        }
      }, BOT_REMATCH_ACCEPT_MS);
      if (typeof state.timer.unref === 'function') state.timer.unref();
      send(player.ws, 'rematch:sent', { expiresAt });
      return;
    }
    const opponent = room.players.find((item) => item !== player);
    if (!opponent || !opponent.ws || opponent.ws.readyState !== WS_OPEN) {
      return sendError(player, 'REMATCH_UNAVAILABLE', '对方已离开，无法再来一局');
    }
    const expiresAt = Date.now() + REMATCH_TTL_MS;
    state.fromId = player.id;
    state.expiresAt = expiresAt;
    state.timer = setTimeout(() => {
      if (!rooms.has(room.id) || room.phase !== 'postgame' || room.rematch !== state || state.fromId !== player.id) return;
      state.timer = null;
      state.fromId = null;
      state.expiresAt = 0;
      roomBroadcast(room, 'rematch:expired', {});
    }, REMATCH_TTL_MS);
    if (typeof state.timer.unref === 'function') state.timer.unref();
    send(player.ws, 'rematch:sent', { expiresAt });
    send(opponent.ws, 'rematch:invited', { fromId: player.userId || null, expiresAt });
  }

  function handleRematchRespond(player, payload) {
    const room = player.room;
    if (!room || !rooms.has(room.id) || room.phase !== 'postgame' || !room.chatOpen) {
      return sendError(player, 'REMATCH_NOT_FOUND', '再战邀请已失效');
    }
    const state = room.rematch;
    if (!state || state.starting) {
      return sendError(player, state?.starting ? 'REMATCH_STARTING' : 'REMATCH_NOT_FOUND', state?.starting ? '正在开始下一局，请稍候' : '再战邀请已失效');
    }
    if (!state.fromId || state.fromId === player.id) {
      return sendError(player, 'REMATCH_NOT_FOUND', '再战邀请已失效');
    }
    if (payload?.accept === true) {
      if (!beginRematch(room)) sendError(player, 'REMATCH_UNAVAILABLE', '暂时无法开始下一局');
      return;
    }
    clearRematch(room);
    roomBroadcast(room, 'rematch:declined', {});
  }

  function handleRematchCancel(player) {
    const room = player.room;
    if (!room || !rooms.has(room.id) || room.phase !== 'postgame') {
      return sendError(player, 'REMATCH_NOT_FOUND', '再战邀请已失效');
    }
    const state = room.rematch;
    if (!state || state.fromId !== player.id) {
      return sendError(player, 'REMATCH_NOT_FOUND', '再战邀请已失效');
    }
    clearRematch(room);
    roomBroadcast(room, 'rematch:cancelled', {});
    if (room.bot) scheduleBotPostgameExit(room);
  }

  function leavePostgameRoom(player, { disconnected = false } = {}) {
    const room = player.room;
    if (!room || !rooms.has(room.id) || room.phase !== 'postgame') return false;
    if (!room.players.includes(player) || player.room !== room) return false;
    const hadRematch = clearRematch(room);
    player.room = null;
    player.chatCount = 0;
    player.lastChatAt = 0;
    if (!disconnected) {
      player.state = 'connected';
      send(player.ws, 'postgame:left', {});
    } else if (!player.isBot) {
      player.state = 'closed';
    }
    room.chatOpen = false;
    const activeHumans = room.players.filter((item) => !item.isBot && item.room === room);
    if (activeHumans.length === 0) {
      clearRoomTimers(room);
      room.phase = 'ended';
      for (const remaining of room.players) remaining.room = null;
      rooms.delete(room.id);
    } else {
      for (const remaining of activeHumans) {
        if (hadRematch) send(remaining.ws, 'rematch:cancelled', {});
        send(remaining.ws, 'postgame:closed', {
          reason: 'opponent_left',
          chatAvailable: false,
          rematchAvailable: false,
        });
      }
    }
    notifyPresence();
    return true;
  }

  function handlePostgameLeave(player) {
    const room = player.room;
    if (!room || !rooms.has(room.id) || room.phase !== 'postgame') {
      return sendError(player, 'NOT_IN_POSTGAME', '当前不在赛后房间');
    }
    leavePostgameRoom(player, { disconnected: false });
  }

  function maybeMatch() {
    while (queue.length >= 2) {
      const p1 = queue.shift();
      const p2 = queue.shift();
      if (!p1 || p1.state !== 'queued' || p1.ws.readyState !== WS_OPEN) {
        if (p2 && p2.state === 'queued' && p2.ws.readyState === WS_OPEN) queue.unshift(p2);
        continue;
      }
      if (!p2 || p2.state !== 'queued' || p2.ws.readyState !== WS_OPEN) {
        if (p1.state === 'queued' && p1.ws.readyState === WS_OPEN) queue.unshift(p1);
        continue;
      }
      clearBotTimer(p1);
      clearBotTimer(p2);
      void createRoom(p1, p2);
    }
    notifyPresence();
  }

  async function handleQueueJoin(player) {
    if (player.state === 'queued' || player.state === 'matching' || player.state === 'room') {
      return sendError(player, 'ALREADY_IN_GAME', '你已经在匹配或对局中');
    }
    if (!player.userId) {
      return sendError(player, 'UNAUTHENTICATED', '请先完成人机校验并登录');
    }
    let account = player.user;
    if (auth && typeof auth.getUser === 'function') {
      try {
        account = auth.getUser(player.userId) || account;
      } catch {
        // 数据库暂不可用时使用连接建立时的用户快照
      }
    }
    if (!account) {
      return sendError(player, 'UNAUTHENTICATED', '请先完成人机校验并登录');
    }
    let profile;
    try {
      profile = validateProfile(account);
    } catch (error) {
      return sendError(player, error.code || 'INVALID_PROFILE', error.message);
    }
    player.user = account;
    player.profile = profile;
    cancelInvitesForUser(player.userId, 'unavailable');
    player.state = 'queued';
    player.queueAt = Date.now();
    queue.push(player);
    send(player.ws, 'queue:waiting', { count: queue.length, botAfterMs: config.BOT_AFTER_MS });
    scheduleBotFallback(player);
    notifyPresence();
    maybeMatch();
  }

  function handleQueueCancel(player) {
    if (player.state !== 'queued') {
      return sendError(player, 'NOT_QUEUED', '当前不在匹配队列中');
    }
    clearBotTimer(player);
    removeFromQueue(player);
    player.state = 'connected';
    send(player.ws, 'queue:cancelled', {});
    notifyPresence();
  }

  async function ensureQuestionAudio(room, index, { force = false, verify = false } = {}) {
    const question = room.questions[index];
    if (!question) throw new Error(`题目索引不存在：${index}`);
    if (question.audioUrl && !force) {
      if (!verify || !config.AUDIO_PROBE_ENABLED || typeof music.audioProbe?.checkUrl !== 'function') {
        return question.audioUrl;
      }
      // 预取只是缓存；真正发题前再对即将下发的 URL 强制复检一次。
      const checked = await music.audioProbe.checkUrl(question.audioUrl, { force: true });
      if (!checked || !checked.ok) {
        delete question.audioUrl;
        const error = new Error(`歌曲 ${question.song.id} 开始前音频复检失败（${checked?.reason || 'unknown'}）`);
        error.code = 'AUDIO_PROBE_FAILED';
        error.reason = checked?.reason || 'unknown';
        throw error;
      }
      return question.audioUrl;
    }
    if (force) delete question.audioUrl;
    const key = `${index}:${question.song.id}`;
    if (!force && room.audioInflight) {
      const pending = room.audioInflight.get(key);
      if (pending) return pending;
    }
    const requestId = (question.audioRequestId || 0) + 1;
    question.audioRequestId = requestId;
    const promise = (async () => {
      const url =
        typeof music.getPlayableSongUrl === 'function'
          ? await music.getPlayableSongUrl(question.song.id, { force })
          : await music.getSongUrl(question.song.id, { force });
      if (room.questions[index] === question && question.audioRequestId === requestId) {
        question.audioUrl = url;
      }
      return url;
    })();
    if (room.audioInflight) room.audioInflight.set(key, promise);
    try {
      return await promise;
    } finally {
      if (room.audioInflight && room.audioInflight.get(key) === promise) room.audioInflight.delete(key);
    }
  }

  function replaceQuestion(room, index) {
    const usedIds = new Set(room.questions.map((question) => question.song.id));
    while (room.backup.length > 0) {
      const currentArtist = room.questions[index]?.song?.artistName;
      let pickIndex = currentArtist
        ? room.backup.findIndex((song) => song.artistName === currentArtist)
        : -1;
      if (pickIndex < 0) pickIndex = crypto.randomInt(0, room.backup.length);
      const song = room.backup.splice(pickIndex, 1)[0];
      if (usedIds.has(song.id)) continue;
      const replacement = buildQuestionForSong(song, room.pool, config.OPTION_COUNT);
      room.questions[index] = replacement;
      return replacement;
    }
    throw new Error('候补歌曲不足，无法替换');
  }

  async function tryQuestionAudio(room, index, { force = false, verify = false } = {}) {
    const question = room.questions[index];
    if (!question) throw new Error(`题目索引不存在：${index}`);
    if (typeof music.isSongBad === 'function' && music.isSongBad(question.song.id)) {
      const error = new Error(`歌曲 ${question.song.id} 最近被判定不可播放`);
      error.code = 'AUDIO_BAD_CACHED';
      throw error;
    }
    return ensureQuestionAudio(room, index, { force, verify });
  }

  /**
   * 返回前端前保证音频可用：取链接→服务端探测→失败刷新同曲一次→
   * 仍失败则标记坏歌并从候补歌替换，直到成功或预算/候选耗尽。
   */
  async function resolvePlayableAudio(room, index, { force = false, verify = false } = {}) {
    const maxCandidates = Math.max(1, Number(config.AUDIO_PREPARE_MAX_CANDIDATES) || 4);
    const budgetMs = Math.max(200, Number(config.AUDIO_PREPARE_BUDGET_MS) || 5000);
    const deadline = Date.now() + budgetMs;
    let lastError = null;
    let attemptForce = Boolean(force);
    for (let candidates = 0; candidates < maxCandidates; candidates += 1) {
      if (Date.now() >= deadline) break;
      const question = room.questions[index];
      if (!question) throw new Error(`题目索引不存在：${index}`);
      let audio = null;
      try {
        audio = await tryQuestionAudio(room, index, { force: attemptForce, verify });
      } catch (firstError) {
        lastError = firstError;
        // 第一次失败允许强制刷新一次链接（浏览器 audio_error 场景已经 force，不再重复）。
        if (!attemptForce && firstError.code !== 'AUDIO_BAD_CACHED' && Date.now() < deadline) {
          try {
            audio = await tryQuestionAudio(room, index, { force: true, verify });
          } catch (secondError) {
            lastError = secondError;
          }
        }
      }
      if (audio) {
        if (typeof music.clearSongBad === 'function') music.clearSongBad(question.song.id);
        return audio;
      }
      const failed = room.questions[index];
      if (typeof music.markSongBad === 'function') music.markSongBad(failed.song.id);
      if (candidates + 1 >= maxCandidates || Date.now() >= deadline) break;
      try {
        replaceQuestion(room, index);
      } catch (replaceError) {
        lastError = replaceError;
        break;
      }
      attemptForce = false;
    }
    throw lastError || new Error('音频准备超时，没有可用音频');
  }

  function failRoom(room, code, message) {
    if (!rooms.has(room.id)) return;
    clearRoomTimers(room);
    room.phase = 'ended';
    rooms.delete(room.id);
    for (const player of room.players) {
      player.room = null;
      player.state = 'connected';
      player.chatCount = 0;
      player.lastChatAt = 0;
      sendError(player, code, message, { fatal: true });
    }
    notifyPresence();
  }

  function preparePayload(room, audio) {
    return {
      index: room.currentIndex,
      attempt: room.attempt,
      total: room.questions.length,
      audio,
      clipStart: config.CLIP_START_SECONDS,
      clipSeconds: config.CLIP_SECONDS,
      waitMs: config.PREPARE_WAIT_MS,
    };
  }

  function schedulePrepareWatchdog(room, attempt) {
    if (room.timers.prepareTimer) clearTimeout(room.timers.prepareTimer);
    const waitMs = Math.max(100, Number(config.PREPARE_WAIT_MS) || 8000);
    room.timers.prepareTimer = setTimeout(() => {
      room.timers.prepareTimer = null;
      if (!rooms.has(room.id) || room.phase !== 'prepare' || room.attempt !== attempt) return;
      const missing = room.players.filter((player) => !player.isBot && !room.ready.has(player.id)).length;
      console.warn(
        `[game] 第 ${room.currentIndex + 1} 题等待玩家音频就绪超时（第 ${room.attempt} 次尝试，${missing} 人未就绪），自动重试`
      );
      void retryPrepare(room, { reason: 'ready_timeout', attempt });
    }, waitMs);
    if (typeof room.timers.prepareTimer.unref === 'function') room.timers.prepareTimer.unref();
  }

  function sendPrepare(room, audio) {
    room.attempt += 1;
    room.prepareRound += 1;
    room.ready = new Set();
    const payload = preparePayload(room, audio);
    for (const player of room.players) send(player.ws, 'question:prepare', payload);
    schedulePrepareWatchdog(room, room.attempt);
    if (room.currentIndex + 1 < room.questions.length) void prefetchQuestion(room, room.currentIndex + 1);
  }

  function attemptMatches(payload, room) {
    // 兼容部署前已打开的旧页面（旧页面不带 attempt）；新页面一定携带并严格校验。
    if (payload?.attempt === undefined || payload?.attempt === null) return true;
    return Number(payload.attempt) === room.attempt;
  }

  async function retryPrepare(room, { reason = 'client_audio_error', attempt: failedAttempt } = {}) {
    if (!rooms.has(room.id) || room.phase !== 'prepare') return;
    if (failedAttempt !== undefined && failedAttempt !== null && Number(failedAttempt) !== room.attempt) return;
    if (room.audioRefreshing) return;
    const index = room.currentIndex;
    const roundAtStart = room.prepareRound;
    const maxRounds = Math.max(1, Number(config.PREPARE_MAX_ROUNDS) || 3);
    if (room.prepareRound >= maxRounds) {
      console.warn(`[game] 第 ${index + 1} 题音频自动重试已达上限（${maxRounds} 轮）`);
      failRoom(room, 'AUDIO_FAILED', '音频多次准备失败，本局结束，请重新匹配');
      return;
    }
    room.audioRefreshing = true;
    if (room.timers.prepareTimer) {
      clearTimeout(room.timers.prepareTimer);
      room.timers.prepareTimer = null;
    }
    room.ready = new Set();
    for (const player of room.players) {
      send(player.ws, 'question:retry', {
        index,
        attempt: room.attempt,
        reason,
        message: '音频准备中，正在重新确认…',
      });
    }
    try {
      const audio = await resolvePlayableAudio(room, index, { force: true, verify: true });
      if (!rooms.has(room.id) || room.phase !== 'prepare' || room.currentIndex !== index) return;
      if (room.prepareRound !== roundAtStart || room.attempt === 0) return;
      sendPrepare(room, audio);
    } catch (error) {
      if (!rooms.has(room.id) || room.phase !== 'prepare' || room.currentIndex !== index) return;
      console.warn(`[game] 第 ${index + 1} 题音频自动重试失败：${error.message}`);
      failRoom(room, 'AUDIO_FAILED', '音频连续准备失败，本局结束，请重新匹配');
    } finally {
      room.audioRefreshing = false;
    }
  }

  async function startQuestion(room, index) {
    if (!rooms.has(room.id) || room.phase === 'ended' || room.phase === 'postgame') return;
    clearRoomTimers(room);
    room.currentIndex = index;
    room.phase = 'prepare';
    room.attempt = 0;
    room.prepareRound = 0;
    room.answers = {};
    room.answerSeq = 0;
    room.ready = new Set();
    room.startAt = 0;
    room.deadline = 0;
    room.audioRefreshing = false;
    room.deltas = { [room.players[0].id]: 0, [room.players[1].id]: 0 };
    room.firstCorrectId = null;
    try {
      // 下发前强制复检预取 URL；探测失败会走同曲刷新 → 候补替换。
      const audio = await resolvePlayableAudio(room, index, { verify: true });
      if (!rooms.has(room.id) || room.phase !== 'prepare' || room.currentIndex !== index) return;
      sendPrepare(room, audio);
    } catch (error) {
      console.warn(`[game] 第 ${index + 1} 题准备失败：${error.message}`);
      failRoom(room, 'AUDIO_FAILED', '音频加载失败，本局结束，请重新匹配');
    }
  }

  function beginPlay(room) {
    if (!rooms.has(room.id) || room.phase !== 'prepare') return;
    // 只有所有真人玩家都明确回报 ready 才开题；bot 没有音频，不参与等待。
    const humans = room.players.filter((player) => !player.isBot);
    if (humans.length === 0 || !humans.every((player) => room.ready.has(player.id))) return;
    if (room.timers.prepareTimer) clearTimeout(room.timers.prepareTimer);
    room.timers.prepareTimer = null;
    room.phase = 'playing';
    room.startAt = Date.now() + 300;
    room.deadline = room.startAt + config.ANSWER_MS;
    room.answers = {};
    room.answerSeq = 0;
    room.deltas = { [room.players[0].id]: 0, [room.players[1].id]: 0 };
    room.firstCorrectId = null;
    const question = room.questions[room.currentIndex];
    const payload = {
      index: room.currentIndex,
      attempt: room.attempt,
      total: room.questions.length,
      options: publicOptions(question),
      startAt: room.startAt,
      durationMs: config.ANSWER_MS,
    };
    for (const player of room.players) send(player.ws, 'question:start', payload);
    room.timers.answerTimer = setTimeout(() => completeQuestion(room), 300 + config.ANSWER_MS + 20);
    scheduleBotAnswer(room);
  }

  function scheduleBotAnswer(room) {
    const bot = room.players.find((player) => player.isBot);
    if (!bot) return;
    const question = room.questions[room.currentIndex];
    if (!question) return;
    const difficulty = typeof library?.getBotDifficulty === 'function' ? library.getBotDifficulty() : null;
    const accuracy = difficulty
      ? difficulty.accuracy
      : Math.max(0, Math.min(1, Number(config.BOT_ACCURACY) || 0));
    const willCorrect = crypto.randomInt(0, 10000) < Math.round(accuracy * 10000);
    const wrongOptions = question.options.filter((option) => option.id !== question.correctOptionId);
    const optionId = willCorrect
      ? question.correctOptionId
      : wrongOptions[crypto.randomInt(0, Math.max(1, wrongOptions.length))].id;
    const answerMs = Math.max(100, Number(config.ANSWER_MS) || 10000);
    const safeMax = Math.max(50, answerMs - 150);
    const rawMin = difficulty ? difficulty.minMs : Number(config.BOT_ANSWER_MIN_MS) || 0;
    const rawMax = difficulty ? difficulty.maxMs : Number(config.BOT_ANSWER_MAX_MS) || rawMin;
    const minDelay = Math.min(Math.max(0, rawMin), safeMax);
    const maxDelay = Math.min(
      Math.max(minDelay, rawMax),
      safeMax
    );
    const delay = minDelay + crypto.randomInt(0, Math.max(1, maxDelay - minDelay + 1));
    const plan = {
      optionId,
      willCorrect,
      delay,
      timer: null,
      followUpScheduled: false,
      fired: false,
    };
    room.botPlan = plan;
    const target = room.startAt + delay;
    room.timers.botTimer = setTimeout(
      () => fireBotAnswer(room, room.currentIndex),
      Math.max(0, target - Date.now())
    );
  }

  function fireBotAnswer(room, index) {
    if (!rooms.has(room.id) || room.phase !== 'playing' || room.currentIndex !== index) return;
    const plan = room.botPlan;
    if (!plan || plan.fired) return;
    const bot = room.players.find((player) => player.isBot);
    if (!bot) return;
    plan.fired = true;
    room.timers.botTimer = null;
    handleAnswer(bot, { index, optionId: plan.optionId });
  }

  function scheduleBotFollowUp(room, human) {
    const bot = room.players.find((player) => player.isBot);
    const plan = room.botPlan;
    if (!bot || !plan || !plan.willCorrect || plan.fired || plan.followUpScheduled) return;
    const question = room.questions[room.currentIndex];
    const answer = room.answers[human.id];
    if (!answer || answer.optionId !== question.correctOptionId) return;
    const difficulty = typeof library?.getBotDifficulty === 'function' ? library.getBotDifficulty() : null;
    const followUp = Math.max(0, difficulty ? difficulty.followUpMs : Number(config.BOT_FOLLOW_UP_MS) || 1000);
    const latest = Math.max(Date.now(), room.deadline - 20);
    const target = Math.min(answer.at + followUp, latest);
    plan.followUpScheduled = true;
    if (room.timers.botTimer) clearTimeout(room.timers.botTimer);
    room.timers.botTimer = setTimeout(
      () => fireBotAnswer(room, room.currentIndex),
      Math.max(0, target - Date.now())
    );
  }

  function handleReady(player, payload) {
    const room = player.room;
    if (!room || !rooms.has(room.id)) return;
    if (room.phase !== 'prepare' || Number(payload.index) !== room.currentIndex) return;
    if (player.isBot || room.audioRefreshing) return;
    if (!attemptMatches(payload, room)) return;
    room.ready.add(player.id);
    const humans = room.players.filter((item) => !item.isBot);
    if (humans.length > 0 && humans.every((item) => room.ready.has(item.id))) beginPlay(room);
  }

  function handleAnswer(player, payload) {
    const room = player.room;
    if (!room || !rooms.has(room.id)) return sendError(player, 'NOT_IN_ROOM', '当前不在对局中');
    if (room.phase === 'reveal') return sendError(player, 'ANSWER_TOO_LATE', '本题已揭晓');
    if (room.phase !== 'playing') return sendError(player, 'NOT_ANSWERING', '当前不在答题阶段');
    if (Number(payload.index) !== room.currentIndex) {
      return sendError(player, 'WRONG_QUESTION', '题目已切换');
    }
    const question = room.questions[room.currentIndex];
    const optionId = typeof payload.optionId === 'string' ? payload.optionId : '';
    if (!question.options.some((option) => option.id === optionId)) {
      return sendError(player, 'INVALID_OPTION', '选项不存在');
    }
    if (room.answers[player.id]) {
      return sendError(player, 'ALREADY_ANSWERED', '每题只能提交一次');
    }
    const now = Date.now();
    if (now < room.startAt) {
      return sendError(player, 'ANSWER_TOO_EARLY', '答题还没开始');
    }
    if (now > room.deadline + 80) {
      return sendError(player, 'ANSWER_TOO_LATE', '答题时间已到');
    }
    room.answers[player.id] = { optionId, at: now, seq: room.answerSeq++ };
    const isCorrect = optionId === question.correctOptionId;
    let delta = 0;
    if (isCorrect) {
      if (!room.firstCorrectId) {
        room.firstCorrectId = player.id;
        delta = config.FIRST_CORRECT;
      } else {
        delta = config.LATER_CORRECT;
      }
      room.deltas[player.id] = (room.deltas[player.id] || 0) + delta;
      room.scores[player.id] = (room.scores[player.id] || 0) + delta;
    }
    send(player.ws, 'answer:ack', { index: room.currentIndex });
    // 作答者立即知道自己的对错和本题得分；正确答案与双方结果仍等双方作答/超时后统一揭晓，避免通过聊天泄露答案。
    const answeredCount = Object.keys(room.answers).length;
    send(player.ws, 'answer:result', {
      index: room.currentIndex,
      optionId,
      correct: isCorrect,
      delta,
      yourScore: room.scores[player.id] || 0,
      waitingForOpponent: answeredCount < room.players.length,
    });
    if (!player.isBot && isCorrect) scheduleBotFollowUp(room, player);
    if (Object.keys(room.answers).length >= 2) completeQuestion(room);
  }

  function completeQuestion(room) {
    if (!rooms.has(room.id) || room.phase !== 'playing') return;
    clearRoomTimers(room);
    room.phase = 'reveal';
    const question = room.questions[room.currentIndex];
    const [p1, p2] = room.players;
    const deltas = {
      [p1.id]: room.deltas?.[p1.id] || 0,
      [p2.id]: room.deltas?.[p2.id] || 0,
    };
    const bothAnswered = room.players.every((player) => Boolean(room.answers[player.id]));

    const entry = {
      index: room.currentIndex,
      correctOptionId: question.correctOptionId,
      correctText: question.song.name,
      song: { ...question.song },
      choices: {},
      deltas: { ...deltas },
      correct: {},
    };
    for (const player of room.players) {
      entry.choices[player.id] = room.answers[player.id]?.optionId || null;
      entry.correct[player.id] = room.answers[player.id]?.optionId === question.correctOptionId;
    }
    room.history.push(entry);

    for (const player of room.players) {
      const opponent = room.players.find((item) => item !== player);
      send(player.ws, 'question:complete', {
        index: room.currentIndex,
        total: room.questions.length,
        correctOptionId: question.correctOptionId,
        correctText: question.song.name,
        song: entry.song,
        yourChoice: entry.choices[player.id],
        opponentChoice: entry.choices[opponent.id],
        yourDelta: deltas[player.id],
        opponentDelta: deltas[opponent.id],
        yourScore: room.scores[player.id],
        opponentScore: room.scores[opponent.id],
        youCorrect: entry.correct[player.id],
        opponentCorrect: entry.correct[opponent.id],
        timedOut: !bothAnswered,
      });
    }

    const nextIndex = room.currentIndex + 1;
    room.timers.revealTimer = setTimeout(() => {
      if (!rooms.has(room.id) || room.phase !== 'reveal') return;
      if (nextIndex < room.questions.length) void startQuestion(room, nextIndex);
      else endGame(room);
    }, config.REVEAL_MS);
  }

  async function prefetchQuestion(room, index) {
    if (!rooms.has(room.id) || room.phase === 'ended' || room.phase === 'postgame') return;
    try {
      await resolvePlayableAudio(room, index);
    } catch (error) {
      console.warn(`[game] 预取第 ${index + 1} 题失败，开始该题时再重试：${error.message}`);
    }
  }

  function endGame(room, { forfeitBy = null } = {}) {
    if (!rooms.has(room.id) || room.phase === 'ended' || room.phase === 'postgame') return;
    clearRoomTimers(room);
    room.phase = 'ended';
    const [p1, p2] = room.players;
    const forfeiter = forfeitBy ? room.players.find((player) => player === forfeitBy) : null;
    const remaining = forfeiter ? room.players.find((player) => player !== forfeiter) : null;
    let winnerId = null;
    if (forfeiter && remaining) winnerId = remaining.userId || null;
    else if (room.scores[p1.id] > room.scores[p2.id]) winnerId = p1.userId || null;
    else if (room.scores[p2.id] > room.scores[p1.id]) winnerId = p2.userId || null;
    let recorded = false;
    if (auth && typeof auth.recordGame === 'function' && !room.recorded) {
      room.recorded = true;
      try {
        const entries = [];
        for (const player of room.players) {
          if (!player.userId) continue;
          const opponent = player === p1 ? p2 : p1;
          const yourScore = Number(room.scores[player.id]) || 0;
          const opponentScore = Number(room.scores[opponent.id]) || 0;
          let result;
          if (forfeiter) result = player === forfeiter ? 'loss' : 'win';
          else if (yourScore > opponentScore) result = 'win';
          else if (yourScore < opponentScore) result = 'loss';
          else result = 'draw';
          entries.push({
            userId: player.userId,
            opponentId: opponent.userId || null,
          opponentName: opponent.profile?.nickname || '对手',
            yourScore,
            opponentScore,
            result,
            forfeit: Boolean(forfeiter),
          });
        }
        auth.recordGame({
          playerIds: room.players.map((player) => player.userId).filter(Boolean),
          winnerId,
          entries,
        });
        recorded = true;
      } catch (error) {
        console.warn(`[game] 记录对局统计失败：${error.message}`);
      }
    }
    const isBotRoom = Boolean(room.bot);
    const bothOnline =
      room.players.length === 2 &&
      room.players.every((player) => player.isBot || (player.ws && player.ws.readyState === WS_OPEN));
    // 只要还有在线真人，赛后房间就保留用于查看战绩、聊天记录和（双方都在时）再战；
    // 认输/掉线同样保留给另一方查看历史，最后一人退出或空闲超时才删除。
    const postgame = room.players.some(
      (player) => !player.isBot && player !== forfeiter && player.ws && player.ws.readyState === WS_OPEN,
    );
    const chatAvailable = postgame && bothOnline && !forfeiter;
    const rematchAvailable = chatAvailable;
    for (const player of room.players) {
      const opponent = player === p1 ? p2 : p1;
      const yourScore = room.scores[player.id];
      const opponentScore = room.scores[opponent.id];
      const winner = forfeiter
        ? (player === forfeiter ? 'opponent' : 'you')
        : yourScore > opponentScore ? 'you' : yourScore < opponentScore ? 'opponent' : 'draw';
      const summary = room.history.map((entry) => ({
        index: entry.index + 1,
        song: entry.song,
        correctOptionId: entry.correctOptionId,
        yourChoice: entry.choices[player.id],
        opponentChoice: entry.choices[opponent.id],
        yourDelta: entry.deltas[player.id],
        opponentDelta: entry.deltas[opponent.id],
        youCorrect: entry.correct[player.id],
        opponentCorrect: entry.correct[opponent.id],
      }));
      send(player.ws, 'game:end', {
        yourScore,
        opponentScore,
        winner,
        summary,
        total: room.questions.length,
        recorded,
        forfeit: Boolean(forfeiter),
        reason: forfeiter ? 'forfeit' : 'score',
        opponentId: opponent.userId || null,
        opponentIsBot: Boolean(opponent.isBot),
        postgame,
        chatAvailable,
        rematchAvailable,
        rematchTtlMs: REMATCH_TTL_MS,
        round: Number(room.round) || 1,
      });
    }

    if (!postgame) {
      for (const player of room.players) {
        player.room = null;
        player.state = 'connected';
        player.chatCount = 0;
        player.lastChatAt = 0;
      }
      rooms.delete(room.id);
      notifyPresence();
      return;
    }

    room.phase = 'postgame';
    room.chatOpen = chatAvailable;
    room.questions = [];
    room.pool = [];
    room.backup = [];
    room.currentIndex = -1;
    room.answers = {};
    room.ready = new Set();
    room.audioRefreshing = false;
    room.audioInflight = new Map();
    room.botPlan = null;
    room.firstCorrectId = null;
    room.startAt = 0;
    room.deadline = 0;
    room.postgameDeadline = isBotRoom && chatAvailable ? Date.now() + BOT_POSTGAME_WAIT_MS : 0;
    room.rematch = { fromId: null, expiresAt: 0, timer: null, starting: false };

    for (const player of room.players) {
      player.room = room;
      player.state = 'room';
    }
    armPostgameIdleTimer(room);
    if (isBotRoom && chatAvailable) scheduleBotPostgameExit(room);
    notifyPresence();
  }

  function handleChat(player, payload) {
    const room = player.room;
    if (!room || !rooms.has(room.id)) return sendError(player, 'NOT_IN_ROOM', '进入对局后才能聊天');
    if (room.phase === 'ended' || !room.chatOpen) {
      return sendError(player, 'CHAT_UNAVAILABLE', '对方已离开，仅可查看聊天记录');
    }
    let text = typeof payload.text === 'string' ? payload.text : '';
    text = text.replace(config.CHAT_BLOCK_PATTERN, '').trim();
    const length = Array.from(text).length;
    if (length < 1 || length > config.CHAT_MAX_LEN) {
      return sendError(player, 'INVALID_CHAT', `聊天内容需为 1–${config.CHAT_MAX_LEN} 个字符`);
    }
    const now = Date.now();
    if (player.lastChatAt && now - player.lastChatAt < config.CHAT_MIN_INTERVAL_MS) {
      return sendError(player, 'CHAT_TOO_FAST', '发送太快，请稍后再试');
    }
    if (player.chatCount >= config.CHAT_MAX_PER_GAME) {
      return sendError(player, 'CHAT_LIMIT_REACHED', '本局聊天条数已达上限');
    }
    player.lastChatAt = now;
    player.chatCount += 1;
    for (const target of room.players) {
      send(target.ws, 'chat:message', {
        from: target === player ? 'you' : 'opponent',
        text,
        at: now,
      });
    }
    if (room.phase === 'postgame') armPostgameIdleTimer(room);
  }

  async function handleAudioError(player, payload) {
    const room = player.room;
    if (!room || !rooms.has(room.id)) return;
    if (room.phase !== 'prepare' || Number(payload.index) !== room.currentIndex) return;
    if (!attemptMatches(payload, room)) return;
    await retryPrepare(room, {
      reason: typeof payload.reason === 'string' && payload.reason ? payload.reason.slice(0, 80) : 'client_audio_error',
      attempt: room.attempt,
    });
  }

  async function handleMessage(player, type, payload) {
    switch (type) {
      case 'queue:join':
        return handleQueueJoin(player, payload);
      case 'queue:cancel':
        return handleQueueCancel(player);
      case 'question:ready':
        return handleReady(player, payload);
      case 'question:audio_error':
        return handleAudioError(player, payload);
      case 'answer':
        return handleAnswer(player, payload);
      case 'chat:send':
        return handleChat(player, payload);
      case 'invite:send':
        return handleInviteSend(player, payload);
      case 'invite:accept':
        return handleInviteAccept(player, payload);
      case 'invite:decline':
        return handleInviteDecline(player, payload);
      case 'invite:cancel':
        return handleInviteCancel(player, payload);
      case 'postgame:leave':
        return handlePostgameLeave(player);
      case 'rematch:invite':
        return handleRematchInvite(player);
      case 'rematch:respond':
        return handleRematchRespond(player, payload);
      case 'rematch:cancel':
        return handleRematchCancel(player);
      default:
        return sendError(player, 'UNKNOWN_EVENT', `未知消息类型：${String(type).slice(0, 40)}`);
    }
  }

  function handleDisconnect(player) {
    if (!players.has(player.ws)) return;
    players.delete(player.ws);
    clearBotTimer(player);
    cancelInvitesForUser(player.userId, 'unavailable');
    removeFromQueue(player);
    const room = player.room;
    if (room && rooms.has(room.id)) {
      if (room.phase === 'postgame') leavePostgameRoom(player, { disconnected: true });
      else endGame(room, { forfeitBy: player });
    }
    player.room = null;
    player.state = 'closed';
    notifyPresence();
  }

  function attach(ws, options = {}) {
    const user = options.user || null;
    const player = {
      id: crypto.randomUUID(),
      ws,
      userId: user ? Number(user.id) : null,
      user,
      state: 'connected',
      room: null,
      profile: null,
      isBot: false,
      botTimer: null,
      queueAt: 0,
      chatCount: 0,
      lastChatAt: 0,
      connectedAt: Date.now(),
    };
    players.set(ws, player);
    notifyPresence();
    ws.on('message', (data) => {
      let message;
      try {
        message = JSON.parse(data.toString());
      } catch {
        return sendError(player, 'BAD_JSON', '消息不是合法 JSON');
      }
      if (!message || typeof message !== 'object' || typeof message.type !== 'string') {
        return sendError(player, 'BAD_MESSAGE', '消息格式不正确');
      }
      const payload = message.payload && typeof message.payload === 'object' ? message.payload : {};
      Promise.resolve(handleMessage(player, message.type, payload)).catch((error) => {
        console.error('[game] 处理消息异常', error);
        sendError(player, 'INTERNAL_ERROR', '服务暂时不可用，请稍后重试');
      });
    });
    ws.on('close', () => handleDisconnect(player));
    ws.on('error', () => handleDisconnect(player));
    return player;
  }

  function getStats() {
    const presence = getPresence();
    return {
      players: players.size,
      queue: queue.length,
      rooms: rooms.size,
      queued: queue.map((player) => player.profile?.nickname || ''),
      online: presence.online,
      matching: presence.matching,
      presence,
    };
  }

  function shutdown() {
    for (const room of rooms.values()) clearRoomTimers(room);
    for (const player of players.values()) clearBotTimer(player);
    for (const invite of invites.values()) {
      if (invite.timer) clearTimeout(invite.timer);
    }
    invites.clear();
    rooms.clear();
    queue.length = 0;
    players.clear();
    if (ownsPacks) packManager.stop();
  }

  return {
    attach,
    getStats,
    getPresence,
    getUserActivity,
    notifyUser,
    shutdown,
    validateProfile,
    packManager,
    _state: { queue, rooms, players, invites },
  };
}

module.exports = { createGame, validateProfile: (input, config = defaultConfig) => createGame({ config }).validateProfile(input) };
