'use strict';

const assert = require('node:assert/strict');
const seed = require('../artists-seed');
const music = require('../music');

const REMOVED = [
  '侯土鳖',
  'Jackie',
  'Kai',
  'Berlin',
  'Cloudboi',
  'OK',
  'Dazzle曹轩',
  '大D(DLyn)',
  'billi0n',
  'anemptycity空城',
  'Etic',
  '河南说唱之神',
  'ashywya',
  'Asen',
  '连麻',
  'MULA SAKEE',
  'dana',
  'Bubbleboy',
  'Way2Sta',
  '邢翰维',
  'PZ',
  '朱婧汐Akini Jing',
  'Sako',
];
const ADDED = {
  Billionhappy: '32501012',
  '5IVE5IVE': '13907021',
  Arthurnevawakes: '49439822',
  '劣': '12905616',
  hpsb: '12642623',
  '尹康': '49232887',
  '心脏士兵': '33125662',
  '春': '55460322',
  皇昶枢: '14925064',
  '卡力老虎': '12205952',
};

assert.equal(Array.isArray(seed), true, 'seed roster should be an array');
assert.equal(seed.length, 80, 'seed roster should contain 80 artists');

const byName = new Map(seed.map((artist) => [String(artist.name).trim().toLowerCase(), artist]));
for (const name of REMOVED) {
  assert.equal(byName.has(name.toLowerCase()), false, `removed artist still present: ${name}`);
}
for (const [name, id] of Object.entries(ADDED)) {
  assert.equal(byName.has(name.toLowerCase()), true, `expected artist missing: ${name}`);
  assert.equal(String(byName.get(name.toLowerCase()).id), id, `unexpected NetEase id for ${name}`);
}

// Taco 在网易云有多个同名账号；必须固定 Human Register 的 Taco（吴博浩）。
assert.equal(String(byName.get('taco')?.id), '35169519', 'Taco must point to the correct NetEase artist id');
assert.equal(String(byName.get('连麻swimming')?.id), '12064019', '连麻Swimming must use its own artist id');
assert.equal(String(byName.get('艾志恒asen')?.id), '12198387', '艾志恒Asen must be retained with its artist id');

const names = seed.map((artist) => String(artist.name).trim().toLowerCase());
assert.equal(new Set(names).size, names.length, 'seed artist names must be unique');
const ids = seed.map((artist) => String(artist.id).trim());
assert.equal(new Set(ids).size, ids.length, 'seed NetEase ids must be unique');
assert.equal(ids.every((id) => /^\d+$/.test(id)), true, 'every seed artist must have an explicit numeric NetEase id');
assert.equal(
  music.isEligibleSong({ id: 1, name: '合作歌曲', ar: [{ id: 1, name: '歌手A' }, { id: 2, name: '歌手B' }], duration: 200000 }),
  true,
  '多位艺人合作的歌曲不再直接排除'
);
assert.equal(
  music.isEligibleSong({ id: 2, name: '合作歌曲 Remix', ar: [{ id: 1, name: '歌手A' }, { id: 2, name: '歌手B' }], duration: 200000 }),
  false,
  '标题黑名单仍应排除 remix/live/伴奏等版本'
);

async function main() {
  const realFetch = global.fetch;
  global.fetch = async (url) => {
    const target = new URL(String(url));
    if (target.pathname === '/search') {
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({
          code: 200,
          result: { artists: [{ id: 1, name: 'Taco' }, { id: 2, name: 'Taco' }] },
        }),
      };
    }
    if (target.pathname === '/artist/top/song') {
      const id = target.searchParams.get('id');
      const songs = id === '3'
        ? [
            { id: 301, name: '热歌一', ar: [{ id, name: 'Hot' }], duration: 200000 },
            { id: 302, name: '热歌二 Live', ar: [{ id, name: 'Hot' }], duration: 200000 },
            { id: 303, name: '热歌三', ar: [{ id, name: 'Hot' }], duration: 200000 },
            { id: 304, name: '热歌四', ar: [{ id, name: 'Hot' }], duration: 200000 },
            { id: 305, name: '热歌五', ar: [{ id, name: 'Hot' }], duration: 200000 },
            { id: 306, name: '热歌六', ar: [{ id, name: 'Hot' }], duration: 200000 },
            { id: 307, name: '热歌七', ar: [{ id, name: 'Hot' }], duration: 200000 },
          ].map((song) => ({ ...song, al: { picUrl: '' } }))
        : [{
            id: id === '1' ? 101 : 202,
            name: `歌曲${id}`,
            ar: [{ id, name: 'Taco' }],
            duration: 200000,
            al: { picUrl: '' },
          }];
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({
          code: 200,
          songs,
        }),
      };
    }
    throw new Error(`unexpected fetch: ${target.pathname}`);
  };

  try {
    await assert.rejects(
      () => music.resolveArtistId({ name: 'Taco' }),
      /ARTIST_AMBIGUOUS|多个同名歌手/,
      '同名歌手只能按名称解析时必须明确报错，不能取第一个结果'
    );
    assert.equal(
      await music.resolveArtistId({ name: 'Taco', id: 1 }),
      '1',
      '显式 ID 必须直接绑定'
    );
    const first = await music.getArtistSongs({ name: 'Taco', id: 1 });
    const second = await music.getArtistSongs({ name: 'Taco', id: 2 });
    assert.equal(first[0].id, '101');
    assert.equal(second[0].id, '202');
    assert.notEqual(first[0].id, second[0].id, '同名不同 ID 的歌曲缓存不能互相污染');

    const hotSongs = await music.getArtistSongs({ name: 'Hot', id: 3 });
    assert.deepEqual(
      hotSongs.map((song) => song.id),
      ['301', '303', '304', '305', '306'],
      '每位歌手只保留按热门顺序过滤后的前 5 首可用歌曲'
    );
    const { buildQuestionPack } = require('../questions');
    const picks = new Set();
    for (let i = 0; i < 30; i += 1) {
      const pack = buildQuestionPack(
        [{ artist: { name: 'Hot', id: 3 }, songs: hotSongs }],
        { count: 1, optionCount: 2, artistNames: ['Hot'] }
      );
      picks.add(pack.questions[0].song.id);
    }
    assert.equal([...picks].every((id) => ['301', '303', '304', '305', '306'].includes(id)), true,
      '抽出的题目必须来自热歌前 5 首可用歌曲');
    assert.equal(picks.size > 1, true, '题包应从热歌前 5 首中随机抽取，不能固定第一首');
  } finally {
    global.fetch = realFetch;
  }

  console.log('[test] 艺人名册：删除项、新增项、Taco 正确 ID、唯一性、合作歌曲放开、热门前五随机抽取、同名解析与缓存隔离校验通过');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
