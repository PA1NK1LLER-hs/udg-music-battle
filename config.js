'use strict';

const path = require('path');

function readEnvFile() {
  // 可选：本地 .env（不引入 dotenv 依赖）。已存在的环境变量优先。
  try {
    const fs = require('fs');
    const file = path.join(__dirname, '.env');
    if (!fs.existsSync(file)) return;
    for (const rawLine of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq < 0) continue;
      const key = line.slice(0, eq).trim();
      let value = line.slice(eq + 1).trim();
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      }
      if (key && process.env[key] === undefined) process.env[key] = value;
    }
  } catch {
    // .env 只是本地便利，读取失败不影响启动
  }
}
readEnvFile();

function boolEnv(name, fallback = false) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  return /^(1|true|yes|on)$/i.test(raw);
}

function intEnv(name, fallback) {
  const n = Number(process.env[name]);
  return Number.isFinite(n) ? Math.floor(n) : fallback;
}

function floatEnv(name, fallback) {
  const n = Number(process.env[name]);
  return Number.isFinite(n) ? n : fallback;
}

const config = {
  HOST: process.env.HOST || '127.0.0.1',
  PORT: intEnv('PORT', 3000),
  // 对外可访问的站点根地址（用于生成分享海报二维码）；留空时按请求 Host 推断。
  PUBLIC_BASE_URL: (process.env.PUBLIC_BASE_URL || '').replace(/\/+$/, ''),

  // 音乐源：MFC 独立进程，只允许服务端访问
  MUSIC_API_BASE: (process.env.MUSIC_API_BASE || 'http://127.0.0.1:3456').replace(/\/+$/, ''),
  MUSIC_TIMEOUT_MS: intEnv('MUSIC_TIMEOUT_MS', 6000),
  MUSIC_RETRIES: intEnv('MUSIC_RETRIES', 1),
  FORCE_HTTPS_AUDIO: boolEnv('FORCE_HTTPS_AUDIO', true),

  // 音频可用性探测：返回前端前先验证音频地址确实可播放
  AUDIO_PROBE_ENABLED: boolEnv('AUDIO_PROBE_ENABLED', true),
  AUDIO_PROBE_TIMEOUT_MS: intEnv('AUDIO_PROBE_TIMEOUT_MS', 2500),
  AUDIO_PROBE_CACHE_TTL_MS: intEnv('AUDIO_PROBE_CACHE_TTL_MS', 60 * 1000),
  AUDIO_PROBE_NEGATIVE_TTL_MS: intEnv('AUDIO_PROBE_NEGATIVE_TTL_MS', 60 * 1000),
  AUDIO_PROBE_BYTES: intEnv('AUDIO_PROBE_BYTES', 131072),
  AUDIO_PROBE_MIN_BYTES: intEnv('AUDIO_PROBE_MIN_BYTES', 16384),
  AUDIO_PROBE_MIN_DURATION_SECONDS: floatEnv('AUDIO_PROBE_MIN_DURATION_SECONDS', 18),
  AUDIO_PROBE_CONCURRENCY: intEnv('AUDIO_PROBE_CONCURRENCY', 4),
  AUDIO_PROBE_CACHE_MAX: intEnv('AUDIO_PROBE_CACHE_MAX', 1000),
  AUDIO_PREPARE_MAX_CANDIDATES: intEnv('AUDIO_PREPARE_MAX_CANDIDATES', 4),
  AUDIO_PREPARE_BUDGET_MS: intEnv('AUDIO_PREPARE_BUDGET_MS', 8000),

  // 人机校验与会话
  ALTCHA_HMAC_KEY: process.env.ALTCHA_HMAC_KEY || 'dev-altcha-secret-change-me',
  ALTCHA_MAX_NUMBER: intEnv('ALTCHA_MAX_NUMBER', 50000),
  SESSION_SECRET: process.env.SESSION_SECRET || 'dev-session-secret-change-me',
  PASS_COOKIE_NAME: 'udg_pass',
  PASS_COOKIE_SECONDS: intEnv('PASS_COOKIE_SECONDS', 30 * 60),
  COOKIE_SECURE: boolEnv('COOKIE_SECURE', false),
  DEV_SKIP_CAPTCHA: boolEnv('DEV_SKIP_CAPTCHA', false),

  // 账号、资料与排行榜
  DB_PATH: process.env.DB_PATH || path.join(__dirname, 'data', 'udg.sqlite'),
  USER_COOKIE_NAME: 'udg_user',
  USER_COOKIE_SECONDS: intEnv('USER_COOKIE_SECONDS', 30 * 24 * 60 * 60),
  PASSWORD_MIN: intEnv('PASSWORD_MIN', 4),
  PASSWORD_MAX: intEnv('PASSWORD_MAX', 64),
  TRUST_PROXY: boolEnv('TRUST_PROXY', false),
  REGION_OVERRIDE: process.env.REGION_OVERRIDE || '',
  LEADERBOARD_LIMIT: intEnv('LEADERBOARD_LIMIT', 50),
  LEADERBOARD_MIN_GAMES: intEnv('LEADERBOARD_MIN_GAMES', 1),
  // 综合分 = 胜率 × 局数 / (局数 + 样本权重)。权重越大，越看重长期稳定发挥。
  LEADERBOARD_SAMPLE_WEIGHT: floatEnv('LEADERBOARD_SAMPLE_WEIGHT', 2),
  ARTIST_SUBMIT_WINDOW_MS: intEnv('ARTIST_SUBMIT_WINDOW_MS', 10 * 60 * 1000),
  ARTIST_SUBMIT_MAX: intEnv('ARTIST_SUBMIT_MAX', 5),

  // 管理员后台（默认账号 admin / admin123；上线后请通过环境变量修改）
  ADMIN_USERNAME: process.env.ADMIN_USERNAME || 'admin',
  ADMIN_PASSWORD: process.env.ADMIN_PASSWORD || 'admin123',
  ADMIN_COOKIE_NAME: 'udg_admin',
  ADMIN_COOKIE_SECONDS: intEnv('ADMIN_COOKIE_SECONDS', 8 * 60 * 60),
  // 歌曲维护台独立账号：未配置时关闭该入口，只允许主管理员使用。
  SONG_ADMIN_USERNAME: process.env.SONG_ADMIN_USERNAME || '',
  SONG_ADMIN_PASSWORD: process.env.SONG_ADMIN_PASSWORD || '',
  SONG_ADMIN_COOKIE_NAME: 'udg_song_admin',
  SONG_ADMIN_COOKIE_SECONDS: intEnv('SONG_ADMIN_COOKIE_SECONDS', 8 * 60 * 60),
  // 历史种子缺少头像等资料时，启动后后台补齐
  ARTIST_METADATA_BACKFILL: boolEnv('ARTIST_METADATA_BACKFILL', true),

  // 题包：后台预生成，匹配时直接取用
  ARTIST_CATALOG_TTL_MS: intEnv('ARTIST_CATALOG_TTL_MS', 30 * 60 * 1000),
  PACK_TARGET: intEnv('PACK_TARGET', 3),
  PACK_REFILL_IDLE_MS: intEnv('PACK_REFILL_IDLE_MS', 15000),
  PACK_RETRY_MS: intEnv('PACK_RETRY_MS', 5000),

  // 对局参数
  QUESTION_COUNT: intEnv('QUESTION_COUNT', 10),
  OPTION_COUNT: intEnv('OPTION_COUNT', 4),
  // 每位音乐人按热门顺序筛选可用歌曲后保留的候选数；题包再从候选中随机抽 1 首。
  ARTIST_HOT_SONG_LIMIT: Math.max(1, intEnv('ARTIST_HOT_SONG_LIMIT', 5)),
  ANSWER_MS: intEnv('ANSWER_MS', 10000),
  REVEAL_MS: intEnv('REVEAL_MS', 2500),
  // 等待双方音频就绪的看门狗：超时不会强制开题，而是自动刷新并重试。
  PREPARE_WAIT_MS: intEnv('PREPARE_WAIT_MS', 8000),
  PREPARE_MAX_ROUNDS: intEnv('PREPARE_MAX_ROUNDS', 3),
  // 兼容旧配置项；新流程不再使用“到点强制开题”，请使用 PREPARE_WAIT_MS。
  PREPARE_TIMEOUT_MS: intEnv('PREPARE_TIMEOUT_MS', 1500),
  FIRST_CORRECT: intEnv('FIRST_CORRECT', 10),
  LATER_CORRECT: intEnv('LATER_CORRECT', 6),
  CLIP_START_SECONDS: intEnv('CLIP_START_SECONDS', 8),
  CLIP_SECONDS: intEnv('CLIP_SECONDS', 10),

  // 匹配兜底：10 秒内没有真人对手时，由服务端安排一个人机对手。
  BOT_AFTER_MS: intEnv('BOT_AFTER_MS', 10000),
  BOT_ACCURACY: Math.max(0, Math.min(1, floatEnv('BOT_ACCURACY', 0.65))),
  BOT_ANSWER_MIN_MS: intEnv('BOT_ANSWER_MIN_MS', 2500),
  BOT_ANSWER_MAX_MS: intEnv('BOT_ANSWER_MAX_MS', 7500),
  BOT_FOLLOW_UP_MS: intEnv('BOT_FOLLOW_UP_MS', 1000),
  // 人机正常对局结束后保留赛后房间的时长；期间未收到再来一局邀请则人机离开。
  BOT_POSTGAME_WAIT_MS: intEnv('BOT_POSTGAME_WAIT_MS', 10000),
  // 人机接受“再来一局”邀请前的短暂延迟。
  BOT_REMATCH_ACCEPT_MS: intEnv('BOT_REMATCH_ACCEPT_MS', 600),
  // 赛后房间无人活动的自动清理时间（默认 5 分钟）；最后一人退出或超时后删除房间。
  POSTGAME_IDLE_MS: intEnv('POSTGAME_IDLE_MS', 5 * 60 * 1000),
  BOT_NAMES: ['夜航', '小满', '阿澈', '鹿鸣', '九月', '鱼丸', '南风', '木木', '星野', '阿七', '橘子', '回声'],
  BOT_REGIONS: ['浙江', '广东', '江苏', '上海', '北京', '四川', '湖北', '福建', '山东', '湖南'],

  // 资料与聊天
  NICKNAME_MAX: 12,
  WECHAT_MAX: 40,
  AGE_MIN: 1,
  AGE_MAX: 120,
  GENDERS: ['男', '女', '其他', '保密'],
  CHAT_MAX_LEN: 100,
  CHAT_MIN_INTERVAL_MS: 2000,
  CHAT_MAX_PER_GAME: 1000,
  REMATCH_TTL_MS: intEnv('REMATCH_TTL_MS', 30000),

  // 歌曲缓存（毫秒）
  ARTIST_SONGS_TTL_MS: 30 * 60 * 1000,
  SONG_URL_TTL_MS: 5 * 60 * 1000,
  SONG_URL_CACHE_MAX: 500,
  MUSIC_MAX_CONCURRENCY: intEnv('MUSIC_MAX_CONCURRENCY', 4),

  // 歌手名册种子：仅首次建库（artists 表为空）时写入 SQLite；
  // 之后运行时只从数据库读取，管理员导入/删除都直接改数据库。
  ARTIST_POOL: require('./artists-seed'),

  // 首版不做敏感词库，只做基础空白/控制字符过滤；上线前替换为正式词库
  CHAT_BLOCK_PATTERN: /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,
};

module.exports = config;
