import bigBangImg from '@/assets/history/01-big-bang.webp'
import stellarEraImg from '@/assets/history/02-stellar-era.webp'
import solarHadeanImg from '@/assets/history/03-solar-hadean.webp'
import archeanLifeImg from '@/assets/history/04-archean-life.webp'
import proterozoicGoeImg from '@/assets/history/05-proterozoic-goe.webp'
import paleozoicCambrianImg from '@/assets/history/06-paleozoic-cambrian.svg'
import mesozoicDinosaursImg from '@/assets/history/07-mesozoic-dinosaurs.webp'
import cenozoicMammalsImg from '@/assets/history/08-cenozoic-mammals.webp'
import stoneAgeSapiensImg from '@/assets/history/09-stone-age-sapiens.webp'
import ancientAxialImg from '@/assets/history/10-ancient-axial.webp'
import medievalScientificImg from '@/assets/history/11-medieval-scientific.webp'
import modernPresentImg from '@/assets/history/12-modern-present.webp'

export type HistoryPhaseId = 'cosmic' | 'life' | 'civilization' | 'modern'

export interface HistoryPhase {
  id: HistoryPhaseId
  order: string
  title: string
  englishTitle: string
  timeSpan: string
  description: string
  accent: string
  accentRgb: string
}

export interface HistoryMetric {
  label: string
  value: string
}

export interface HistoryMilestone {
  time: string
  title: string
  detail: string
}

export interface HistoryEra {
  id: string
  order: string
  phaseId: HistoryPhaseId
  title: string
  englishTitle: string
  timeRange: string
  durationLabel: string
  scaleNote: string
  accent: string
  accentRgb: string
  thumbnail: string
  soundLabel: string
  soundDescription: string
  summary: string
  tags: readonly string[]
  overview: readonly string[]
  metrics: readonly HistoryMetric[]
  milestones: readonly HistoryMilestone[]
  turningPoint: {
    title: string
    description: string
  }
  quote: {
    text: string
    author: string
  }
}

export const historyPhases: readonly HistoryPhase[] = [
  {
    id: 'cosmic',
    order: 'I',
    title: '宇宙创生',
    englishTitle: 'COSMIC DAWN',
    timeSpan: '138 亿年前 — 40 亿年前',
    description: '从奇点暴胀到星系点亮，元素在恒星熔炉中锻造，太阳系与原始地球在尘埃盘中凝聚成形。',
    accent: '#f5b963',
    accentRgb: '245, 185, 99',
  },
  {
    id: 'life',
    order: 'II',
    title: '生命演化',
    englishTitle: 'EVOLUTION OF LIFE',
    timeSpan: '40 亿年前 — 300 万年前',
    description: '深海热泉孕育出最初的复制分子，历经大氧化、寒武纪爆发与五次大灭绝，生命从单细胞迈向智慧灵长类。',
    accent: '#4fd1c5',
    accentRgb: '79, 209, 197',
  },
  {
    id: 'civilization',
    order: 'III',
    title: '人类文明',
    englishTitle: 'HUMAN CIVILIZATION',
    timeSpan: '300 万年前 — 公元 1760 年',
    description: '火种、语言与农耕催生城邦与文字，东西方思想在轴心时代交相辉映，大航海与科学革命重塑世界版图。',
    accent: '#e88b5a',
    accentRgb: '232, 139, 90',
  },
  {
    id: 'modern',
    order: 'IV',
    title: '现代与当下',
    englishTitle: 'MODERNITY & NOW',
    timeSpan: '公元 1760 年 — 至今',
    description: '蒸汽、电力与硅基芯片以指数级重塑人类社会，我们走出摇篮回望蓝色星球，并站在人工智能与深空探索的门槛前。',
    accent: '#8ab4ff',
    accentRgb: '138, 180, 255',
  },
]

export const historyEras: readonly HistoryEra[] = [
  {
    id: 'big-bang',
    order: '01',
    phaseId: 'cosmic',
    title: '奇点与宇宙大爆炸',
    englishTitle: 'Big Bang & Cosmic Inflation',
    timeRange: '约 138 亿年前',
    durationLabel: 't = 0 → 38 万年',
    scaleNote: '量子引力至宇宙微波背景诞生',
    accent: '#f6c26b',
    accentRgb: '246, 194, 107',
    thumbnail: bigBangImg,
    soundLabel: '宇宙初响 · 奇点共鸣',
    soundDescription: '低频引力波轰鸣与微波背景高频微光',
    summary: '时间与空间在炽热致密的状态中骤然展开，暴胀拉平了宇宙尺度，最初的氢与氦原子核在三分钟内合成。',
    tags: ['暴胀时期', '原初核合成', '宇宙微波背景'],
    overview: [
      '约 138 亿年前，我们所知的时空、物质与能量从极高温度、极高密度的初始状态骤然膨胀。在最初不足 10⁻³² 秒的暴胀瞬间，宇宙尺度扩大了至少 10²⁶ 倍，微小的量子涨落被放大为未来星系团的引力种子。',
      '随后夸克结合为质子与中子，四大基本相互作用逐一分离。大爆炸后约 3 分钟，宇宙冷却至足以让质子与中子聚变为氘、氦和微量锂，奠定了宇宙约 75% 氢与 25% 氦的原始化学配方。',
      '直到约 38 万年后，温度降至约 3000K，自由电子与原子核结合形成中性原子，光子终于挣脱等离子体的束缚在宇宙中自由穿行——这就是今天仍弥漫在全天、冷却至 2.725K 的宇宙微波背景辐射（CMB）。',
    ],
    metrics: [
      { label: '发生时间', value: '138 亿年前' },
      { label: '退耦温度', value: '约 3,000 K' },
      { label: '原始元素', value: '75% 氢 · 25% 氦' },
      { label: '关键遗迹', value: '2.725 K 微波背景' },
    ],
    milestones: [
      {
        time: '10⁻⁴³ 秒',
        title: '普朗克时期结束',
        detail: '引力从统一的基本力中分离，经典时空几何开始浮现。',
      },
      {
        time: '10⁻³⁶ — 10⁻³² 秒',
        title: '宇宙暴胀',
        detail: '空间以超光速指数级扩张，决定了宇宙的大尺度平坦性与均匀性。',
      },
      {
        time: '3 — 20 分钟',
        title: '太初核合成',
        detail: '质子与中子聚变形成最早的氦-4、氘和微量锂-7 原子核。',
      },
      {
        time: '38 万年',
        title: '复合与第一缕光',
        detail: '中性原子形成，宇宙变得透明，宇宙微波背景辐射释放。',
      },
    ],
    turningPoint: {
      title: '宇宙黑暗时代的降临',
      description: '随着宇宙继续膨胀与红移，第一缕光退入不可见的红外与微波波段，宇宙进入长达上亿年的黑暗期，等待引力将气体云压缩至点燃第一颗恒星。',
    },
    quote: {
      text: '宇宙不仅比我们想象的更奇特，甚至比我们能够想象的还要奇特。',
      author: 'J.B.S. 霍尔丹',
    },
  },
  {
    id: 'stellar-era',
    order: '02',
    phaseId: 'cosmic',
    title: '恒星点燃与星系纪元',
    englishTitle: 'First Stars & Galactic Assembly',
    timeRange: '约 136 亿 — 50 亿年前',
    durationLabel: '历时约 86 亿年',
    scaleNote: '恒星炼金术与银河系成型',
    accent: '#b794f6',
    accentRgb: '183, 148, 246',
    thumbnail: stellarEraImg,
    soundLabel: '星云弦音 · 恒星点亮',
    soundDescription: '星际和声氛围与清脆的新生星光泛音',
    summary: '第一代巨型恒星撕破宇宙黑暗，超新星爆发与中子星并合将碳、氧、铁与金播撒到星际尘埃之中。',
    tags: ['宇宙黎明', '超新星锻造', '银河系形成'],
    overview: [
      '在暗物质晕的引力牵引下，原始氢氦气体不断坍缩升温。大爆炸后约 1 至 2 亿年，质量高达太阳数十至数百倍的第一代恒星（星族 III）点燃核聚变，发出的强烈紫外光重新电离了星际介质，终结了宇宙黑暗时代。',
      '这些巨型恒星寿命短暂，却承担了宇宙“炼金炉”的使命。它们核心聚变出碳、氧、硅、铁等重元素，并在超新星剧烈爆发中将其抛洒向太空；中子星并合则进一步锻造出金、铂、铀等更重元素。',
      '小星系在数十亿年间不断碰撞、吞并，构筑出宏伟的旋涡星系与星系团网络。我们的银河系在约 130 亿年前初具雏形，经过多代恒星的生死轮回，星际云终于富含足以形成岩石行星与生命的化学元素。',
    ],
    metrics: [
      { label: '宇宙黎明', value: '约 136 亿年前' },
      { label: '核心机制', value: '恒星核聚变与超新星' },
      { label: '银河系年龄', value: '约 130 亿年' },
      { label: '关键产物', value: '碳、氧、硅、铁等重元素' },
    ],
    milestones: [
      {
        time: '约 136 亿年前',
        title: '第一代恒星点亮',
        detail: '高能辐射开启宇宙再电离时期，星际空间重归光亮。',
      },
      {
        time: '约 132 亿年前',
        title: '早期原星系汇聚',
        detail: '韦布望远镜观测到的最古老星系与超大质量黑洞开始成长。',
      },
      {
        time: '约 120 — 100 亿年前',
        title: '宇宙恒星形成高峰',
        detail: '被称为“宇宙正午”，星系以今天十倍以上的速率批量孕育恒星。',
      },
      {
        time: '约 80 亿年前',
        title: '银河系薄盘稳定',
        detail: '银河系旋臂结构成熟，为后来太阳系的诞生储备了富含重元素的分子云。',
      },
    ],
    turningPoint: {
      title: '邻近超新星的冲击波',
      description: '约 46 亿年前，一股来自邻近超新星的冲击波压缩了银河系猎户臂边缘的一团冷分子云，触发了太阳星云的引力坍缩。',
    },
    quote: {
      text: '我们DNA里的氮、牙齿里的钙、血液里的铁，都曾在坍缩的恒星内部锻造。我们由星尘构成。',
      author: '卡尔·萨根',
    },
  },
  {
    id: 'solar-hadean',
    order: '03',
    phaseId: 'cosmic',
    title: '太阳系与冥古宙地球',
    englishTitle: 'Solar System & Hadean Earth',
    timeRange: '约 46 亿 — 40 亿年前',
    durationLabel: '历时约 6 亿年',
    scaleNote: '行星吸积、月球诞生与海洋初成',
    accent: '#f97352',
    accentRgb: '249, 115, 82',
    thumbnail: solarHadeanImg,
    soundLabel: '熔岩涌动 · 陨石撞击',
    soundDescription: '原始地幔岩浆低吼与重轰炸撞击回响',
    summary: '太阳在原行星盘中心点燃，熔岩沸腾的原始地球历经忒伊亚大撞击诞生月球，并在冷却中迎来第一片海洋。',
    tags: ['太阳点燃', '月球起源', '原始海洋'],
    overview: [
      '约 46 亿年前，旋转的太阳星云在中心坍缩形成太阳，周围残余的气体与尘埃盘通过碰撞吸积形成了八大行星。位于宜居带内的原始地球在剧烈撞击与放射性衰变加热下，表面翻涌着深达数百公里的岩浆海。',
      '约 45 亿年前，一颗火星大小的天体“忒伊亚”斜向撞击原始地球，抛射出的巨量地幔物质在地球轨道上重新凝聚成月球。月球不仅带来潮汐，更稳定了地球的自转轴倾角，使长期气候得以温和演变。',
      '随着撞击逐渐减弱，熔融地壳冷却凝固。火山喷发释放的水蒸气与彗星、含水小行星带来的冰晶凝结成持续数百万年的倾盆暴雨，在约 44 至 40 亿年前汇成了覆盖全球的原始海洋。',
    ],
    metrics: [
      { label: '太阳系诞生', value: '45.7 亿年前' },
      { label: '月球形成', value: '约 45 亿年前' },
      { label: '最早锆石', value: '44 亿年前（液态水证据）' },
      { label: '地球自转', value: '一天仅约 6—10 小时' },
    ],
    milestones: [
      {
        time: '45.7 亿年前',
        title: '太阳核聚变点火',
        detail: '原太阳中心温度突破千万度，太阳风吹散多余星云气体。',
      },
      {
        time: '45.4 亿年前',
        title: '地球金属核分异',
        detail: '铁镍下沉形成地核，日后产生保护大气免受太阳风剥离的磁场。',
      },
      {
        time: '约 45 亿年前',
        title: '大撞击与月球诞生',
        detail: '地月系统确立，强烈的潮汐混合了早期海洋化学物质。',
      },
      {
        time: '41 — 38 亿年前',
        title: '后期重轰炸与海洋定型',
        detail: '陨石雨为地球带来有机分子前体，液态海洋成为生命的温床。',
      },
    ],
    turningPoint: {
      title: '从炼狱走向液态摇篮',
      description: '地壳稳固、磁场张开、海洋液化，这颗曾经炽热的岩石星球终于具备了催化化学演化的全部物理条件。',
    },
    quote: {
      text: '在浩瀚的宇宙暗夜里，一颗拥有液态水与稳定磁场的蓝色行星，本身就是最罕见的奇迹。',
      author: '行星科学纪事',
    },
  },
  {
    id: 'archean-life',
    order: '04',
    phaseId: 'life',
    title: '太古宙与生命起源',
    englishTitle: 'Archean & Origin of Life',
    timeRange: '约 40 亿 — 25 亿年前',
    durationLabel: '历时约 15 亿年',
    scaleNote: '无氧海洋、原核生命与光合萌芽',
    accent: '#38bdf8',
    accentRgb: '56, 189, 248',
    thumbnail: archeanLifeImg,
    soundLabel: '深海热泉 · 原始气泡',
    soundDescription: '幽深海洋洋流与热液喷口升腾气泡声',
    summary: '在深海碱性热液喷口的化学梯度中，自我复制的分子跨越了非生命与生命的界线，地球迎来最初的微生物居民。',
    tags: ['热液喷口', 'LUCA共同祖先', '叠层石'],
    overview: [
      '太古宙的地球笼罩在富含二氧化碳、甲烷与氮气的无氧大气下，海洋因富含溶解铁而呈现灰绿色。在深海热液喷口或温暖的浅海潮池中，氨基酸、核苷酸与脂质膜自发组装，催生出能够自我复制并发生变异的原始化学系统。',
      '约 38 至 35 亿年前，所有现存生命的最后共同祖先（LUCA）已经出现，确立了以 DNA/RNA 储存信息、以蛋白质执行功能、以 ATP 传递能量的生命通用底层协议。',
      '这一时期的主角是细菌与古菌等原核生物。约 35 亿年前澳大利亚西部的叠层石记录了微生物席的繁盛；而在太古宙晚期，蓝细菌演化出产氧光合作用，悄然启动了地球历史上最剧烈的生态改造。',
    ],
    metrics: [
      { label: '最早生命痕迹', value: '约 38 亿年前' },
      { label: '大气成分', value: '几乎无游离氧' },
      { label: '主导生命', value: '细菌与古菌（原核）' },
      { label: '关键突破', value: '产氧光合作用萌芽' },
    ],
    milestones: [
      {
        time: '约 38 亿年前',
        title: '化学演化跨越生命门槛',
        detail: '格陵兰伊苏阿古岩层出现疑似生物成因的碳同位素特征。',
      },
      {
        time: '约 35 亿年前',
        title: '叠层石化石留下印记',
        detail: '浅海微生物群落层层沉积，形成地球最早肉眼可见的生命遗迹。',
      },
      {
        time: '约 30 亿年前',
        title: '原始大陆克拉通形成',
        detail: '花岗岩质陆壳大规模浮出海面，板块构造开始重塑地表。',
      },
      {
        time: '约 27 亿年前',
        title: '蓝细菌崛起',
        detail: '利用阳光分解水分子释放氧气，为大氧化事件埋下伏笔。',
      },
    ],
    turningPoint: {
      title: '氧气的缓慢积累',
      description: '海洋中溶解的二价铁逐渐被氧化沉淀为条带状铁矿，一旦海洋“氧汇”饱和，氧气便开始源源不断涌入大气层。',
    },
    quote: {
      text: '生命并非物质之外的神秘力量，而是宇宙学会自我记忆与自我复制的方式。',
      author: '分子演化史观',
    },
  },
  {
    id: 'proterozoic-goe',
    order: '05',
    phaseId: 'life',
    title: '元古宙与大氧化事件',
    englishTitle: 'Proterozoic & Great Oxidation',
    timeRange: '约 25 亿 — 5.41 亿年前',
    durationLabel: '历时约 19.6 亿年',
    scaleNote: '大氧化、雪球地球与复杂细胞诞生',
    accent: '#34d399',
    accentRgb: '52, 211, 153',
    thumbnail: proterozoicGoeImg,
    soundLabel: '冰川朔风 · 冰晶清鸣',
    soundDescription: '雪球地球凛冽冰风与澄澈冰晶风铃',
    summary: '蓝细菌释放的氧气重塑了大气并引发“雪球地球”，细胞内共生诞生真核生物，多细胞生命在埃迪卡拉纪初露锋芒。',
    tags: ['大氧化事件', '雪球地球', '真核与多细胞'],
    overview: [
      '约 24 亿年前爆发的“大氧化事件”是地球史上最具颠覆性的环境剧变：自由氧浓度飙升，对当时的厌氧微生物造成毁灭性打击，却也促成了臭氧层的形成，屏蔽了致命的紫外线，为复杂生命打开了高能量有氧呼吸的大门。',
      '氧气氧化了强温室气体甲烷，导致地球多次陷入全球冰封的“雪球地球”期，冰盖一直延伸至赤道附近，直到火山喷发积累的二氧化碳重新融化冰雪。',
      '约 20 至 18 亿年前，一次奇迹般的内共生事件发生：古菌吞噬了需氧细菌却未将其消化，后者演化为线粒体，真核细胞由此诞生。有性生殖加速了基因重组，到约 6.35 亿年前的埃迪卡拉纪，形态奇特的软体多细胞生物铺满了海底。',
    ],
    metrics: [
      { label: '大氧化事件', value: '约 24 亿年前' },
      { label: '真核起源', value: '约 18—20 亿年前' },
      { label: '极端气候', value: '多次全球雪球地球' },
      { label: '多细胞先驱', value: '埃迪卡拉生物群' },
    ],
    milestones: [
      {
        time: '24 — 21 亿年前',
        title: '大氧化与休伦冰期',
        detail: '大气含氧量跃升，地球经历持续数亿年的首次全球性冰川期。',
      },
      {
        time: '约 18 亿年前',
        title: '真核细胞与线粒体诞生',
        detail: '细胞拥有了细胞核与高效能量工厂，体积与复杂度跃升数个数量级。',
      },
      {
        time: '7.2 — 6.35 亿年前',
        title: '成冰纪雪球地球',
        detail: '严酷冰封后迎来的解冻与营养盐涌入，刺激了多细胞动物分化。',
      },
      {
        time: '6.35 — 5.41 亿年前',
        title: '埃迪卡拉花园',
        detail: '狄更逊水母等大型软体生物出现，这是没有捕食与硬壳的静谧海洋。',
      },
    ],
    turningPoint: {
      title: '矿化骨骼与视觉的萌芽',
      description: '当动物开始演化出眼睛、硬壳与主动捕食行为，一场史无前例的演化军备竞赛即将引爆。',
    },
    quote: {
      text: '在漫长看似沉寂的二十亿年里，生命完成了从微观化学到复杂细胞架构的全部奠基。',
      author: '古生物学笔记',
    },
  },
  {
    id: 'paleozoic-cambrian',
    order: '06',
    phaseId: 'life',
    title: '古生代与寒武纪大爆发',
    englishTitle: 'Paleozoic & Cambrian Explosion',
    timeRange: '约 5.41 亿 — 2.52 亿年前',
    durationLabel: '历时约 2.89 亿年',
    scaleNote: '动物门类井喷、登陆陆地与大灭绝',
    accent: '#2dd4bf',
    accentRgb: '45, 212, 191',
    thumbnail: paleozoicCambrianImg,
    soundLabel: '寒武浅海 · 生命律动',
    soundDescription: '阳光浅海涌浪与充满生机的海洋律动',
    summary: '几乎所有现代动物门类在寒武纪集中亮相，植物与脊椎动物相继征服陆地，最终以惨烈的二叠纪末大灭绝收尾。',
    tags: ['寒武纪大爆发', '脊椎动物登陆', '二叠纪大灭绝'],
    overview: [
      '约 5.41 亿年前，地球生命迎来最壮丽的创造力井喷——寒武纪生命大爆发。在短短两三千万年间，节肢动物、软体动物、腕足动物以及最早的脊索动物（如澄江生物群中的昆明鱼）纷纷登场，捕食关系驱动了外骨骼、复眼与神经系统的飞速演化。',
      '随后在奥陶纪与志留纪，苔藓与维管植物率先披绿荒芜大陆，节肢动物紧随其后；泥盆纪时，肉鳍鱼类演化出四肢与肺，两栖动物踏上陆地。石炭纪的广袤蕨类森林造就了今天人类开采的绝大部分煤炭，高含氧量更孕育出翼展近一米的巨脉蜻蜓。',
      '古生代末期，所有大陆拼合为巨大的盘古超大陆。2.52 亿年前，西伯利亚暗色岩超级火山持续喷发引发极端温室效应与海洋酸化，超过 90% 的海洋物种与 70% 的陆生脊椎动物灭绝，被称为“大死亡”。',
    ],
    metrics: [
      { label: '起止时间', value: '5.41 亿 — 2.52 亿年前' },
      { label: '核心事件', value: '寒武纪大爆发与生命登陆' },
      { label: '石炭纪含氧', value: '高达 30%—35%' },
      { label: '末期灾变', value: '二叠纪末 90%+ 海洋物种灭绝' },
    ],
    milestones: [
      {
        time: '5.41 — 5.18 亿年前',
        title: '寒武纪大爆发',
        detail: '三叶虫、奇虾与最早的脊椎动物先驱在澄江与布尔吉斯页岩留下丰碑。',
      },
      {
        time: '约 4.7 亿年前',
        title: '植物率先登陆',
        detail: '陆地不再是光秃秃的岩石，土壤与全新陆地生态系统开始构建。',
      },
      {
        time: '约 3.75 亿年前',
        title: '提塔利克鱼与四足登陆',
        detail: '鱼类鳍骨演化为承重四肢，脊椎动物正式跨入陆地纪元。',
      },
      {
        time: '2.52 亿年前',
        title: '二叠纪—三叠纪大灭绝',
        detail: '地球生命史上最惨重的生态崩溃，清空了无数生态位。',
      },
    ],
    turningPoint: {
      title: '废墟上的新王朝',
      description: '二叠纪末的生态洗牌彻底改写了陆地权力格局，主龙类爬行动物从废墟中崛起，拉开了恐龙时代的帷幕。',
    },
    quote: {
      text: '寒武纪不是生命的起点，而是生命突然学会用千姿百态的身体去感知世界的黎明。',
      author: '斯蒂芬·杰·古尔德（化用）',
    },
  },
  {
    id: 'mesozoic-dinosaurs',
    order: '07',
    phaseId: 'life',
    title: '中生代与恐龙王朝',
    englishTitle: 'Mesozoic Era & Age of Dinosaurs',
    timeRange: '约 2.52 亿 — 6600 万年前',
    durationLabel: '历时约 1.86 亿年',
    scaleNote: '三叠纪、侏罗纪、白垩纪与小行星撞击',
    accent: '#a3e635',
    accentRgb: '163, 230, 53',
    thumbnail: mesozoicDinosaursImg,
    soundLabel: '恐龙咆哮 · 霸王龙怒吼',
    soundDescription: '山谷回荡的霸王龙咆哮与远古恐龙嘶鸣',
    summary: '恐龙称霸陆地长达 1.6 亿年，盘古大陆分裂，被子植物绽放花朵、鸟类振翅升空，直到天外巨石终结王朝。',
    tags: ['三叠·侏罗·白垩', '盘古大陆分裂', '希克苏鲁伯撞击'],
    overview: [
      '中生代分为三叠纪、侏罗纪与白垩纪，是地球气候整体温暖湿润、两极几乎无冰的“温室纪元”。恐龙凭借直立步态与高效呼吸系统迅速占据陆地主导地位，演化出庞大如阿根廷龙的植食巨兽与敏捷凶猛的霸王龙；翼龙翱翔天际，鱼龙与沧龙巡弋海洋。',
      '在这段漫长岁月里，盘古超大陆逐渐裂解为劳亚古陆与冈瓦纳古陆，大西洋开始张开。与此同时，两股改变未来世界的力量正在暗中积蓄：一支小型兽脚类恐龙长出羽毛演化为鸟类；被子植物在白垩纪绽放出地球上第一批花朵，与昆虫开启协同演化；而体型如鼠的早期哺乳动物则在夜色与洞穴中默默蛰伏。',
      '约 6600 万年前，一颗直径约 10 公里的小行星撞击墨西哥尤卡坦半岛（希克苏鲁伯陨石坑），遮天蔽日的尘埃引发“撞击冬天”，非鸟恐龙与约 75% 的地球物种在一瞬间退出历史舞台。',
    ],
    metrics: [
      { label: '恐龙统治时长', value: '约 1.65 亿年' },
      { label: '大陆格局', value: '盘古大陆分裂' },
      { label: '演化新星', value: '鸟类、花朵与早期哺乳类' },
      { label: '终结事件', value: '6600 万年前小行星撞击' },
    ],
    milestones: [
      {
        time: '约 2.3 亿年前',
        title: '恐龙与早期哺乳类同步登场',
        detail: '晚三叠世的温暖大陆上，始盗龙与摩尔根兽分别开启两条演化主线。',
      },
      {
        time: '约 1.5 亿年前',
        title: '侏罗纪鼎盛与始祖鸟',
        detail: '巨型蜥脚类恐龙漫步针叶林，带羽毛的恐龙开始尝试滑翔与飞行。',
      },
      {
        time: '约 1.3 亿年前',
        title: '被子植物点亮花朵时代',
        detail: '开花植物与蜂蝶协同演化，彻底重塑陆地食物网与森林景观。',
      },
      {
        time: '6600 万年前',
        title: '白垩纪—古近纪大灭绝',
        detail: '希克苏鲁伯撞击结束中生代，鸟类成为恐龙家族唯一延续至今的血脉。',
      },
    ],
    turningPoint: {
      title: '暗夜幸存者的黎明',
      description: '恐龙留下的巨大生态空缺被体型小巧、恒温且善于照料幼崽的哺乳动物迅速填补，地球跨入新生代。',
    },
    quote: {
      text: '并非最庞大的物种才能存活，能够穿越灾变的是那些最善于适应变化的生命。',
      author: '演化论随想',
    },
  },
  {
    id: 'cenozoic-mammals',
    order: '08',
    phaseId: 'life',
    title: '新生代与灵长类崛起',
    englishTitle: 'Cenozoic & Rise of Primates',
    timeRange: '约 6600 万 — 300 万年前',
    durationLabel: '历时约 6300 万年',
    scaleNote: '哺乳动物辐射、草原扩张与直立行走',
    accent: '#fbbf24',
    accentRgb: '251, 191, 36',
    thumbnail: cenozoicMammalsImg,
    soundLabel: '东非草原 · 晨风鸟鸣',
    soundDescription: '拂过稀树草原的暖风与清脆飞鸟鸣唱',
    summary: '哺乳动物全面接管陆海空生态位，印度板块撞击抬升青藏高原，气候变冷变干促使东非古猿走下树冠、直立行走。',
    tags: ['哺乳动物辐射', '青藏高原隆升', '直立行走'],
    overview: [
      '小行星尘埃落定后的短短一千万年内，哺乳动物经历了爆发式辐射演化：鲸类重返海洋，蝙蝠飞上蓝天，奇蹄类与偶蹄类在新生的大陆上奔跑。现代海洋与陆地的轮廓也随着板块漂移逐步定型。',
      '约 5000 万年前，印度板块与欧亚板块剧烈碰撞，造就了高耸的喜马拉雅山脉与青藏高原，深刻改变了全球大气环流。随后地球气候逐步降温，南极形成永久冰盖，大片热带雨林退缩为辽阔稀树草原。',
      '在约 700 万至 400 万年前的非洲，一支古猿适应了森林破碎化与草原扩张的环境，演化出解放双手的双足直立行走能力。以“露西”（南方古猿阿法种，约 320 万年前）为代表的早期人族，站在了人类黎明的起点。',
    ],
    metrics: [
      { label: '起止时间', value: '6600 万 — 300 万年前' },
      { label: '地质巨变', value: '青藏高原与东非大裂谷形成' },
      { label: '人猿分化', value: '约 600—700 万年前' },
      { label: '关键演化', value: '双足直立与大脑容量增长' },
    ],
    milestones: [
      {
        time: '约 5500 万年前',
        title: '灵长类在热带雨林繁盛',
        detail: '立体的双眼视觉与灵活抓握的手指在树冠生活中磨炼成熟。',
      },
      {
        time: '约 5000 万年前',
        title: '喜马拉雅造山运动开启',
        detail: '板块碰撞重塑亚洲季风系统，推动全球气候向凉爽干燥演变。',
      },
      {
        time: '约 700 万年前',
        title: '沙赫人与人猿分道扬镳',
        detail: '人类谱系与黑猩猩谱系分化，踏上独立的演化道路。',
      },
      {
        time: '约 320 万年前',
        title: '南方古猿“露西”直立行走',
        detail: '完全解放的双手为制造工具与携带食物创造了前提。',
      },
    ],
    turningPoint: {
      title: '第一块被刻意敲击的石头',
      description: '当古人类不再仅仅顺应自然，而是有意识地将砾石敲打出锋利刃口，技术演化正式接过了生物演化的接力棒。',
    },
    quote: {
      text: '直立行走解放了双手，也第一次让我们的目光越过草丛，望向遥远的地平线与星空。',
      author: '人类起源纪实',
    },
  },
  {
    id: 'stone-age-sapiens',
    order: '09',
    phaseId: 'civilization',
    title: '石器时代与智人迁徙',
    englishTitle: 'Stone Age & Dawn of Agriculture',
    timeRange: '约 300 万 — 公元前 3500 年',
    durationLabel: '旧石器至新石器时代',
    scaleNote: '用火、认知革命、走出非洲与农耕起源',
    accent: '#fb923c',
    accentRgb: '251, 146, 60',
    thumbnail: stoneAgeSapiensImg,
    soundLabel: '洞穴篝火 · 远古骨笛',
    soundDescription: '噼啪作响的温暖火堆与五声远古骨笛声',
    summary: '掌握火种点燃大脑跃迁，智人凭借复杂语言与想象力走出非洲遍布全球，并在冰期结束后开启农业定居革命。',
    tags: ['掌控火种', '智人走出非洲', '新石器农业革命'],
    overview: [
      '从约 300 万年前最早的打制石器起，能人、直立人、尼安德特人等多支人属成员先后登场。学会控制火种并熟食，极大提高了能量吸收效率，支撑起耗能极高的大脑迅速扩容，也让围炉夜话成为早期社会联结的纽带。',
      '约 30 万年前，现代智人（Homo sapiens）在非洲诞生。大约 7 万年前的“认知革命”赋予了智人复杂语言、抽象符号与大规模虚构协作的能力。他们走出非洲，跨越欧亚大陆、澳洲与美洲，在拉斯科与肖维岩洞留下震撼人心的史前壁画。',
      '约 1.2 万年前末次冰期结束，气候回暖稳定（全新世）。在新月沃地、中国黄河与长江流域、中美洲等地，人类独立驯化了小麦、水稻、粟、玉米与家畜。农业革命让人群定居下来，人口激增，村落、陶器、纺织与社会分工应运而生。',
    ],
    metrics: [
      { label: '智人诞生', value: '约 30 万年前（非洲）' },
      { label: '走出非洲', value: '约 7—6 万年前' },
      { label: '农业起源', value: '约 1.1 万年前' },
      { label: '全球人口', value: '从数十万增至数千万' },
    ],
    milestones: [
      {
        time: '约 150 万年前',
        title: '直立人掌握用火',
        detail: '熟食与取暖打破地域与生理限制，古人类首次大规模扩散至欧亚。',
      },
      {
        time: '约 30 万年前',
        title: '智人在非洲出现',
        detail: '摩洛哥杰贝尔·伊尔胡德化石将智人起源推前至三十万年前。',
      },
      {
        time: '约 4 — 3 万年前',
        title: '洞穴艺术与骨笛乐声',
        detail: '人类开始用图像、雕塑与音乐表达审美、记忆与对未知的敬畏。',
      },
      {
        time: '约公元前 9000 年',
        title: '新石器农业与定居村落',
        detail: '从采集狩猎转向耕作驯化，盈余粮食为城市与文明奠定基石。',
      },
    ],
    turningPoint: {
      title: '从村落到城邦与文字',
      description: '当灌溉工程、贸易账目与跨部落治理超出人脑记忆极限，文字、青铜冶炼与早期国家在大河流域破土而出。',
    },
    quote: {
      text: '语言让我们不仅能描述眼前的狮子，还能共同讲述星辰、部落与未来的故事。',
      author: '人类学沉思录',
    },
  },
  {
    id: 'ancient-axial',
    order: '10',
    phaseId: 'civilization',
    title: '青铜、铁器与轴心时代',
    englishTitle: 'Bronze, Iron & Axial Age',
    timeRange: '公元前 3500 年 — 公元 500 年',
    durationLabel: '历时约 4000 年',
    scaleNote: '大河文明、文字诞生、轴心思想与古典帝国',
    accent: '#e88b5a',
    accentRgb: '232, 139, 90',
    thumbnail: ancientAxialImg,
    soundLabel: '青铜编钟 · 雅乐弦鸣',
    soundDescription: '浑厚悠扬的青铜钟磐与古琴五声拨弦',
    summary: '四大古文明在大河畔点燃文字与青铜之光，轴心时代先哲奠定东西方精神底色，丝绸之路贯通秦汉与罗马。',
    tags: ['文字与城邦', '轴心时代', '丝绸之路'],
    overview: [
      '公元前 3500 年前后，苏美尔人在两河流域建起乌鲁克城邦并刻下楔形文字，古埃及在尼罗河畔竖起金字塔，印度河谷与华夏大地相继迈入青铜时代。文字的出现让人类经验得以跨越生死与世代累积，法典、历法、数学与青铜礼器标志着文明的成熟。',
      '公元前 800 至前 200 年间，欧亚大陆迎来了璀璨的“轴心时代”：中国的孔子、老子与诸子百家，古希腊的苏格拉底、柏拉图与亚里士多德，古印度的释迦牟尼，以及西亚先知几乎同时开始追问宇宙秩序、道德伦理与人的价值，奠定了此后两千多年人类思想的根基。',
      '铁器的普及极大提升了生产力，促成波斯、亚历山大、秦汉与罗马等跨区域古典帝国的兴起。张骞凿空西域后，丝绸之路将长安与罗马相连，丝绸、造纸术、玻璃、香料与宗教思想在欧亚大陆自由流淌。',
    ],
    metrics: [
      { label: '最早文字', value: '约公元前 3300 年' },
      { label: '轴心时代', value: '公元前 800 — 前 200 年' },
      { label: '文明纽带', value: '陆上与海上丝绸之路' },
      { label: '技术跃迁', value: '青铜 → 铁器 → 造纸术' },
    ],
    milestones: [
      {
        time: '公元前 3300 — 前 2500 年',
        title: '文字、金字塔与早期城邦',
        detail: '两河楔形文字、埃及圣书字与良渚古城先后展现早期国家形态。',
      },
      {
        time: '公元前 1600 — 前 1046 年',
        title: '商代甲骨文与青铜鼎盛',
        detail: '成熟的汉字体系与精湛青铜铸造工艺构筑起中华文明清晰脉络。',
      },
      {
        time: '公元前 6 — 前 4 世纪',
        title: '百家争鸣与雅典黄金时代',
        detail: '理性思辨、历史书写与伦理哲学在东西方同步绽放。',
      },
      {
        time: '公元前 2 世纪 — 公元 2 世纪',
        title: '秦汉与罗马遥相辉映',
        detail: '丝绸之路贯通欧亚，蔡伦改进造纸术开启知识低成本传播时代。',
      },
    ],
    turningPoint: {
      title: '古典帝国落幕与文明交融',
      description: '随着古典帝国在迁徙与动荡中重组，技术、宗教与贸易在更广阔的欧亚非网络中孕育新的爆发。',
    },
    quote: {
      text: '人类一直靠轴心时代所产生的思考和创造的一切而生存，每一次新的飞跃都回顾这一时期。',
      author: '卡尔·雅斯贝尔斯',
    },
  },
  {
    id: 'medieval-scientific',
    order: '11',
    phaseId: 'civilization',
    title: '中世纪、大航海与科学革命',
    englishTitle: 'Medieval to Scientific Revolution',
    timeRange: '公元 500 年 — 1760 年',
    durationLabel: '历时约 1260 年',
    scaleNote: '跨海联通、文艺复兴与近代科学奠基',
    accent: '#f472b6',
    accentRgb: '244, 114, 182',
    thumbnail: medievalScientificImg,
    soundLabel: '航海风涛 · 天文钟摆',
    soundDescription: '大洋海风与精密机械天文钟摆滴答声',
    summary: '唐宋科技与伊斯兰黄金时代薪火相传，大航海首次将全球各大洲连为一体，文艺复兴与科学革命重塑人类认知。',
    tags: ['印刷术与指南针', '大航海时代', '科学革命'],
    overview: [
      '公元 500 至 1500 年间，东方与中东成为世界科技与贸易的引擎：唐宋时期的活字印刷术、指南针与火药深刻改变了人类历史，巴格达“智慧宫”保存并发展了数学（代数学）、光学与医学，欧洲则在晚中世纪建立起现代大学的雏形。',
      '15 世纪末至 16 世纪，郑和下西洋展现东方航海雄心，哥伦布抵达美洲与麦哲伦船队完成环球航行，终结了东西半球上万年的隔绝。“哥伦布大交换”让马铃薯、玉米、白银与思想在全球流动，世界史真正融为一体。',
      '伴随文艺复兴对人文与理性的唤醒，16 至 17 世纪爆发了科学革命：哥白尼提出日心说，伽利略将望远镜指向木星卫星，牛顿发表《自然哲学的数学原理》，用统一的力学与万有引力定律揭示了天上与地下的共同法则。',
    ],
    metrics: [
      { label: '知识加速', value: '活字印刷与古登堡印刷机' },
      { label: '全球连通', value: '1519—1522 首次环球航行' },
      { label: '科学范式', value: '实验观察 + 数学演绎' },
      { label: '奠基巨著', value: '1687《自然哲学的数学原理》' },
    ],
    milestones: [
      {
        time: '公元 8 — 13 世纪',
        title: '唐宋繁荣与伊斯兰黄金时代',
        detail: '阿拉伯数字、指南针、火药与活字印刷术先后革新世界知识与航海。',
      },
      {
        time: '14 — 16 世纪',
        title: '文艺复兴与印刷革命',
        detail: '印刷机让书籍走出修道院，人文主义与艺术科学迎来爆发。',
      },
      {
        time: '1492 — 1522 年',
        title: '地理大发现与环球航行',
        detail: '人类首次实证地球为球体，全球海洋贸易网络成形。',
      },
      {
        time: '1543 — 1687 年',
        title: '哥白尼、伽利略与牛顿',
        detail: '近代科学方法论确立，为随后的工业与技术爆发铺平道路。',
      },
    ],
    turningPoint: {
      title: '理性之光照进工坊',
      description: '当科学原理、资本市场与煤炭能源在 18 世纪交汇，人类即将打破延续数千年的农耕能源天花板。',
    },
    quote: {
      text: '如果我看得比别人更远一些，那是因为我站在巨人的肩膀上。',
      author: '艾萨克·牛顿',
    },
  },
  {
    id: 'modern-present',
    order: '12',
    phaseId: 'modern',
    title: '工业革命、信息时代与当下',
    englishTitle: 'Industrial, Digital & Present Era',
    timeRange: '公元 1760 年 — 至今',
    durationLabel: '近 260 年指数级跃迁',
    scaleNote: '蒸汽、电力、航天、互联网与人工智能',
    accent: '#8ab4ff',
    accentRgb: '138, 180, 255',
    thumbnail: modernPresentImg,
    soundLabel: '数字脉动 · 轨道回响',
    soundDescription: '温暖合成器铺底与深空电子遥测琶音',
    summary: '不到三个世纪里，人类从蒸汽机跨越到登月、基因测序与人工智能，我们既是地球的见证者，也是未来的书写者。',
    tags: ['工业与电气革命', '登月与相对论', '互联网与AI'],
    overview: [
      '18 世纪下半叶，瓦特改良蒸汽机点燃工业革命，铁路、轮船与机器大生产彻底改写时空距离；19 世纪末的电气化、内燃机与现代医学让人类平均寿命翻倍，全球人口由十亿迈向八十亿。',
      '20 世纪是物理学与探索的奇迹世纪：爱因斯坦的相对论与量子力学重构了时空与微观认知；DNA 双螺旋解开了遗传密码；1969 年阿波罗 11 号在月球留下人类足迹，旅行者号探测器则携带着地球的金色唱片驶入星际空间。',
      '晶体管、集成电路与互联网将全人类连接成一个实时共振的星球大脑。站在 21 世纪的当下，我们正亲历可再生能源转型、基因编辑、深空望远镜凝望宇宙初光，以及通用人工智能的黎明——138 亿年的宇宙史，此刻正通过我们的双眼回望自身。',
    ],
    metrics: [
      { label: '时间跨度', value: '约 260 年（宇宙史的 0.000002%）' },
      { label: '全球人口', value: '突破 80 亿' },
      { label: '探索前沿', value: '火星巡视 · 韦布深空 · 聚变能源' },
      { label: '时代浪潮', value: '人工智能与星际文明序章' },
    ],
    milestones: [
      {
        time: '1769 — 1900 年',
        title: '蒸汽、电力与现代城市',
        detail: '机械动力与电网解放人力，电报与电话首次实现跨洋即时通信。',
      },
      {
        time: '1905 — 1953 年',
        title: '相对论、量子力学与 DNA',
        detail: '从原子核到生命双螺旋，人类同时读懂了宇宙的宏大与生命的精微。',
      },
      {
        time: '1969 — 1990 年',
        title: '人类登月与万维网诞生',
        detail: '人类首次踏上地球之外的天体，互联网随之将全球知识相连。',
      },
      {
        time: '21 世纪 — 当下',
        title: '人工智能与多行星愿景',
        detail: '大模型、量子计算与商业航天交汇，下一段纪元正在你我手中开启。',
      },
    ],
    turningPoint: {
      title: '下一章，尚未写就',
      description: '从大爆炸的第一缕光到此刻屏幕前的你，138 亿年的演化从未停歇。文明如何守护这颗蓝色星球并走向星海，正是我们这一代的答案。',
    },
    quote: {
      text: '地球是人类的摇篮，但人类不可能永远生活在摇篮里。',
      author: '康斯坦丁·齐奥尔科夫斯基',
    },
  },
]

export function getPhaseById(phaseId: HistoryPhaseId): HistoryPhase {
  return historyPhases.find((phase) => phase.id === phaseId) ?? historyPhases[0]!
}

export function getEraById(id: string): HistoryEra | undefined {
  return historyEras.find((era) => era.id === id)
}
