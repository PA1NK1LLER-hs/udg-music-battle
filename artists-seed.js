'use strict';

/**
 * 初始音乐人种子（网易云音乐人名称 + 网易云歌手 id）。
 *
 * 来源：UDG 音乐人清单（截至 2026 年 12 月）以及 DigiGhetto / 五人组 /
 * 网上邻居 / 人类注册等厂牌的公开成员资料。每一项都通过 MFC 的
 * /search?type=100 精确匹配，并用 /artist/top/song 确认至少有 1 首
 * 可用的歌曲。名称保留网易云上的规范写法。
 *
 * 运行时以 SQLite artists 表为准；这里只在启动时同步 source='seed' 的行。
 */
module.exports = [
  // 《未定义世代》/ FRESHMAN 相关
  { name: 'Yaka', id: 37363766 },
  { name: '春', id: 55460322 },
  { name: '劣', id: 12905616 },
  { name: 'hpsb', id: 12642623 },
  { name: '尹康', id: 49232887 },
  // 有两页同名「心脏士兵」；这里固定为别名 xinbing、与尹康/jackzebra 合作的主页。
  { name: '心脏士兵', id: 33125662 },
  { name: '李欣颖ShinLi', id: 28863649 },
  { name: 'Gooooose', id: 12776881 },
  { name: '李汶骏', id: 37459380 },
  { name: '周乘羽', id: 46356020 },
  { name: 'kumanoi', id: 34469470 },
  { name: '血男孩', id: 2103 },
  { name: '3Bangz', id: 977173 },
  { name: 'Vgooo', id: 34542282 },
  { name: 'Kokoheavenocean', id: 34786360 },
  { name: 'Siky', id: 34311081 },
  { name: 'lind', id: 50711969 },
  { name: 'lov3chanel', id: 34390291 },
  { name: 'User116', id: 59135028 },
  { name: 'Yoyi', id: 55275689 },
  { name: 'MoFly', id: 47471965 },
  { name: '雪花绮罗愛', id: 35425790 },
  { name: '菲尼克斯', id: 100342687 },
  { name: 'CHOW(周)', id: 36564523 },
  { name: '卡力老虎', id: 12205952 },
  { name: '亚当魔星', id: 50973279 },
  { name: 'Hidoyard', id: 37056973 },
  { name: 'Losty', id: 14642818 },
  { name: 'ayin印', id: 12924606 },
  { name: 'DD Ma Shawty', id: 94753015 },
  { name: 'IsolYves', id: 100009583 },
  { name: 'Yinsu', id: 62353827 },
  { name: 'scvrlet.pi', id: 97381869 },
  { name: 'zenexonly', id: 53257990 },
  { name: 'nato', id: 55832201 },
  { name: 'africakid', id: 37409740 },
  { name: 'delphia!', id: 13296078 },
  { name: 'Akemen', id: 46549449 },
  { name: '极品贵公子', id: 32719707 },
  { name: 'Billionhappy', id: 32501012 },
  { name: '5IVE5IVE', id: 13907021 },
  { name: 'Arthurnevawakes', id: 49439822 },
  { name: '迪诺哥', id: 53597603 },
  // Human Register 的 Taco（吴博浩）；网易云搜索存在多位同名歌手，必须固定此 id。
  { name: 'Taco', id: 35169519 },
  { name: 'ANGPANG', id: 48045772 },
  { name: 'jackzebra', id: 34364251 },
  { name: 'GG Lobster', id: 12174183 },
  { name: 'Pinak', id: 47967053 },
  { name: 'Alexxx', id: 159926 },
  { name: 'Bvlloon', id: 34230967 },
  // 文档里列为“易混海外名字”的一组
  { name: 'Tezzus', id: 35627307 },
  { name: 'Diamond*', id: 52559160 },
  { name: 'Southsidesilhouette', id: 36036442 },
  { name: 'Yung Fazo', id: 47895391 },
  { name: 'ShawtyRokk', id: 95060696 },
  // DigiGhetto / 五人组
  { name: 'mac ova seas', id: 30704161 },
  { name: '艾志恒Asen', id: 12198387 },
  { name: 'MACOVASEAS', id: 61905424 },
  { name: 'THOME', id: 12110173 },
  { name: 'KIV', id: 12529648 },
  { name: 'TOYOKI', id: 12730273 },
  // 用户指定显示名；网易云当前规范名为「皇昶枢（MULA SAKEE）」。
  { name: '皇昶枢', id: 14925064 },
  { name: '连麻Swimming', id: 12064019 },
  { name: 'JinJiBeWater_隼', id: 13451886 },
  { name: '隼', id: 12489414 },
  { name: 'SASIOVERLXRD', id: 14117457 },
  { name: 'ZhaCai榨菜', id: 94382459 },
  { name: 'RICHNOMADIC', id: 33165901 },
  // 网上邻居
  { name: '张方钊', id: 15194340 },
  { name: '河北吴孟达', id: 12874853 },
  { name: 'ksovii', id: 30475296 },
  { name: 'Louis 1520', id: 27866110 },
  { name: 'M!$ter K', id: 30201478 },
  { name: 'Tphunk', id: 13152751 },
  { name: '网上邻居', id: 37517613 },
  // 人类注册 / Human Register
  { name: 'Lan', id: 35022427 },
  { name: 'Chinglish', id: 35950965 },
  { name: 'skiboyvv', id: 34146331 },
  { name: 'Akiiyaki', id: 52403907 },
  { name: 'Human Register', id: 54271480 },
  // 企划制作人 / 合作方（来自清单）
];
