export type WorldRegionId = 'asia' | 'mena' | 'europe' | 'americas' | 'africa-oceania'

export interface WorldRegion {
  id: WorldRegionId
  title: string
  englishTitle: string
  accent: string
  accentRgb: string
  /** Target [longitude, latitude] to smoothly rotate the 3D globe toward this region */
  center: [number, number]
}

export interface CountryHistoryStage {
  period: string
  title: string
  detail: string
  highlight?: string
}

export interface CountryHistory {
  /** ISO 3166-1 numeric code matching world-atlas/countries-110m.json */
  isoId: string
  slug: string
  name: string
  englishName: string
  regionId: WorldRegionId
  /** [longitude, latitude] for globe marker and fly-to rotation */
  coordinates: [number, number]
  accent: string
  accentRgb: string
  timeSpan: string
  tagline: string
  summary: string
  capital: string
  civilizationOrigin: string
  keywords: readonly string[]
  stages: readonly CountryHistoryStage[]
  legacy: string
  quote: {
    text: string
    author: string
  }
}

export const worldRegions: readonly WorldRegion[] = [
  {
    id: 'asia',
    title: '亚洲文明',
    englishTitle: 'ASIA',
    accent: '#f5b963',
    accentRgb: '245, 185, 99',
    center: [104, 30],
  },
  {
    id: 'mena',
    title: '中东与北非',
    englishTitle: 'MIDDLE EAST & NORTH AFRICA',
    accent: '#e88b5a',
    accentRgb: '232, 139, 90',
    center: [42, 29],
  },
  {
    id: 'europe',
    title: '欧洲文明',
    englishTitle: 'EUROPE',
    accent: '#8ab4ff',
    accentRgb: '138, 180, 255',
    center: [14, 48],
  },
  {
    id: 'americas',
    title: '美洲大陆',
    englishTitle: 'AMERICAS',
    accent: '#4fd1c5',
    accentRgb: '79, 209, 197',
    center: [-84, 14],
  },
  {
    id: 'africa-oceania',
    title: '非洲与大洋洲',
    englishTitle: 'AFRICA & OCEANIA',
    accent: '#a3e635',
    accentRgb: '163, 230, 53',
    center: [88, -12],
  },
]

export const countryHistories: readonly CountryHistory[] = [
  {
    isoId: '156',
    slug: 'china',
    name: '中国',
    englishName: 'China',
    regionId: 'asia',
    coordinates: [104.2, 35.8],
    accent: '#f5b963',
    accentRgb: '245, 185, 99',
    timeSpan: '约公元前 3300 年 — 至今',
    tagline: '五千年未曾中断的大河与大一统文明',
    summary:
      '起源于黄河与长江流域，历经夏商周青铜礼乐、秦汉大一统与丝绸之路、唐宋科技与文化巅峰，在近现代完成民族独立与现代化跃迁。',
    capital: '北京',
    civilizationOrigin: '良渚、二里头与黄河长江流域',
    keywords: ['汉字与礼乐', '丝绸之路', '四大发明', '现代复兴'],
    stages: [
      {
        period: '约公元前 3300 — 前 221 年',
        title: '早期文明与夏商周礼乐',
        detail:
          '良渚古城、二里头文化与商代甲骨文奠定中华文明根基；春秋战国“百家争鸣”涌现儒、道、法、墨等深远思想。',
        highlight: '甲骨文 · 青铜器 · 诸子百家',
      },
      {
        period: '公元前 221 — 公元 220 年',
        title: '秦汉大一统与丝路开辟',
        detail:
          '秦始皇统一文字、度量衡与郡县制；汉武帝派张骞出使西域开辟丝绸之路，蔡伦改进造纸术推动知识传播。',
        highlight: '大一统制度 · 丝绸之路 · 造纸术',
      },
      {
        period: '公元 581 — 1279 年',
        title: '隋唐气象与宋代科技高峰',
        detail:
          '大运河与科举制贯通南北与阶层；盛唐长安成为国际大都会；宋代活字印刷、指南针与火药深刻影响世界进程。',
        highlight: '盛唐开放 · 科举制 · 活字印刷与指南针',
      },
      {
        period: '公元 1368 — 1911 年',
        title: '明清盛衰与海陆变局',
        detail:
          '郑和七下西洋展现航海雄心，明清奠定现代疆域版图与江南市镇经济；晚清在工业浪潮冲击下开启艰难转型。',
        highlight: '郑和下西洋 · 现代版图奠定',
      },
      {
        period: '公元 1912 年 — 至今',
        title: '民族独立与现代化跃迁',
        detail:
          '辛亥革命终结帝制，1949 年中华人民共和国成立；改革开放以来建成完整工业体系，在高铁、航天与数字经济领域领跑前沿。',
        highlight: '改革开放 · 航天探索 · 现代化建设',
      },
    ],
    legacy:
      '汉字体系、造纸与印刷术、郡县治理传统以及“和而不同”的哲学观，深刻塑造了东亚文明圈与世界历史进程。',
    quote: {
      text: '周虽旧邦，其命维新。',
      author: '《诗经·大雅》',
    },
  },
  {
    isoId: '392',
    slug: 'japan',
    name: '日本',
    englishName: 'Japan',
    regionId: 'asia',
    coordinates: [138.2, 36.2],
    accent: '#f472b6',
    accentRgb: '244, 114, 182',
    timeSpan: '约公元前 14000 年 — 至今',
    tagline: '列岛海洋文化与善于吸收转化的岛国文明',
    summary:
      '从绳文陶艺与弥生稻作起步，经遣唐使吸收东亚文化、数百年武士幕府演变，在明治维新率先完成亚洲工业化并成长为科技与文化大国。',
    capital: '东京',
    civilizationOrigin: '绳文文化与弥生稻作文明',
    keywords: ['大化改新', '武士幕府', '明治维新', '现代科技'],
    stages: [
      {
        period: '约公元前 14000 — 公元 538 年',
        title: '绳文、弥生与古坟时代',
        detail:
          '绳文人制作出世界最早的陶器之一；弥生时代引入水稻农耕与金属冶炼，大和王权逐步整合本州核心地带。',
        highlight: '绳文陶器 · 弥生稻作',
      },
      {
        period: '公元 538 — 1185 年',
        title: '律令国家与平安王朝文化',
        detail:
          '大化改新与遣唐使全面引入汉字、佛教与律令制度；平安时代创制假名文字，《源氏物语》成为古典文学巅峰。',
        highlight: '大化改新 · 假名文字 · 《源氏物语》',
      },
      {
        period: '公元 1185 — 1868 年',
        title: '武士幕府与江户太平盛世',
        detail:
          '历经镰仓、室町与战国群雄逐鹿，德川家康建立江户幕府；二百余年和平孕育浮世绘、歌舞伎与高度发达的市民商业。',
        highlight: '幕府体制 · 浮世绘 · 江户文化',
      },
      {
        period: '公元 1868 — 1945 年',
        title: '明治维新与近代剧变',
        detail:
          '黑船叩关后推行明治维新，迅速实现近代教育与工业化，但也走上对外扩张道路并最终在二战中战败。',
        highlight: '明治维新 · 近代工业化',
      },
      {
        period: '公元 1945 年 — 至今',
        title: '和平宪法与科技文化大国',
        detail:
          '战后实现经济高速增长，在精密制造、新干线、半导体、动漫与当代建筑领域形成独特全球影响力。',
        highlight: '新干线 · 精密制造 · 动漫与设计',
      },
    ],
    legacy:
      '在古典美学（侘寂、物哀）与现代工业精密制造之间架起桥梁，对全球艺术、设计与流行文化影响深远。',
    quote: {
      text: '温故而知新，融汇四海而自成一格。',
      author: '东亚近代史笔记',
    },
  },
  {
    isoId: '410',
    slug: 'south-korea',
    name: '韩国',
    englishName: 'South Korea',
    regionId: 'asia',
    coordinates: [127.8, 36.5],
    accent: '#60a5fa',
    accentRgb: '96, 165, 250',
    timeSpan: '约公元前 2333 年 — 至今',
    tagline: '半岛文化枢纽与半个世纪的“汉江奇迹”',
    summary:
      '朝鲜半岛先后历经三国争雄、高丽青瓷与金属活字、朝鲜王朝创制谚文，在 20 世纪下半叶从战后废墟跃升为全球数字与流行文化重镇。',
    capital: '首尔',
    civilizationOrigin: '朝鲜半岛青铜时代与三国文化',
    keywords: ['三国时代', '高丽金属活字', '训民正音', '汉江奇迹'],
    stages: [
      {
        period: '公元前 57 — 公元 668 年',
        title: '高句丽、百济与新罗三国时代',
        detail:
          '半岛形成三国鼎立格局，佛教、儒学与建筑技艺繁荣，并成为连接东亚大陆与日本列岛的重要文化桥梁。',
        highlight: '三国鼎立 · 佛国寺与石窟庵',
      },
      {
        period: '公元 918 — 1392 年',
        title: '高丽王朝与青瓷、金属活字',
        detail:
          '高丽青瓷温润典雅，《高丽大藏经》保存珍贵典籍；1377 年《直指心体要节》留下现存最早的金属活字印本记录。',
        highlight: '高丽青瓷 · 金属活字印刷',
      },
      {
        period: '公元 1392 — 1897 年',
        title: '朝鲜王朝与《训民正音》',
        detail:
          '世宗大王主持创制科学易学的韩文（谚文），极大提升识字率；景福宫与性理学塑造了数百年社会礼序。',
        highlight: '世宗创制韩文 · 儒学礼制',
      },
      {
        period: '公元 1948 年 — 至今',
        title: '汉江奇迹与全球创新先锋',
        detail:
          '历经半岛分裂与重建，通过教育投资与产业升级在半导体、造船、影视与音乐（韩流）领域赢得全球瞩目。',
        highlight: '半导体强国 · 韩流文化',
      },
    ],
    legacy:
      '以科学音素文字韩文、早期金属活字技艺以及现代高速工业化样本著称于世。',
    quote: {
      text: '国之语音，异乎中国，欲使愚民有所言而终得伸其情。',
      author: '世宗大王《训民正音》序',
    },
  },
  {
    isoId: '356',
    slug: 'india',
    name: '印度',
    englishName: 'India',
    regionId: 'asia',
    coordinates: [78.9, 21.5],
    accent: '#fb923c',
    accentRgb: '251, 146, 60',
    timeSpan: '约公元前 3300 年 — 至今',
    tagline: '次大陆多宗教哲学源头与数字零概念的诞生地',
    summary:
      '从摩亨佐-达罗的城市规划到吠陀、佛教与印度教思想，历经孔雀、笈多与莫卧儿王朝，贡献了十进制与“0”的概念，如今正迈向人口与数字科技大国。',
    capital: '新德里',
    civilizationOrigin: '印度河哈拉帕文明',
    keywords: ['印度河文明', '十进制与0', '孔雀与笈多', '独立与软件大国'],
    stages: [
      {
        period: '约公元前 3300 — 前 1500 年',
        title: '印度河哈拉帕文明与吠陀时代',
        detail:
          '摩亨佐-达罗拥有严谨的网格街道与地下排水系统；随后吠陀文献与《摩诃婆罗多》《罗摩衍那》两大史诗奠定文化根基。',
        highlight: '哈拉帕城市规划 · 吠陀经典',
      },
      {
        period: '公元前 322 — 公元 550 年',
        title: '孔雀王朝与笈多黄金时代',
        detail:
          '阿育王推广佛教至亚洲各地；笈多时期数学家阿耶波多确立十进制位值制与“0”的运算规则，天文学与雕塑臻于巅峰。',
        highlight: '佛教弘扬 · 阿拉伯数字与0的源头',
      },
      {
        period: '公元 1526 — 1857 年',
        title: '莫卧儿帝国与多元建筑艺术',
        detail:
          '阿克巴大帝推行宗教宽容，波斯与印度美学交融诞生泰姬陵等传世建筑，棉纺织与香料贸易闻名欧亚。',
        highlight: '泰姬陵 · 印度洋贸易枢纽',
      },
      {
        period: '公元 1947 年 — 至今',
        title: '非暴力独立与现代科技崛起',
        detail:
          '甘地领导非暴力不合作运动赢得独立；近年来班加罗尔成为全球软件工程中心，月球南极着陆展现航天雄心。',
        highlight: '独立建国 · 软件与航天探索',
      },
    ],
    legacy:
      '十进制与零的概念彻底改变了全球数学与科学，佛教、瑜伽与多元哲学传统影响遍及世界。',
    quote: {
      text: '我们必须成为自己希望在世界上看到的改变。',
      author: '圣雄甘地',
    },
  },
  {
    isoId: '818',
    slug: 'egypt',
    name: '埃及',
    englishName: 'Egypt',
    regionId: 'mena',
    coordinates: [30.8, 26.8],
    accent: '#fbbf24',
    accentRgb: '251, 191, 36',
    timeSpan: '约公元前 3100 年 — 至今',
    tagline: '尼罗河赠礼孕育的金字塔与圣书字传奇',
    summary:
      '尼罗河周期性泛滥滋养出人类最早的统一王国之一，历经古、中、新王国与亚历山大灯塔时代，以金字塔、太阳历与莎草纸镌刻永恒。',
    capital: '开罗',
    civilizationOrigin: '尼罗河谷上下埃及统一',
    keywords: ['金字塔', '圣书字与莎草纸', '太阳历', '苏伊士运河'],
    stages: [
      {
        period: '约公元前 3100 — 前 2181 年',
        title: '上下埃及统一与古王国金字塔时代',
        detail:
          '美尼斯统一上下埃及，圣书字与莎草纸书写成熟；吉萨胡夫金字塔与狮身人面像展现了惊人的几何测绘与工程组织力。',
        highlight: '吉萨金字塔 · 365天太阳历',
      },
      {
        period: '公元前 1550 — 前 1070 年',
        title: '新王国帝国与法老荣光',
        detail:
          '哈特谢普苏特、图坦卡蒙与拉美西斯二世将埃及国力推向顶峰，卡纳克神庙与阿布辛贝神庙矗立尼罗河畔。',
        highlight: '卡纳克神庙 · 卡迭石和约',
      },
      {
        period: '公元前 332 — 公元 641 年',
        title: '托勒密王朝与亚历山大黄金学府',
        detail:
          '亚历山大港建成世界闻名的图书馆与灯塔，欧几里得、埃拉托斯特尼在此奠定几何学与地球周长测量；罗塞塔石碑留下破译古文字的钥匙。',
        highlight: '亚历山大图书馆 · 罗塞塔石碑',
      },
      {
        period: '公元 641 年 — 至今',
        title: '开罗千年名城与苏伊士枢纽',
        detail:
          '开罗爱资哈尔大学成为伊斯兰学术重镇；1869 年苏伊士运河通航，重塑欧亚海上贸易动脉。',
        highlight: '开罗古城 · 苏伊士运河',
      },
    ],
    legacy:
      '365 天太阳历成为现代公历的远祖，石造建筑、医学外科记录与莎草纸工艺启发了整个地中海世界。',
    quote: {
      text: '人类惧怕时间，而时间惧怕金字塔。',
      author: '阿拉伯古谚',
    },
  },
  {
    isoId: '368',
    slug: 'iraq',
    name: '伊拉克',
    englishName: 'Iraq',
    regionId: 'mena',
    coordinates: [43.7, 33.2],
    accent: '#e88b5a',
    accentRgb: '232, 139, 90',
    timeSpan: '约公元前 3500 年 — 至今',
    tagline: '底格里斯与幼发拉底河畔的人类文明摇篮',
    summary:
      '美索不达米亚诞生了人类最早的城市、楔形文字、车轮与成文法典，数千年后巴格达又成为伊斯兰黄金时代的“智慧宫”学术中心。',
    capital: '巴格达',
    civilizationOrigin: '两河流域苏美尔城邦',
    keywords: ['楔形文字', '汉谟拉比法典', '60进制', '巴格达智慧宫'],
    stages: [
      {
        period: '约公元前 3500 — 前 2000 年',
        title: '苏美尔城邦与文字车轮起源',
        detail:
          '乌鲁克与乌尔建起最早的城市与塔庙，苏美尔人发明楔形文字、车轮与 60 进制计数法，留下史诗《吉尔伽美什》。',
        highlight: '楔形文字 · 车轮 · 一小时60分',
      },
      {
        period: '公元前 1894 — 前 539 年',
        title: '巴比伦与亚述帝国',
        detail:
          '汉谟拉比颁布刻于玄武岩柱的成文法典；亚述建立尼尼微皇家图书馆；新巴比伦以伊什塔尔城门与空中花园闻名遐迩。',
        highlight: '汉谟拉比法典 · 伊什塔尔城门',
      },
      {
        period: '公元 750 — 1258 年',
        title: '阿拔斯王朝与巴格达智慧宫',
        detail:
          '巴格达建成圆形都城，“智慧宫”汇聚东西方学者翻译典籍，花剌子模奠定代数学（Algebra），迎来伊斯兰黄金时代。',
        highlight: '智慧宫 · 代数学诞生',
      },
      {
        period: '公元 20 世纪 — 至今',
        title: '现代国家与文化遗产守护',
        detail:
          '近代建国并依托丰富能源发展，近年来致力于巴比伦、乌尔与摩苏尔等人类共同文明遗址的修复与传承。',
        highlight: '文明遗址修复 · 两河记忆',
      },
    ],
    legacy:
      '我们今天仍在使用的“一周七天、一小时六十分、圆周三百六十度”与代数学概念，皆源自这片两河沃土。',
    quote: {
      text: '泥板上的每一道楔痕，都是人类对抗遗忘的第一声宣言。',
      author: '美索不达米亚考古志',
    },
  },
  {
    isoId: '364',
    slug: 'iran',
    name: '伊朗',
    englishName: 'Iran',
    regionId: 'mena',
    coordinates: [53.7, 32.4],
    accent: '#c084fc',
    accentRgb: '192, 132, 252',
    timeSpan: '约公元前 2700 年 — 至今',
    tagline: '横跨欧亚高原的古波斯帝国与丝路诗歌之邦',
    summary:
      '从居鲁士建立跨洲阿契美尼德帝国与御道驿站，到萨珊波斯与萨非王朝的伊斯法罕穹顶，波斯文明长期扮演东西方陆路交流的核心枢纽。',
    capital: '德黑兰',
    civilizationOrigin: '埃兰文明与波斯高原',
    keywords: ['波斯波利斯', '皇家御道', '波斯诗歌', '丝路枢纽'],
    stages: [
      {
        period: '公元前 550 — 前 330 年',
        title: '阿契美尼德帝国与居鲁士圆柱',
        detail:
          '居鲁士与大流士建立首个横跨亚非欧三大洲的大帝国，修建皇家御道与高效驿站，建立行省制并尊重各地信仰。',
        highlight: '波斯波利斯 · 驿站与行省制',
      },
      {
        period: '公元前 247 — 公元 651 年',
        title: '帕提亚（安息）与萨珊王朝',
        detail:
          '成为汉唐丝绸之路西段的关键中转者，波斯金银器、玻璃、乐器与历法广泛流传至长安与地中海。',
        highlight: '丝路贸易枢纽 · 坎儿井水利',
      },
      {
        period: '公元 9 — 18 世纪',
        title: '波斯文艺复兴与萨非王朝',
        detail:
          '菲尔多西、奥马尔·海亚姆、哈菲兹与鲁米铸就波斯诗歌高峰；萨非王朝建起“半个天下”伊斯法罕的蓝色清真寺广场。',
        highlight: '波斯古典诗坛 · 伊斯法罕建筑',
      },
      {
        period: '公元 20 世纪 — 至今',
        title: '现代转型与高原文明延续',
        detail:
          '从石油工业化到 1979 年历史转折，伊朗在当代中东格局与世界电影、文学艺术领域保持鲜明辨识度。',
        highlight: '现代伊朗 · 伊朗电影美学',
      },
    ],
    legacy:
      '坎儿井灌溉工程、波斯园林（“天堂”Paradise一词之源）与璀璨诗歌深刻滋养了欧亚文明。',
    quote: {
      text: '亚当的子孙本是一体，造物之初同出一源。',
      author: '萨迪《蔷薇园》',
    },
  },
  {
    isoId: '792',
    slug: 'turkey',
    name: '土耳其',
    englishName: 'Turkey',
    regionId: 'mena',
    coordinates: [35.2, 39.0],
    accent: '#f87171',
    accentRgb: '248, 113, 113',
    timeSpan: '约公元前 9600 年 — 至今',
    tagline: '横跨欧亚海峡、连接罗马与奥斯曼的文明之桥',
    summary:
      '安纳托利亚拥有最古老的哥贝克力石阵，先后见证赫梯铁器、拜占庭君士坦丁堡、奥斯曼帝国的兴衰与现代共和国的世俗化改革。',
    capital: '安卡拉',
    civilizationOrigin: '哥贝克力石阵与赫梯文明',
    keywords: ['哥贝克力石阵', '君士坦丁堡', '奥斯曼帝国', '欧亚桥梁'],
    stages: [
      {
        period: '约公元前 9600 — 前 1200 年',
        title: '哥贝克力石阵与赫梯帝国',
        detail:
          '哥贝克力石阵改写了人类史前神庙认知；赫梯人率先大规模掌握冶铁术，与古埃及签下人类最早的书面和平条约之一。',
        highlight: '哥贝克力石阵 · 早期冶铁术',
      },
      {
        period: '公元 330 — 1453 年',
        title: '拜占庭与千年君士坦丁堡',
        detail:
          '君士坦丁大帝定都博斯普鲁斯海峡，圣索菲亚大教堂穹顶震撼世人，《查士丁尼法典》保存并传承了罗马法精华。',
        highlight: '圣索菲亚大教堂 · 罗马法编纂',
      },
      {
        period: '公元 1299 — 1922 年',
        title: '奥斯曼帝国横跨三洲',
        detail:
          '1453 年定都伊斯坦布尔，苏莱曼大帝时期疆域横跨东南欧、西亚与北非，间接推动欧洲开辟新航路。',
        highlight: '横跨欧亚非 · 博斯普鲁斯贸易',
      },
      {
        period: '公元 1923 年 — 至今',
        title: '凯末尔改革与现代共和国',
        detail:
          '阿塔图尔克建立土耳其共和国，推行文字拉丁化与现代教育，成为横跨东西方的战略与文化交汇点。',
        highlight: '世俗化现代转型 · 伊斯坦布尔',
      },
    ],
    legacy:
      '作为欧亚陆海咽喉，安纳托利亚保存了从新石器、希腊罗马到拜占庭与奥斯曼的完整地层式文明记忆。',
    quote: {
      text: '国内和平，世界和平。',
      author: '穆斯塔法·凯末尔·阿塔图尔克',
    },
  },
  {
    isoId: '682',
    slug: 'saudi-arabia',
    name: '沙特阿拉伯',
    englishName: 'Saudi Arabia',
    regionId: 'mena',
    coordinates: [45.1, 24.0],
    accent: '#34d399',
    accentRgb: '52, 211, 153',
    timeSpan: '约公元前 2000 年 — 至今',
    tagline: '香料商道、伊斯兰文明发源地与能源转型之国',
    summary:
      '阿拉伯半岛曾是古代乳香贸易通道；公元 7 世纪伊斯兰教在麦加与麦地那兴起并深刻改变世界格局；近代建国后正从石油王国迈向多元未来。',
    capital: '利雅得',
    civilizationOrigin: '阿拉伯半岛绿洲与香料商道',
    keywords: ['乳香之路', '伊斯兰兴起', '阿拉伯科学传承', '现代转型'],
    stages: [
      {
        period: '公元前 1000 — 公元 6 世纪',
        title: '香料商道与沙漠绿洲城邦',
        detail:
          '驼队穿梭于欧拉（黑格拉）与红海沿岸，将乳香、没药与印度洋香料运往地中海，孕育出豪迈的阿拉伯口头诗歌传统。',
        highlight: '欧拉石窟遗址 · 乳香商路',
      },
      {
        period: '公元 7 — 13 世纪',
        title: '伊斯兰兴起与跨洲文明网络',
        detail:
          '麦加与麦地那成为精神圣地，阿拉伯语成为横跨伊比利亚至中亚的学术与商业通用语，推动医学、光学与天文学大发展。',
        highlight: '麦加与麦地那 · 阿拉伯学术网络',
      },
      {
        period: '公元 1932 年 — 至今',
        title: '现代王国建立与“2030愿景”',
        detail:
          '1932 年现代沙特阿拉伯王国统一建立，石油发现带动基础设施腾飞，如今积极布局新能源、文旅与未来城市。',
        highlight: '现代建国 · 能源与多元转型',
      },
    ],
    legacy:
      '从阿拉伯半岛走向世界的语言、商贸网络与历法传统，成为中世纪连接东西方知识的关键纽带。',
    quote: {
      text: '求知，哪怕远在中国。',
      author: '阿拉伯古典格言',
    },
  },
  {
    isoId: '300',
    slug: 'greece',
    name: '希腊',
    englishName: 'Greece',
    regionId: 'europe',
    coordinates: [22.9, 39.1],
    accent: '#38bdf8',
    accentRgb: '56, 189, 248',
    timeSpan: '约公元前 3000 年 — 至今',
    tagline: '爱琴海畔的哲学、民主与奥林匹克发源地',
    summary:
      '克里特与迈锡尼点燃欧洲最早的青铜文明，雅典城邦催生哲学思辨、戏剧、几何与民主制度，亚历山大东征将希腊化文化播撒至欧亚非。',
    capital: '雅典',
    civilizationOrigin: '米诺斯与迈锡尼爱琴文明',
    keywords: ['城邦民主', '古典哲学', '奥林匹克', '希腊化时代'],
    stages: [
      {
        period: '约公元前 3000 — 前 1100 年',
        title: '米诺斯与迈锡尼青铜文明',
        detail:
          '克里特岛克诺索斯王宫色彩绚丽，迈锡尼古城留下《荷马史诗》中的特洛伊记忆与线形文字 B。',
        highlight: '克诺索斯王宫 · 《荷马史诗》',
      },
      {
        period: '公元前 800 — 前 338 年',
        title: '古典城邦黄金时代',
        detail:
          '奥林匹克运动会创办；雅典卫城帕特农神庙落成；苏格拉底、柏拉图、亚里士多德、希罗多德与毕达哥拉斯奠定西方理性传统。',
        highlight: '雅典民主 · 哲人三贤 · 帕特农神庙',
      },
      {
        period: '公元前 336 — 公元 1453 年',
        title: '希腊化时代与拜占庭传承',
        detail:
          '亚历山大东征促成东西方文化大融合；东罗马帝国以希腊语保存了大量古典哲学与科学手稿，为欧洲文艺复兴埋下火种。',
        highlight: '希腊化融合 · 古典典籍保存',
      },
      {
        period: '公元 1821 年 — 至今',
        title: '现代独立与奥林匹克复兴',
        detail:
          '1821 年独立战争后重建现代国家；1896 年在雅典举办首届现代奥运会，让古老和平精神延续至今。',
        highlight: '1896 首届现代奥运会',
      },
    ],
    legacy:
      '形式逻辑、公理化几何、悲喜剧艺术、民主实践与奥林匹克精神，构成了现代人类知识体系的重要基石。',
    quote: {
      text: '未经审视的人生不值得度过。',
      author: '苏格拉底',
    },
  },
  {
    isoId: '380',
    slug: 'italy',
    name: '意大利',
    englishName: 'Italy',
    regionId: 'europe',
    coordinates: [12.6, 42.8],
    accent: '#f59e0b',
    accentRgb: '245, 158, 11',
    timeSpan: '约公元前 753 年 — 至今',
    tagline: '罗马帝国法统与欧洲文艺复兴的璀璨舞台',
    summary:
      '亚平宁半岛孕育了横跨地中海的罗马共和国与帝国，千年后佛罗伦萨、威尼斯与罗马又点燃了改变世界艺术与科学的文艺复兴之火。',
    capital: '罗马',
    civilizationOrigin: '伊特鲁里亚与台伯河罗马建城',
    keywords: ['罗马法与工程', '文艺复兴', '近代科学萌芽', '设计之都'],
    stages: [
      {
        period: '公元前 753 — 公元 476 年',
        title: '罗马共和国与地中海帝国',
        detail:
          '从《十二铜表法》到万神殿穹顶、斗兽场与纵横欧洲的罗马大道，拉丁语与罗马法塑造了欧洲千年制度底色。',
        highlight: '罗马法 · 斗兽场与引水渠',
      },
      {
        period: '公元 14 — 16 世纪',
        title: '文艺复兴与人文主义觉醒',
        detail:
          '佛罗伦萨与威尼斯商业繁荣，达·芬奇、米开朗基罗、拉斐尔与但丁唤醒人的尊严与创造力，美第奇家族推动艺术井喷。',
        highlight: '佛罗伦萨 · 文艺复兴三杰',
      },
      {
        period: '公元 16 — 17 世纪',
        title: '伽利略与近代科学曙光',
        detail:
          '伽利略改进望远镜观测木星卫星、通过斜面实验确立近代实验物理学方法，马可·波罗与航海家也拓宽了世界视野。',
        highlight: '伽利略望远镜 · 歌剧诞生',
      },
      {
        period: '公元 1861 年 — 至今',
        title: '民族统一与现代工业设计大国',
        detail:
          '加里波第与加富尔推动意大利统一；战后成为欧洲一体化创始国之一，以精密制造、建筑、时尚与美食享誉全球。',
        highlight: '欧盟创始国 · 工业设计美学',
      },
    ],
    legacy:
      '拉丁字母、罗马法体系、复式记账法、歌剧艺术以及最多数量的世界文化遗产，凝结着亚平宁半岛的创造力。',
    quote: {
      text: '自然这本大书，是用数学的语言写成的。',
      author: '伽利略·伽利莱',
    },
  },
  {
    isoId: '826',
    slug: 'united-kingdom',
    name: '英国',
    englishName: 'United Kingdom',
    regionId: 'europe',
    coordinates: [-2.5, 54.0],
    accent: '#818cf8',
    accentRgb: '129, 140, 248',
    timeSpan: '约公元前 3000 年 — 至今',
    tagline: '议会宪政演进与第一次工业革命的策源地',
    summary:
      '从巨石阵、诺曼征服与《大宪章》，到莎士比亚、牛顿、瓦特蒸汽机点燃工业革命，英伦三岛在近代重塑了全球能源、贸易、科学与语言格局。',
    capital: '伦敦',
    civilizationOrigin: '不列颠巨石文化与盎格鲁-撒克逊王国',
    keywords: ['大宪章', '科学革命', '工业革命', '现代科学'],
    stages: [
      {
        period: '公元 1066 — 1688 年',
        title: '诺曼征服、《大宪章》与议会传统',
        detail:
          '1215 年《大宪章》确立王权受法律约束的先声；伊丽莎白时期莎士比亚戏剧绽放；1688 年光荣革命确立君主立宪制。',
        highlight: '1215《大宪章》 · 莎士比亚 · 君主立宪',
      },
      {
        period: '公元 1687 — 1859 年',
        title: '牛顿力学、工业革命与进化论',
        detail:
          '牛顿奠定经典力学；18 世纪下半叶珍妮纺纱机、瓦特蒸汽机与铁路开启工业时代；达尔文发表《物种起源》革新生命观。',
        highlight: '瓦特蒸汽机 · 铁路时代 · 《物种起源》',
      },
      {
        period: '公元 19 — 20 世纪',
        title: '全球帝国兴衰与现代科学突破',
        detail:
          '法拉第与麦克斯韦奠定电磁学；二战中图灵开启现代计算机理论先河，战后帝国解体并建立全民医疗体系（NHS）。',
        highlight: '电磁学 · 图灵机 · 现代福利国家',
      },
      {
        period: '公元 1990 年代 — 至今',
        title: '金融、科研与多元创意枢纽',
        detail:
          '伯纳斯-李发明万维网（WWW），伦敦与牛剑科研集群在生命科学、人工智能与文化创意产业持续保持全球影响。',
        highlight: '万维网诞生 · 科研与金融中心',
      },
    ],
    legacy:
      '蒸汽动力工业化范式、经典力学、进化论、现代计算机理论与万维网深刻塑造了现代文明的底层运行方式。',
    quote: {
      text: '我们所能做的，是在人类理性的微光中不断向前探索。',
      author: '艾伦·图灵（化用）',
    },
  },
  {
    isoId: '250',
    slug: 'france',
    name: '法国',
    englishName: 'France',
    regionId: 'europe',
    coordinates: [2.2, 46.6],
    accent: '#60a5fa',
    accentRgb: '96, 165, 250',
    timeSpan: '约公元前 600 年 — 至今',
    tagline: '启蒙理性、大革命理想与现代艺术科学之都',
    summary:
      '从查理曼法兰克王国与哥特大教堂，到启蒙运动、法国大革命与公制度量衡，法兰西以自由平等思想、科学突破与文学艺术照亮近代世界。',
    capital: '巴黎',
    civilizationOrigin: '高卢部落与法兰克王国',
    keywords: ['哥特建筑', '启蒙运动', '法国大革命', '公制度量衡'],
    stages: [
      {
        period: '公元 481 — 1643 年',
        title: '法兰克王国、哥特荣光与近代王权',
        detail:
          '查理曼奠定西欧格局；巴黎圣母院等哥特式教堂拔地而起；历经百年战争与宗教纷争，法兰西逐步成为欧洲大陆强国。',
        highlight: '巴黎圣母院 · 卢浮宫初建',
      },
      {
        period: '公元 1643 — 1789 年',
        title: '凡尔赛宫与启蒙思想黄金时代',
        detail:
          '伏尔泰、孟德斯鸠、卢梭与狄德罗高举理性与人权旗帜；拉瓦锡奠定近代化学，巴黎沙龙成为全欧思想风暴眼。',
        highlight: '启蒙运动 · 近代化学诞生',
      },
      {
        period: '公元 1789 — 1871 年',
        title: '法国大革命、拿破仑法典与公制',
        detail:
          '《人权宣言》震撼欧洲，《拿破仑法典》影响全球民法体系；推行米与千克等国际公制，摄影术与巴斯德微生物学相继问世。',
        highlight: '《人权宣言》 · 公制标准 · 摄影术',
      },
      {
        period: '公元 1871 年 — 至今',
        title: '印象派、居里夫人与欧洲一体化',
        detail:
          '埃菲尔铁塔矗立塞纳河畔，卢米埃尔兄弟开启电影纪元，居里夫人开创放射科学；战后携手推动欧洲联盟建立。',
        highlight: '电影诞生 · 居里夫人 · 欧洲一体化',
      },
    ],
    legacy:
      '国际公制度量衡、现代民法典范式、启蒙政治哲学以及电影与现代绘画流派成为全人类共同财富。',
    quote: {
      text: '自由、平等、博爱。',
      author: '法兰西共和国箴言',
    },
  },
  {
    isoId: '276',
    slug: 'germany',
    name: '德国',
    englishName: 'Germany',
    regionId: 'europe',
    coordinates: [10.4, 51.2],
    accent: '#94a3b8',
    accentRgb: '148, 163, 184',
    timeSpan: '约公元 9 世纪 — 至今',
    tagline: '印刷术革命、古典音乐哲学与精密制造之邦',
    summary:
      '从古登堡活字印刷机改写知识传播，到巴赫、贝多芬、康德、爱因斯坦的群星闪耀，德国在经历二十世纪沉痛反思后成为欧洲和平与工业支柱。',
    capital: '柏林',
    civilizationOrigin: '日耳曼部落与神圣罗马帝国',
    keywords: ['古登堡印刷机', '古典音乐与哲学', '相对论与量子', '柏林墙倒塌'],
    stages: [
      {
        period: '公元 962 — 1648 年',
        title: '神圣罗马帝国、印刷术与宗教改革',
        detail:
          '1450 年代古登堡发明机械活字印刷机，引发欧洲知识大爆炸；马丁·路德宗教改革深刻改变德语文学与欧洲宗教版图。',
        highlight: '古登堡印刷机 · 德语文化成形',
      },
      {
        period: '公元 1700 — 1871 年',
        title: '古典音乐、哲学高峰与德意志统一',
        detail:
          '巴赫、贝多芬、歌德、康德与黑格尔铸就思想艺术巅峰；洪堡创立现代研究型大学，1871 年完成统一并迅速崛起为工业强国。',
        highlight: '研究型大学 · 贝多芬与康德',
      },
      {
        period: '公元 1900 — 1945 年',
        title: '物理学革命与二十世纪浩劫',
        detail:
          '普朗克、爱因斯坦与海森堡开启相对论与量子力学时代；随后纳粹极权发动二战带来空前灾难，留下沉痛历史教训。',
        highlight: '量子力学与相对论 · 历史深刻反思',
      },
      {
        period: '公元 1949 年 — 至今',
        title: '冷战分裂、柏林墙倒塌与欧洲核心',
        detail:
          '历经东西德四十年分裂，1989 年柏林墙倒塌实现和平统一，以深厚的历史反思精神与高端制造业立身现代欧洲。',
        highlight: '1989 柏林墙倒塌 · 精密制造',
      },
    ],
    legacy:
      '机械印刷术、现代研究型大学制度、汽车内燃机、古典交响乐与现代物理学基础深刻塑造了当代世界。',
    quote: {
      text: '有两样东西，越是经常持久地思考，越是令人敬畏：头顶的星空和心中的道德律。',
      author: '伊曼努尔·康德',
    },
  },
  {
    isoId: '724',
    slug: 'spain',
    name: '西班牙',
    englishName: 'Spain',
    regionId: 'europe',
    coordinates: [-3.7, 40.4],
    accent: '#fb7185',
    accentRgb: '251, 113, 133',
    timeSpan: '约公元前 1100 年 — 至今',
    tagline: '文明交汇的伊比利亚与开启全球航海的先锋',
    summary:
      '伊比利亚半岛融合了罗马、西哥特与安达卢斯多元文化；1492 年哥伦布启航与麦哲伦船队环球航行，首次将全球各大洲纳入同一张海洋网络。',
    capital: '马德里',
    civilizationOrigin: '伊比利亚、罗马行省与安达卢斯',
    keywords: ['安达卢斯交融', '1492大航海', '首次环球航行', '黄金世纪艺术'],
    stages: [
      {
        period: '公元 711 — 1492 年',
        title: '安达卢斯与收复失地运动',
        detail:
          '科尔多瓦与托莱多成为翻译古典希腊与阿拉伯典籍的学术桥头堡，阿尔罕布拉宫展现绝美建筑工艺；1492 年半岛实现统一。',
        highlight: '托莱多翻译运动 · 阿尔罕布拉宫',
      },
      {
        period: '公元 1492 — 1650 年',
        title: '大航海、环球航行与黄金世纪',
        detail:
          '资助哥伦布横渡大西洋、麦哲伦-埃尔卡诺船队完成首次环球航行；塞万提斯写出《堂吉诃德》，委拉斯开兹开启近代绘画新篇。',
        highlight: '首次环球航行 · 《堂吉诃德》',
      },
      {
        period: '公元 19 — 20 世纪至今',
        title: '现代转型与建筑艺术热土',
        detail:
          '告别殖民帝国后历经动荡并完成和平民主转型，孕育出高迪、毕加索与达利等影响世界现代艺术的巨匠。',
        highlight: '圣家堂 · 毕加索与现代艺术',
      },
    ],
    legacy:
      '西班牙语成为全球使用最广泛的语言之一，首次环球航行与《堂吉诃德》分别重塑了人类的地理认知与现代小说形式。',
    quote: {
      text: '路比客栈更好。',
      author: '米格尔·德·塞万提斯',
    },
  },
  {
    isoId: '643',
    slug: 'russia',
    name: '俄罗斯',
    englishName: 'Russia',
    regionId: 'europe',
    coordinates: [94.0, 62.0],
    accent: '#93c5fd',
    accentRgb: '147, 197, 253',
    timeSpan: '约公元 862 年 — 至今',
    tagline: '横跨欧亚十一时区的冰雪大国与太空探索先驱',
    summary:
      '从基辅罗斯与莫斯科公国起步，经彼得大帝近代化、十九世纪文学与科学群星璀璨，到二十世纪发射首颗人造卫星与送出首位宇航员。',
    capital: '莫斯科',
    civilizationOrigin: '东斯拉夫与基辅罗斯',
    keywords: ['彼得大帝改革', '文学黄金时代', '元素周期表', '人类首入太空'],
    stages: [
      {
        period: '公元 862 — 1682 年',
        title: '基辅罗斯与莫斯科公国崛起',
        detail:
          '东斯拉夫诸部沿商道建立基辅罗斯并接受东正教；莫斯科公国在摆脱金帐汗国后向东跨越乌拉尔山脉拓展至太平洋。',
        highlight: '克里姆林宫 · 跨欧亚疆域雏形',
      },
      {
        period: '公元 1682 — 1917 年',
        title: '俄罗斯帝国与文艺科学黄金时代',
        detail:
          '彼得大帝兴建圣彼得堡推行近代改革；19 世纪涌现普希金、托尔斯泰、陀思妥耶夫斯基、柴可夫斯基以及发现元素周期表的门捷列夫。',
        highlight: '元素周期表 · 俄国古典文学与芭蕾',
      },
      {
        period: '公元 1917 — 1991 年',
        title: '苏联时期与太空纪元开启',
        detail:
          '十月革命建立苏维埃政权，二战付出巨大牺牲抗击法西斯；1957 年发射“斯普特尼克1号”，1961 年加加林完成人类首次太空飞行。',
        highlight: '首颗人造卫星 · 加加林首飞太空',
      },
      {
        period: '公元 1991 年 — 至今',
        title: '现代俄罗斯联邦',
        detail:
          '苏联解体后成立俄罗斯联邦，在基础物理、数学、航天发射与欧亚地缘格局中持续扮演关键角色。',
        highlight: '基础科学 · 航天传统',
      },
    ],
    legacy:
      '元素周期表、现实主义文学丰碑、交响芭蕾艺术以及打开人类太空时代的第一步，铭刻于世界文明史。',
    quote: {
      text: '地球是人类的摇篮，但人类不可能永远生活在摇篮里。',
      author: '康斯坦丁·齐奥尔科夫斯基',
    },
  },
  {
    isoId: '840',
    slug: 'united-states',
    name: '美国',
    englishName: 'United States',
    regionId: 'americas',
    coordinates: [-98.5, 39.8],
    accent: '#38bdf8',
    accentRgb: '56, 189, 248',
    timeSpan: '公元 1776 年 — 至今',
    tagline: '从独立建国到电气、航空、登月与互联网浪潮',
    summary:
      '建立于北美原住民历史与殖民拓荒之上，1776 年独立建国并制定成文宪法，随后历经南北战争与工业腾飞，在电力、航空、登月与数字信息时代影响深远。',
    capital: '华盛顿特区',
    civilizationOrigin: '北美原住民文化与十三殖民地独立',
    keywords: ['独立宣言', '电气与航空', '阿波罗登月', '互联网与AI'],
    stages: [
      {
        period: '公元 1607 — 1789 年',
        title: '殖民岁月、独立革命与联邦宪法',
        detail:
          '北美原住民繁衍生息数千年后欧洲移民陆续抵达；1776 年发表《独立宣言》，1787 年制定三权分立联邦宪法。',
        highlight: '1776《独立宣言》 · 联邦宪法',
      },
      {
        period: '公元 1803 — 1900 年',
        title: '西进拓展、南北战争与电气革命',
        detail:
          '林肯领导南北战争废除奴隶制、维护国家统一；横贯大陆铁路通车，爱迪生与特斯拉推动电气照明与交流电普及。',
        highlight: '废除奴隶制 · 电力与电话时代',
      },
      {
        period: '公元 1903 — 1969 年',
        title: '莱特兄弟升空到阿波罗登月',
        detail:
          '莱特兄弟实现人类首次动力飞行，晶体管在贝尔实验室诞生；1969 年阿波罗 11 号将人类足迹印上月球。',
        highlight: '动力飞行 · 晶体管 · 1969 人类登月',
      },
      {
        period: '公元 1970 年代 — 至今',
        title: '硅谷、互联网与人工智能浪潮',
        detail:
          '个人计算机、ARPANET 至现代互联网、智能手机与生成式人工智能先后从科研院校与硅谷走向全球。',
        highlight: '互联网 · 商业航天 · 人工智能',
      },
    ],
    legacy:
      '动力飞行、晶体管芯片、阿波罗登月壮举以及现代互联网基础设施，极大加速了人类的科技与信息联通。',
    quote: {
      text: '这是个人的一小步，却是人类的一大步。',
      author: '尼尔·阿姆斯特朗',
    },
  },
  {
    isoId: '484',
    slug: 'mexico',
    name: '墨西哥',
    englishName: 'Mexico',
    regionId: 'americas',
    coordinates: [-102.5, 23.6],
    accent: '#2dd4bf',
    accentRgb: '45, 212, 191',
    timeSpan: '约公元前 1500 年 — 至今',
    tagline: '玛雅、阿兹特克金字塔与玉米文明的故乡',
    summary:
      '中美洲独立驯化了玉米、可可、番茄与辣椒；奥尔梅克、特奥蒂瓦坎、玛雅与阿兹特克建起雄伟阶梯金字塔，近代融合出浓郁奔放的拉美文化。',
    capital: '墨西哥城',
    civilizationOrigin: '奥尔梅克、玛雅与阿兹特克文明',
    keywords: ['玉米与可可驯化', '玛雅历法', '特诺奇蒂特兰', '壁画运动'],
    stages: [
      {
        period: '约公元前 1500 — 公元 900 年',
        title: '奥尔梅克、特奥蒂瓦坎与古典玛雅',
        detail:
          '中美洲原住民驯化玉米并独立发明“0”与精密天文历法，奇琴伊察与太阳金字塔展现高超天文学与建筑智慧。',
        highlight: '玛雅象形文字与历法 · 太阳金字塔',
      },
      {
        period: '公元 1325 — 1521 年',
        title: '阿兹特克帝国与湖上都城',
        detail:
          '在特斯科科湖心建起人口数十万的水上奇城特诺奇蒂特兰，以浮田农耕养活庞大城邦，直至西班牙殖民者抵达。',
        highlight: '特诺奇蒂特兰 · 哥伦布大交换作物',
      },
      {
        period: '公元 1810 年 — 至今',
        title: '独立、革命与现代多元墨西哥',
        detail:
          '1810 年掀起拉美独立浪潮，20 世纪墨西哥壁画运动（里维拉、弗里达）与亡灵节文化成为世界艺术瑰宝。',
        highlight: '独立建国 · 弗里达与拉美艺术',
      },
    ],
    legacy:
      '玉米、辣椒、番茄与巧克力从这里走向全球餐桌，重塑了全人类的饮食结构与农业史。',
    quote: {
      text: '在玉米生长的地方，文明便扎下了根。',
      author: '中美洲文明史记',
    },
  },
  {
    isoId: '604',
    slug: 'peru',
    name: '秘鲁',
    englishName: 'Peru',
    regionId: 'americas',
    coordinates: [-75.0, -9.2],
    accent: '#f59e0b',
    accentRgb: '245, 158, 11',
    timeSpan: '约公元前 3000 年 — 至今',
    tagline: '安第斯云端之上的印加帝国与马丘比丘奇迹',
    summary:
      '安第斯山脉孕育了卡拉尔古城、纳斯卡线条与横贯南美西岸的印加帝国，驯化了改变世界人口史的马铃薯，以无灰浆巨石建筑令世人惊叹。',
    capital: '利马',
    civilizationOrigin: '卡拉尔古城与安第斯古文明',
    keywords: ['马铃薯起源', '纳斯卡线条', '印加石造工程', '马丘比丘'],
    stages: [
      {
        period: '约公元前 3000 — 公元 1000 年',
        title: '卡拉尔、查文与纳斯卡古文明',
        detail:
          '卡拉尔是美洲已知最古老的城市之一；安第斯先民驯化马铃薯与羊驼，在大地刻下神秘壮阔的纳斯卡地画。',
        highlight: '美洲最早古城 · 马铃薯驯化',
      },
      {
        period: '公元 1438 — 1533 年',
        title: '印加帝国与安第斯大道',
        detail:
          '以库斯科为中心修筑长达数万公里的印加驿道，用结绳记事（奇普）管理帝国，在云端绝壁筑起马丘比丘。',
        highlight: '马丘比丘 · 奇普结绳 · 印加驿道',
      },
      {
        period: '公元 1821 年 — 至今',
        title: '拉美独立与安第斯文化守护',
        detail:
          '1821 年宣告独立，融合印第安与伊比利亚传统的现代秘鲁，成为世界考古与生物多样性宝库。',
        highlight: '独立建国 · 安第斯遗产保护',
      },
    ],
    legacy:
      '安第斯山区驯化的马铃薯传遍欧亚后极大缓解了饥荒，成为近现代全球人口增长的关键作物之一。',
    quote: {
      text: '石头在安第斯的云雾中沉默，却替帝国记住了一切。',
      author: '安第斯行纪',
    },
  },
  {
    isoId: '076',
    slug: 'brazil',
    name: '巴西',
    englishName: 'Brazil',
    regionId: 'americas',
    coordinates: [-51.9, -14.2],
    accent: '#4ade80',
    accentRgb: '74, 222, 128',
    timeSpan: '约公元前 10000 年 — 至今',
    tagline: '亚马逊热带雨林、多元交融与现代主义之城',
    summary:
      '从亚马逊流域数千年原住民农林智慧，到葡萄牙大航海抵达、拉美罕见的巴西帝国与共和国转型，巴西孕育出热情奔放的桑巴、足球与现代建筑美学。',
    capital: '巴西利亚',
    civilizationOrigin: '亚马逊原住民与大西洋沿岸交汇',
    keywords: ['亚马逊雨林', '巴西帝国', '巴西利亚现代主义', '多元文化'],
    stages: [
      {
        period: '约公元前 10000 — 公元 1500 年',
        title: '亚马逊先民与黑土农耕智慧',
        detail:
          '原住民部落在广袤雨林中培育出肥沃的“亚马逊黑土”，驯化木薯、腰果与巴西坚果，与热带生态共生数千年。',
        highlight: '亚马逊黑土 · 木薯驯化',
      },
      {
        period: '公元 1500 — 1889 年',
        title: '葡属殖民、独立帝国与废奴',
        detail:
          '1500 年卡布拉尔船队登陆；1822 年和平宣告独立建立巴西帝国，1888 年废除奴隶制，次年建立共和国。',
        highlight: '1822 独立 · 咖啡与橡胶时代',
      },
      {
        period: '公元 1960 年 — 至今',
        title: '巴西利亚建城与南美现代大国',
        detail:
          '尼迈耶在高原设计出飞机造型的未来之都巴西利亚；巴西成长为拉美最大经济体与全球生态保护的关键力量。',
        highlight: '巴西利亚 · 地球之肺守护',
      },
    ],
    legacy:
      '原住民、欧洲与非洲文化在此深度交融，塑造了独特音乐、现代建筑以及守护全球最大热带雨林的生态使命。',
    quote: {
      text: '建筑不是直角与直线，而是像山川、波浪和生命一样的自由曲线。',
      author: '奥斯卡·尼迈耶',
    },
  },
  {
    isoId: '231',
    slug: 'ethiopia',
    name: '埃塞俄比亚',
    englishName: 'Ethiopia',
    regionId: 'africa-oceania',
    coordinates: [40.5, 9.1],
    accent: '#a3e635',
    accentRgb: '163, 230, 53',
    timeSpan: '约 320 万年前 — 至今',
    tagline: '人类起源化石之地、咖啡故乡与未曾被殖民的古国',
    summary:
      '东非大裂谷出土了著名古人类“露西”化石；阿克苏姆曾是与罗马、波斯齐名的红海贸易帝国；近代阿杜瓦战役胜利使其成为非洲独立精神象征。',
    capital: '亚的斯亚贝巴',
    civilizationOrigin: '东非大裂谷与阿克苏姆古王国',
    keywords: ['露西化石', '阿克苏姆王国', '咖啡发源地', '非盟总部'],
    stages: [
      {
        period: '约 320 万年前 — 公元 1 世纪',
        title: '人类摇篮与早期高原王国',
        detail:
          '阿法尔洼地出土 320 万年前的南方古猿“露西”化石，见证直立行走黎明；高原随后兴起与红海相连的早期王国。',
        highlight: '“露西”化石 · 咖啡树原生故乡',
      },
      {
        period: '公元 100 — 1270 年',
        title: '阿克苏姆帝国与拉利贝拉石窟',
        detail:
          '阿克苏姆铸造金币、竖立巨型方尖碑并连接印度洋与地中海贸易；12 世纪自整块红岩向下开凿出拉利贝拉岩石教堂群。',
        highlight: '阿克苏姆方尖碑 · 拉利贝拉石凿教堂',
      },
      {
        period: '公元 1896 年 — 至今',
        title: '阿杜瓦胜利与现代非洲枢纽',
        detail:
          '1896 年阿杜瓦战役击退殖民入侵、捍卫国家主权，激励全非反殖民运动；亚的斯亚贝巴成为非洲联盟总部所在地。',
        highlight: '阿杜瓦战役 · 非洲联盟总部',
      },
    ],
    legacy:
      '人类起源的关键考古证物、走向全世界的阿拉比卡咖啡，以及古老独立的吉兹字母与历法传统。',
    quote: {
      text: '古老的高原见证了人类迈出的第一步，也守住了非洲的尊严。',
      author: '东非文明史札记',
    },
  },
  {
    isoId: '036',
    slug: 'australia',
    name: '澳大利亚',
    englishName: 'Australia',
    regionId: 'africa-oceania',
    coordinates: [133.8, -25.3],
    accent: '#34d399',
    accentRgb: '52, 211, 153',
    timeSpan: '约 65000 年前 — 至今',
    tagline: '六万年原住民“梦世纪”与南半球现代岛陆联邦',
    summary:
      '原住民在此延续了地球上最古老的口述与岩画文化之一；18 世纪末欧洲航海者登陆后历经淘金潮与联邦统一，成长为多元开放的大洋洲国家。',
    capital: '堪培拉',
    civilizationOrigin: '六万年原住民梦世纪文化',
    keywords: ['原住民岩画', '1901联邦成立', '悉尼歌剧院', '现代科研'],
    stages: [
      {
        period: '约 65000 年前 — 公元 1788 年',
        title: '原住民“梦世纪”与生态共生',
        detail:
          '人类最早跨越海洋抵达澳大利亚，发展出跨越数万年的歌谣导航、岩画艺术与火耕生态管理智慧。',
        highlight: '最古老持续口述文化 · 乌鲁鲁与岩画',
      },
      {
        period: '公元 1788 — 1901 年',
        title: '欧洲定居、淘金浪潮与联邦诞生',
        detail:
          '库克船长测绘东岸后殖民地逐步建立，1850 年代淘金热吸引全球移民；1901 年六州联合成立澳大利亚联邦。',
        highlight: '淘金热潮 · 1901 联邦成立',
      },
      {
        period: '公元 1973 年 — 至今',
        title: '多元文化与科学探索先锋',
        detail:
          '悉尼歌剧院成为 20 世纪建筑地标；在射电天文学、Wi-Fi 核心技术研发、医学与大堡礁生态保护领域贡献卓著。',
        highlight: '悉尼歌剧院 · Wi-Fi与射电天文',
      },
    ],
    legacy:
      '横跨六万年的原住民大地智慧与现代南半球射电天文、无线通信技术在这片古老大陆交相辉映。',
    quote: {
      text: '我们不属于这片土地的占有者，而是世代守护它的同行者。',
      author: '澳大利亚原住民谚语',
    },
  },
]

const countryByIsoMap = new Map<string, CountryHistory>(
  countryHistories.map((country) => [country.isoId, country]),
)

const regionByIdMap = new Map<WorldRegionId, WorldRegion>(
  worldRegions.map((region) => [region.id, region]),
)

export function getCountryByIsoId(isoId: string | number | undefined | null): CountryHistory | undefined {
  if (isoId === undefined || isoId === null) return undefined
  const normalized = String(isoId).padStart(3, '0')
  return countryByIsoMap.get(normalized)
}

export function getRegionById(regionId: WorldRegionId): WorldRegion | undefined {
  return regionByIdMap.get(regionId)
}
