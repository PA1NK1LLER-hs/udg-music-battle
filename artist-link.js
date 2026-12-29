'use strict';

class ArtistLinkError extends Error {
  constructor(message, code = 'INVALID_ARTIST_LINK', status = 400) {
    super(message);
    this.name = 'ArtistLinkError';
    this.code = code;
    this.status = status;
  }
}

function isAllowedNetEaseHost(hostname) {
  const host = String(hostname || '').toLowerCase().replace(/\.$/, '');
  return (
    host === '163cn.tv' ||
    host.endsWith('.163cn.tv') ||
    host === 'music.163.com' ||
    host.endsWith('.music.163.com')
  );
}

function assertAllowedUrl(url) {
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new ArtistLinkError('只支持网易云音乐的 http/https 分享链接', 'INVALID_ARTIST_LINK', 400);
  }
  if (!isAllowedNetEaseHost(url.hostname)) {
    throw new ArtistLinkError('只支持网易云音乐歌手主页或 163cn.tv 分享短链接', 'INVALID_ARTIST_LINK', 400);
  }
}

function extractArtistIdFromUrl(input) {
  let url;
  try {
    url = input instanceof URL ? input : new URL(String(input || ''));
  } catch {
    return '';
  }
  const candidates = [];
  for (const key of ['id', 'artistId', 'artist_id']) {
    if (url.searchParams.has(key)) candidates.push(url.searchParams.get(key));
  }
  const hash = String(url.hash || '');
  const hashQueryIndex = hash.indexOf('?');
  if (hashQueryIndex >= 0) {
    const query = new URLSearchParams(hash.slice(hashQueryIndex + 1));
    for (const key of ['id', 'artistId', 'artist_id']) {
      if (query.has(key)) candidates.push(query.get(key));
    }
  }
  for (const candidate of candidates) {
    const value = String(candidate || '').trim();
    if (/^\d{1,20}$/.test(value) && value !== '0') return value;
  }
  const pathMatch = url.pathname.match(/\/artist\/(\d{1,20})(?:\/|$)/i);
  if (pathMatch && pathMatch[1] !== '0') return pathMatch[1];
  return '';
}

/**
 * 解析网易云音乐分享文本/主页链接，返回歌手 ID。
 * 支持：分享文本、完整主页 URL、163cn.tv 短链接（跟随 302）、纯数字 ID。
 * 仅访问网易云白名单域名，并限制重定向次数，避免 SSRF/开放重定向。
 */
async function resolveArtistShareLink(rawInput, { fetchImpl = globalThis.fetch, timeoutMs = 8000, maxRedirects = 5 } = {}) {
  const text = typeof rawInput === 'string' ? rawInput.trim() : '';
  if (!text) {
    throw new ArtistLinkError('请粘贴网易云音乐歌手分享文本、主页链接或歌手 ID', 'INVALID_ARTIST_LINK', 400);
  }
  if (/^\d{1,20}$/.test(text) && text !== '0') {
    return { id: text, url: '', via: 'id' };
  }

  const matches = text.match(/https?:\/\/[^\s<>"'，。；）】）]+/gi) || [];
  if (!matches.length) {
    throw new ArtistLinkError('文本里没有识别到链接，请粘贴完整的网易云分享内容', 'INVALID_ARTIST_LINK', 400);
  }
  let current;
  try {
    current = new URL(matches[0].replace(/[.,;:!?)\]}》」』]+$/g, ''));
  } catch {
    throw new ArtistLinkError('分享链接格式不正确', 'INVALID_ARTIST_LINK', 400);
  }
  assertAllowedUrl(current);

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const directId = extractArtistIdFromUrl(current);
    if (directId) return { id: directId, url: current.href, via: 'url' };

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
    } catch (error) {
      throw new ArtistLinkError('无法访问分享链接，请稍后重试', 'ARTIST_LINK_FETCH_FAILED', 502);
    }

    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get('location');
      if (!location) {
        throw new ArtistLinkError('分享链接没有返回有效跳转，请复制完整的歌手主页链接', 'INVALID_ARTIST_LINK', 400);
      }
      if (hop >= maxRedirects) {
        throw new ArtistLinkError('分享链接跳转次数过多，请直接粘贴歌手主页链接', 'INVALID_ARTIST_LINK', 400);
      }
      let next;
      try {
        next = new URL(location, current);
      } catch {
        throw new ArtistLinkError('分享链接跳转地址不正确', 'INVALID_ARTIST_LINK', 400);
      }
      assertAllowedUrl(next);
      current = next;
      continue;
    }

    if (!response.ok) {
      throw new ArtistLinkError(`分享链接打开失败（HTTP ${response.status}）`, 'ARTIST_LINK_FETCH_FAILED', 502);
    }
    const html = typeof response.text === 'function' ? await response.text().catch(() => '') : '';
    // 少数短链会返回 200 的中转页，而不是 302；只接受带歌手 id 的网易云地址。
    const embedded = String(html || '').match(/https?:\/\/[^"'<>\\\s]*music\.163\.com[^"'<>\\\s]*artist[^"'<>\\\s]*[?&]id=\d+/i);
    if (embedded && embedded[0]) {
      const next = new URL(embedded[0].replace(/&amp;/g, '&'));
      assertAllowedUrl(next);
      if (hop >= maxRedirects) {
        throw new ArtistLinkError('分享链接跳转次数过多，请直接粘贴歌手主页链接', 'INVALID_ARTIST_LINK', 400);
      }
      current = next;
      continue;
    }
    throw new ArtistLinkError('链接里没有识别到歌手 ID，请复制歌手主页或分享链接', 'ARTIST_ID_NOT_FOUND', 400);
  }
  throw new ArtistLinkError('分享链接跳转次数过多，请直接粘贴歌手主页链接', 'INVALID_ARTIST_LINK', 400);
}

module.exports = {
  ArtistLinkError,
  isAllowedNetEaseHost,
  extractArtistIdFromUrl,
  resolveArtistShareLink,
};
