export interface TechRadarTrack {
  id: string
  code: string
  title: string
  subtitle: string
  heat: number // 0-100
  stage: string
  summary: string
  breakthroughs: string[]
  keywords: string[]
  accent: 'cyan' | 'violet' | 'emerald' | 'amber'
}

export interface TechEcosystemLink {
  name: string
  category: 'AI Labs' | 'Models & Arena' | 'Research & Code' | 'Hardware & Infra'
  badge: string
  description: string
  url: string
}

export const techRadarTracks: readonly TechRadarTrack[] = [
  {
    id: 'agentic-ai',
    code: 'TRK-01',
    title: '自主智能体与多智能体协作',
    subtitle: 'Agentic AI & Tool-Use Swarms',
    heat: 98,
    stage: '爆发落地期',
    summary:
      '大模型正从“对话助手”全面迈向具备长程规划、终端操作、代码自治与跨应用编排能力的 Agentic 系统。',
    breakthroughs: [
      'MCP（Model Context Protocol）与标准化工具调用生态普及',
      '代码智能体实现端到端需求拆解、调试、测试与 PR 自治',
      '多智能体并行协作与长上下文记忆压缩显著降低复杂任务成本',
    ],
    keywords: ['Agent', '智能体', 'MCP', 'Coding', '推理', 'Workflow'],
    accent: 'cyan',
  },
  {
    id: 'reasoning-multimodal',
    code: 'TRK-02',
    title: '深度推理与原生多模态世界模型',
    subtitle: 'Reasoning & Native World Models',
    heat: 95,
    stage: '快速演进期',
    summary:
      '测试时计算扩展（Test-Time Compute）与原生音视频全模态融合，使 AI 能够理解物理规律并进行复杂逻辑推演。',
    breakthroughs: [
      '强化学习驱动的深度思考模型在数学、编程与科研推理中持续突破',
      '原生多模态架构实现文本、图像、实时语音与 3D 空间的统一表征',
      '视频生成与世界模型开始服务于自动驾驶仿真与游戏物理引擎',
    ],
    keywords: ['大模型', 'LLM', '多模态', 'Reasoning', '世界模型', '视频生成'],
    accent: 'violet',
  },
  {
    id: 'embodied-robotics',
    code: 'TRK-03',
    title: '具身智能与通用人形机器人',
    subtitle: 'Embodied AI & Humanoid Robotics',
    heat: 91,
    stage: '工程量产期',
    summary:
      '视觉-语言-动作（VLA）端到端模型与高自由度灵巧手结合，推动人形机器人进入工厂装配与物流实训场景。',
    breakthroughs: [
      'VLA 端到端策略让机器人通过自然语言指令完成未见过的抓取与操作',
      'Sim-to-Real 大规模物理仿真训练大幅缩短真机泛化周期',
      '高能量密度关节电机与国产供应链推动整机成本快速下探',
    ],
    keywords: ['机器人', '具身智能', 'VLA', 'Humanoid', '自动驾驶', '灵巧手'],
    accent: 'emerald',
  },
  {
    id: 'ai-compute-silicon',
    code: 'TRK-04',
    title: '下一代 AI 算力、光互连与端侧芯片',
    subtitle: 'Next-Gen Silicon & Optical Interconnect',
    heat: 89,
    stage: '规模建设期',
    summary:
      '随着推理算力需求激增，硅光互连、HBM4 高带宽内存、定制 ASIC 与端侧 NPU 成为算力竞赛的胜负手。',
    breakthroughs: [
      'CPO 共封装光学与液冷超节点突破十万卡集群带宽与能耗瓶颈',
      'FP4 / 稀疏化量化推理硬件大幅提升单位瓦特 Token 吞吐量',
      'AI PC 与端侧 NPU 使 10B+ 级别高质量模型实现本地隐私毫秒级运行',
    ],
    keywords: ['算力', '芯片', 'GPU', 'NVIDIA', 'NPU', '硅光', 'HBM'],
    accent: 'amber',
  },
  {
    id: 'quantum-science',
    code: 'TRK-05',
    title: 'AI for Science 与容错量子计算',
    subtitle: 'AI4S & Fault-Tolerant Quantum',
    heat: 84,
    stage: '前沿突破期',
    summary:
      'AI 正在重构蛋白质设计、新材料发现与核聚变控制，同时量子纠错（QEC）正跨过逻辑比特盈亏平衡点。',
    breakthroughs: [
      '生成式生物模型加速全新抗体、酶与小分子药物的从头设计',
      '表面码与 LDPC 量子纠错架构显著降低逻辑量子比特错误率',
      'AI 气象与材料大模型将传统数周的数值模拟压缩至分钟级',
    ],
    keywords: ['量子', 'Quantum', 'AI4S', '生物计算', '新材料', '核聚变'],
    accent: 'cyan',
  },
]

export const techEcosystemLinks: readonly TechEcosystemLink[] = [
  {
    name: 'OpenAI',
    category: 'AI Labs',
    badge: 'Frontier Lab',
    description: 'GPT 系列、深度推理模型与多模态智能体前沿动态',
    url: 'https://openai.com/news/',
  },
  {
    name: 'Google DeepMind',
    category: 'AI Labs',
    badge: 'Research',
    description: 'Gemini 多模态、AlphaFold 生命科学与前沿基础研究',
    url: 'https://deepmind.google/discover/blog/',
  },
  {
    name: 'Anthropic',
    category: 'AI Labs',
    badge: 'Safety & Code',
    description: 'Claude 系列、MCP 开放协议与可解释性安全研究',
    url: 'https://www.anthropic.com/news',
  },
  {
    name: 'DeepSeek',
    category: 'AI Labs',
    badge: 'Open Weights',
    description: '高性价比开源大模型与强化学习推理架构代表',
    url: 'https://www.deepseek.com/',
  },
  {
    name: 'Hugging Face',
    category: 'Models & Arena',
    badge: 'Open Hub',
    description: '全球最大的开源模型、数据集与每日 AI 论文社区',
    url: 'https://huggingface.co/papers',
  },
  {
    name: 'Chatbot Arena',
    category: 'Models & Arena',
    badge: 'Benchmark',
    description: 'LMSYS 盲测大模型综合能力实时 Elo 排行榜',
    url: 'https://lmarena.ai/',
  },
  {
    name: 'arXiv cs.AI',
    category: 'Research & Code',
    badge: 'Preprints',
    description: '全球人工智能领域每日最新学术预印本第一现场',
    url: 'https://arxiv.org/list/cs.AI/recent',
  },
  {
    name: 'GitHub Trending',
    category: 'Research & Code',
    badge: 'Open Source',
    description: '实时追踪全球开发者最受瞩目的开源项目与 AI 框架',
    url: 'https://github.com/trending',
  },
  {
    name: 'NVIDIA AI Blog',
    category: 'Hardware & Infra',
    badge: 'Compute',
    description: 'Blackwell / Rubin 算力架构、CUDA 与物理 AI 仿真动态',
    url: 'https://blogs.nvidia.com/',
  },
  {
    name: '量子位 QbitAI',
    category: 'AI Labs',
    badge: '中文前沿',
    description: '专注人工智能与前沿科技的中文深度报道与快讯',
    url: 'https://www.qbitai.com/',
  },
  {
    name: 'Hacker News',
    category: 'Research & Code',
    badge: 'Geek Pulse',
    description: '硅谷工程师、创业者与黑客社区的高质量科技讨论',
    url: 'https://news.ycombinator.com/',
  },
  {
    name: 'Papers With Code',
    category: 'Models & Arena',
    badge: 'SOTA',
    description: '机器学习论文、开源实现与 SOTA 榜单聚合索引',
    url: 'https://paperswithcode.com/',
  },
]
