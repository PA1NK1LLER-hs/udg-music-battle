'use strict';

const defaultConfig = require('./config');
const { buildQuestionPack, shuffle } = require('./questions');

/**
 * 题包管理器：后台预生成，匹配时立即取用。
 * 洗牌袋保证名册中的歌手在连续多局中均匀出现，不会连续重复。
 */
function createPackManager({ music, library = null, config = defaultConfig, logger = console } = {}) {
  if (!music || typeof music.getArtistCatalog !== 'function') {
    throw new Error('createPackManager 需要 music.getArtistCatalog');
  }

  const ready = [];
  let bag = [];
  let bagKey = '';
  let running = false;
  let stopped = false;
  let timer = null;
  let generating = null;
  const stats = {
    generated: 0,
    errors: 0,
    lastError: null,
    lastGeneratedAt: 0,
  };

  function schedule(delay) {
    if (!running || stopped || timer) return;
    timer = setTimeout(() => {
      timer = null;
      void refill();
    }, delay);
    if (timer.unref) timer.unref();
  }

  function makeBag(catalog) {
    const key = catalog
      .map((entry) => entry.artist.name)
      .sort()
      .join('|');
    if (bagKey !== key) {
      bagKey = key;
      bag = [];
    }
    if (bag.length < config.QUESTION_COUNT) {
      bag = shuffle(catalog.map((entry) => entry.artist.name));
    }
    return bag.splice(0, config.QUESTION_COUNT);
  }

  async function generateOne() {
    if (generating) return generating;
    generating = (async () => {
      const rawCatalog = await music.getArtistCatalog();
      // 后台给某位音乐人指定过本地曲库时，该歌手只从指定歌曲中出题；未指定的仍用网易云热歌。
      const localByArtist = library && typeof library.getLocalArtistSongMap === 'function'
        ? library.getLocalArtistSongMap()
        : null;
      // 跳过最近被探测/播放判定为不可用的歌曲；若某歌手全部歌曲都坏了，则暂时不参与本包。
      const catalog = rawCatalog
        .map((entry) => {
          const localSongs = localByArtist ? localByArtist.get(String(entry.artist.neteaseId || '')) : null;
          const baseSongs = localSongs && localSongs.length ? localSongs : entry.songs;
          const songs =
            typeof music.isSongBad === 'function'
              ? baseSongs.filter((song) => !music.isSongBad(song.id))
              : baseSongs;
          return songs.length ? { ...entry, songs } : null;
        })
        .filter(Boolean);
      if (catalog.length < config.QUESTION_COUNT) {
        throw new Error(`可用歌手不足：需要至少 ${config.QUESTION_COUNT} 位，当前 ${catalog.length} 位`);
      }
      const artistNames = makeBag(catalog);
      const pack = buildQuestionPack(catalog, {
        count: config.QUESTION_COUNT,
        optionCount: config.OPTION_COUNT,
        artistNames,
      });
      pack.createdAt = Date.now();
      pack.artists = artistNames.slice(0, config.QUESTION_COUNT);
      ready.push(pack);
      stats.generated += 1;
      stats.lastGeneratedAt = pack.createdAt;
      stats.lastError = null;
      return pack;
    })()
      .catch((error) => {
        stats.errors += 1;
        stats.lastError = error.message;
        throw error;
      })
      .finally(() => {
        generating = null;
      });
    return generating;
  }

  async function refill() {
    if (!running || stopped) return;
    if (generating) {
      try {
        await generating;
      } catch {
        // 下面统一记录并安排重试
      }
    }
    while (running && !stopped && ready.length < config.PACK_TARGET) {
      try {
        await generateOne();
      } catch (error) {
        const message = `[packs] 题包生成失败：${error.message}`;
        if (stats.lastError !== error.message) logger.warn?.(message);
        break;
      }
    }
    if (!running || stopped) return;
    schedule(stats.lastError ? config.PACK_RETRY_MS : config.PACK_REFILL_IDLE_MS);
  }

  function start() {
    if (running) return;
    running = true;
    stopped = false;
    void refill();
  }

  function stop() {
    running = false;
    stopped = true;
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  }

  async function takePack() {
    if (!running) {
      running = true;
      stopped = false;
    }
    if (ready.length > 0) {
      const pack = ready.shift();
      schedule(0);
      return pack;
    }
    try {
      return await generateOne();
    } catch (error) {
      schedule(config.PACK_RETRY_MS);
      throw error;
    }
  }

  function getStats() {
    return {
      ready: ready.length,
      target: config.PACK_TARGET,
      generating: Boolean(generating),
      bagLeft: bag.length,
      ...stats,
    };
  }

  function reset() {
    ready.length = 0;
    bag = [];
    bagKey = '';
    stats.generated = 0;
    stats.errors = 0;
    stats.lastError = null;
    stats.lastGeneratedAt = 0;
  }

  return { start, stop, takePack, refill, getStats, reset, _state: { ready, stats } };
}

module.exports = { createPackManager };
