'use strict';

const defaultConfig = require('./config');

/**
 * 音频可用性探测。
 *
 * 只读取开头一小段（Range），验证地址确实能返回音频数据，避免把
 * 403/404/HTML 页面或过期链接交给浏览器。探测结果按 URL 缓存，
 * 同一 URL 的并发探测会合并，避免对音乐 CDN 造成额外压力。
 */

const AUDIO_CONTENT_TYPE = /^(audio\/|video\/mp4|application\/(mp4|octet-stream)|binary\/octet-stream)/i;
const TEXT_CONTENT_TYPE = /^(text\/|application\/(json|xml|javascript|xhtml\+xml))/i;

let metadataModulePromise = null;

async function defaultParseDuration(buffer, { contentType = '', totalBytes = null } = {}) {
  if (!metadataModulePromise) metadataModulePromise = import('music-metadata');
  const { parseBuffer } = await metadataModulePromise;
  const value = String(contentType || '').toLowerCase();
  const mimeType = /mpeg|mp3/.test(value) ? 'audio/mpeg' : /mp4|m4a/.test(value) ? 'audio/mp4' : undefined;
  const metadata = await parseBuffer(new Uint8Array(buffer), {
    ...(mimeType ? { mimeType } : {}),
    ...(totalBytes ? { size: totalBytes } : {}),
  });
  const durationSeconds = Number(metadata?.format?.duration);
  return Number.isFinite(durationSeconds) && durationSeconds > 0 ? durationSeconds : null;
}

function isAudioContentType(contentType) {
  const value = String(contentType || '').trim().toLowerCase();
  if (!value) return true; // 某些 CDN 不返回类型，交给字节与时长兜底
  if (TEXT_CONTENT_TYPE.test(value)) return false;
  return AUDIO_CONTENT_TYPE.test(value);
}

function parseTotalBytes(contentRange) {
  if (!contentRange) return null;
  const match = /(?:^|\/)\s*(\d+)\s*$/.exec(String(contentRange));
  return match ? Number(match[1]) : null;
}

function looksLikeText(bytes) {
  if (!bytes || bytes.length < 2) return false;
  let start = 0;
  // 跳过 UTF-8 BOM
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) start = 3;
  const sample = bytes.subarray(start, Math.min(bytes.length, start + 64)).toString('utf8').trimStart().toLowerCase();
  return sample.startsWith('<!doctype') || sample.startsWith('<html') || sample.startsWith('{') || sample.startsWith('[');
}

function createAudioProbe({
  config: cfg = defaultConfig,
  fetchImpl = globalThis.fetch,
  parseDurationImpl = defaultParseDuration,
} = {}) {
  const urlCache = new Map(); // url -> { ok, reason, ..., expiresAt }
  const inflight = new Map(); // url -> Promise<result>
  const waiters = [];
  const stats = { probes: 0, passed: 0, failed: 0, cacheHits: 0, timeouts: 0, active: 0, maxActive: 0 };
  const maxConcurrency = Math.max(1, Number(cfg.AUDIO_PROBE_CONCURRENCY) || 4);
  const probeBytes = Math.max(1024, Number(cfg.AUDIO_PROBE_BYTES) || 131072);
  const minBytes = Math.max(1, Math.min(probeBytes, Number(cfg.AUDIO_PROBE_MIN_BYTES) || 16384));
  const timeoutMs = Math.max(50, Number(cfg.AUDIO_PROBE_TIMEOUT_MS) || 2500);
  const configuredMinDuration = Number(cfg.AUDIO_PROBE_MIN_DURATION_SECONDS);
  const minDurationSeconds = Number.isFinite(configuredMinDuration)
    ? Math.max(0, configuredMinDuration)
    : Math.max(0, (Number(cfg.CLIP_START_SECONDS) || 8) + (Number(cfg.CLIP_SECONDS) || 10));
  const okTtlMs = Math.max(1000, Number(cfg.AUDIO_PROBE_CACHE_TTL_MS) || 60000);
  const failTtlMs = Math.max(1000, Number(cfg.AUDIO_PROBE_NEGATIVE_TTL_MS) || 60000);
  const cacheMax = Math.max(50, Number(cfg.AUDIO_PROBE_CACHE_MAX) || 1000);

  async function withLimit(fn) {
    while (stats.active >= maxConcurrency) {
      await new Promise((resolve) => waiters.push(resolve));
    }
    stats.active += 1;
    stats.maxActive = Math.max(stats.maxActive, stats.active);
    try {
      return await fn();
    } finally {
      stats.active -= 1;
      const next = waiters.shift();
      if (next) next();
    }
  }

  function remember(url, result) {
    const ttl = result.ok ? okTtlMs : failTtlMs;
    urlCache.set(url, { ...result, expiresAt: Date.now() + ttl });
    if (urlCache.size > cacheMax) {
      const oldest = urlCache.keys().next().value;
      if (oldest !== undefined) urlCache.delete(oldest);
    }
  }

  function failure(reason, extra = {}) {
    return { ok: false, reason, ...extra };
  }

  async function rawProbe(url, minSeconds = minDurationSeconds) {
    if (!url || typeof url !== 'string') return failure('invalid_url');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let reader = null;
    try {
      const response = await fetchImpl(url, {
        method: 'GET',
        redirect: 'follow',
        signal: controller.signal,
        headers: {
          range: `bytes=0-${probeBytes - 1}`,
          accept: 'audio/*,*/*;q=0.8',
          'user-agent': 'UDG-AudioProbe/1.0',
        },
      });
      const status = response.status;
      const contentType = response.headers.get('content-type') || '';
      if (status !== 200 && status !== 206) {
        if (response.body?.cancel) await response.body.cancel().catch(() => {});
        return failure(`http_${status}`, { status, contentType });
      }
      if (!isAudioContentType(contentType)) {
        if (response.body?.cancel) await response.body.cancel().catch(() => {});
        return failure('not_audio', { status, contentType });
      }
      const totalBytes =
        parseTotalBytes(response.headers.get('content-range')) ??
        (status === 200 ? Number(response.headers.get('content-length')) || null : null);
      if (totalBytes !== null && totalBytes < minBytes) {
        if (response.body?.cancel) await response.body.cancel().catch(() => {});
        return failure('too_short', { status, contentType, totalBytes, bytes: 0 });
      }
      if (!response.body || typeof response.body.getReader !== 'function') {
        return failure('no_body', { status, contentType, totalBytes });
      }
      reader = response.body.getReader();
      let bytes = 0;
      let first = null;
      const chunks = [];
      let collected = 0;
      while (bytes < probeBytes) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value || value.length === 0) continue;
        const copy = Buffer.from(value);
        if (!first) first = copy.subarray(0, Math.min(copy.length, 64));
        if (collected < probeBytes) {
          const take = Math.min(copy.length, probeBytes - collected);
          chunks.push(copy.subarray(0, take));
          collected += take;
        }
        bytes += value.length;
      }
      try {
        await reader.cancel();
      } catch {
        // ignore
      }
      reader = null;
      if (bytes < minBytes) {
        return failure('too_short', { status, contentType, totalBytes, bytes });
      }
      if (looksLikeText(first)) {
        return failure('not_audio', { status, contentType, totalBytes, bytes });
      }
      let durationSeconds = null;
      if (minSeconds > 0 && typeof parseDurationImpl === 'function') {
        try {
          const parsed = Number(
            await parseDurationImpl(Buffer.concat(chunks), { contentType, status, totalBytes, mimeType: '' })
          );
          durationSeconds = Number.isFinite(parsed) && parsed > 0 ? parsed : null;
        } catch {
          // 少见的编码格式可能无法从开头片段解析时长，交给浏览器端最终校验，避免误杀。
          durationSeconds = null;
        }
        if (durationSeconds !== null && durationSeconds + 0.1 < minSeconds) {
          return failure('duration_too_short', {
            status,
            contentType,
            totalBytes,
            bytes,
            durationSeconds,
            minDurationSeconds: minSeconds,
          });
        }
      }
      return { ok: true, reason: 'ok', status, contentType, totalBytes, bytes, durationSeconds };
    } catch (error) {
      const timedOut = error?.name === 'AbortError';
      if (timedOut) stats.timeouts += 1;
      return failure(timedOut ? 'timeout' : 'network_error', { error: error?.message || String(error) });
    } finally {
      clearTimeout(timer);
      if (reader) {
        try {
          await reader.cancel();
        } catch {
          // ignore
        }
      }
    }
  }

  /**
   * 探测一个音频 URL。返回 { ok, reason, status, contentType, bytes, cached }，
   * 不抛出网络错误（统一折算成 ok:false），便于调用方决定换歌。
   */
  async function checkUrl(url, { force = false, minDurationSeconds: requestedMinDuration } = {}) {
    const key = String(url || '');
    const requestedMin = Number(requestedMinDuration);
    const requiredMinDuration = Number.isFinite(requestedMin) && requestedMin > 0
      ? requestedMin
      : minDurationSeconds;
    // 普通探测缓存可能只验证了 18 秒；首页 BGM 要求整首歌至少 90 秒，
    // 这类更严格的校验不能复用普通缓存或并发请求的结果。
    const needsStrongerCheck = requiredMinDuration > minDurationSeconds;
    const cached = urlCache.get(key);
    if (!force && !needsStrongerCheck && cached) {
      if (cached.expiresAt > Date.now()) {
        stats.cacheHits += 1;
        return { ...cached, cached: true };
      }
      urlCache.delete(key);
    }
    const pending = inflight.get(key);
    if (pending && !needsStrongerCheck) return pending;
    let promise;
    promise = withLimit(async () => {
      stats.probes += 1;
      const result = await rawProbe(key, requiredMinDuration);
      if (result.ok) stats.passed += 1;
      else stats.failed += 1;
      const stored = { ...result, checkedAt: Date.now(), cached: false };
      // 严格校验失败只代表“不够长/不是完整歌曲”，不能污染普通游戏探测的失败缓存。
      if (result.ok || !needsStrongerCheck) remember(key, stored);
      return stored;
    }).finally(() => {
      if (inflight.get(key) === promise) inflight.delete(key);
    });
    inflight.set(key, promise);
    return promise;
  }

  function invalidateUrl(url) {
    urlCache.delete(String(url || ''));
  }

  function reset() {
    urlCache.clear();
    inflight.clear();
    stats.probes = 0;
    stats.passed = 0;
    stats.failed = 0;
    stats.cacheHits = 0;
    stats.timeouts = 0;
    stats.maxActive = 0;
  }

  function getStats() {
    return { ...stats, cachedUrls: urlCache.size, inflight: inflight.size };
  }

  return { checkUrl, invalidateUrl, reset, getStats, _state: { urlCache, inflight, stats } };
}

module.exports = { createAudioProbe, isAudioContentType, parseTotalBytes, defaultParseDuration };
