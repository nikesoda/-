// =====================================================================
// 全局类型 — 「伊匠种草爆文」工作台
// =====================================================================

/** 用户上传的文档（解析后的元信息） */
export interface UploadedDoc {
  url: string;
  name: string;
  size: number;
}

/** 用户上传的产品图片 */
export interface ProductImage {
  url: string;
  name: string;
}

/** 产品基础信息（既可由文档 AI 抽取，也可手动编辑） */
export interface ProductInfo {
  name: string;
  features: string;
  sellingPoints: string;
  audience: string;
  priceRange: string;
  extra: string;
}

/** 产品档案：基础信息 + AI 总结 + 图片素材 + 来源文件 */
export interface ProductProfile {
  info: ProductInfo;
  /** 主编笔触的产品档案总结 */
  summary: string;
  /** 用户上传的产品图片（用于后续配图穿插） */
  images: ProductImage[];
  /** 用户上传的产品文档列表 */
  sourceDocs: UploadedDoc[];
}

/** 文章风格 */
export type ArticleStyle = "article" | "review" | "b2c_marketing" | "b2c_chat";

/** 一条选题（共 20 条：10 软文 + 10 测评） */
export interface ArticleTopic {
  id: string;
  title: string;
  angle: string;
  audience: string;
  hookType: string;
  style: ArticleStyle;
}

/** 文章生成状态 */
export type ArticleStatus = "pending" | "writing" | "done" | "failed";

/** 一篇文章（对应一条选题） */
export interface ArticleDraft {
  id: string;
  topic: ArticleTopic;
  status: ArticleStatus;
  /** 当前正文（流式增量更新） */
  content: string;
  /** 错误信息（失败时） */
  error?: string;
  /** 配图：1 封面 + ≥3 正文 */
  assets: ArticleAssets;
  /** 终稿（润色 / emoji / 产品图穿插后） */
  finalContent?: string;
  // ====== 单周 8 条软文模式特有字段（按文档维度生成）======
  /** 当前文章对应的产品档案（weekly_8 模式下每篇文章独立一个产品） */
  productInfo?: ProductInfo;
  /** 对应产品档案的主编总结（weekly_8） */
  productSummary?: string;
  /** 来源文档名（weekly_8） */
  sourceDoc?: string;
  // ====== B2c 营销课件特有字段 ======
  /** 切入视角（b2c_marketing_5） */
  b2cAngle?: B2cAngleKey;
  /** 视角中文标签（b2c_marketing_5） */
  b2cAngleLabel?: string;
  /** 私聊话术切入角度（b2c_chat_6） */
  b2cChatAngle?: B2cChatAngleKey;
  /** 私聊话术切入角度标签（b2c_chat_6） */
  b2cChatAngleLabel?: string;
}

/** 单张配图 */
export interface ArticleImage {
  url: string;
  prompt?: string;
  width: number;
  height: number;
  /** 是否为产品图（用户上传的，非 AI 生成） */
  isProduct?: boolean;
  /** 产品图原始名称 */
  name?: string;
}

/** 文章配图集合 */
export interface ArticleAssets {
  cover?: ArticleImage;
  inline: ArticleImage[];
  /** 是否生成中 */
  generating?: boolean;
}

// =====================================================================
// 自动化流水线阶段
// =====================================================================
export type AutopilotStage =
  | "idle"
  | "extracting"
  | "topicing"
  | "writing"
  | "imaging"
  | "done"
  | "failed";

// =====================================================================
// 步骤
// =====================================================================
export type StepKey = "product" | "topics" | "article" | "images" | "polish";

export interface StepDef {
  key: StepKey;
  label: string;
  hint: string;
}

export const STEPS: StepDef[] = [
  { key: "product", label: "产品资料", hint: "上传文档 / 产品图自动识别" },
  { key: "topics", label: "选题构思", hint: "AI 出 20 条爆款选题" },
  { key: "article", label: "软文撰写", hint: "20 篇并发生成 · BRIEF 卡片" },
  { key: "images", label: "配图制作", hint: "公众号封面 + 正文配图" },
  { key: "polish", label: "终稿润色", hint: "emoji 散布 / 导出公众号文" },
];

/** 单周 8 条软文流水线（最多 10 个产品文档，逐个生成 1 条软文） */
export type WeeklyStepKey = "product" | "topics" | "article" | "polish";

export interface WeeklyStepDef {
  key: WeeklyStepKey;
  label: string;
  hint: string;
}

export const WEEKLY_STEPS: WeeklyStepDef[] = [
  { key: "product", label: "产品资料", hint: "最多 10 个文档自动识别" },
  { key: "topics", label: "选题构思", hint: "每个产品 1 条爆款选题" },
  { key: "article", label: "软文撰写", hint: "每篇 ≥1500 字 · 咪蒙风格" },
  { key: "polish", label: "排版润色", hint: "emoji 散布 + 重点标红高亮" },
];

/** B2c 营销课件流水线（私域社群分享课件，5 篇 ≥2000 字） */
export type B2cStepKey = "product" | "knowledge" | "courseware" | "polish";

export interface B2cStepDef {
  key: B2cStepKey;
  label: string;
  hint: string;
}

export const B2C_STEPS: B2cStepDef[] = [
  { key: "product", label: "产品资料", hint: "上传产品文档作为知识素材源" },
  { key: "knowledge", label: "知识库提取", hint: "7 维度结构化整理产品知识点" },
  { key: "courseware", label: "群分享课件", hint: "5 篇 ≥2000 字 · 8 模块结构" },
  { key: "polish", label: "合规润色", hint: "严谨性核查 + emoji 自然散布" },
];

/** B2c 切入视角（5 篇差异化） */
export type B2cAngleKey =
  | "common_pain"
  | "cognitive_misconception"
  | "personal_story"
  | "niche_audience"
  | "long_term_value";

export interface B2cAngleDef {
  key: B2cAngleKey;
  label: string;
  hint: string;
}

export const B2C_ANGLES: B2cAngleDef[] = [
  { key: "common_pain", label: "最普遍的共性痛点", hint: "普适性种草" },
  { key: "cognitive_misconception", label: "认知误区", hint: "专业避坑" },
  { key: "personal_story", label: "真实故事 / 个人体验", hint: "情感共鸣" },
  { key: "niche_audience", label: "细分人群需求", hint: "精准击中特定群体" },
  { key: "long_term_value", label: "长期价值 / 生活方式", hint: "理念认同" },
];

/** B2c 结构化知识库 */
export interface B2cKnowledgeBase {
  base_info: string; // 产品全称 + 品类
  ingredients: Array<{ name: string; effect: string }>;
  highlights: string[]; // 核心亮点
  target_audience: string[]; // 目标人群
  pain_points: string[]; // 痛点场景
  benefits: string[]; // 核心功效与价值
  usage_notes: string[]; // 使用方法 / 注意事项
}

/** B2c 私聊话术 6 条切入角度（不区分新客/老客） */
export type B2cChatAngleKey =
  | "pain_point"
  | "scenario"
  | "crowd"
  | "cognitive"
  | "story"
  | "lifestyle";

export interface B2cChatAngleDef {
  key: B2cChatAngleKey;
  label: string;
  hint: string;
}

export const B2C_CHAT_ANGLES: B2cChatAngleDef[] = [
  { key: "pain_point", label: "主要痛点切入", hint: "身边案例 + 关系客户类似困扰" },
  { key: "scenario", label: "次要痛点切入", hint: "关联痛点延伸 + 场景共鸣" },
  { key: "crowd", label: "特定人群场景切入", hint: "精准人群画像 + 定制化话术" },
  { key: "cognitive", label: "认知误区纠正切入", hint: "打破错误认知 + 建立专业信任" },
  { key: "story", label: "真实故事共鸣切入", hint: "姐妹亲身经历 + 情感共鸣" },
  { key: "lifestyle", label: "长期价值理念切入", hint: "生活方式升级 + 理念认同" },
];

export function b2cChatAngleLabel(key: B2cChatAngleKey): string {
  const a = B2C_CHAT_ANGLES.find(x => x.key === key);
  return a ? a.label : key;
}

/** B2c 私聊话术步骤 */
export type B2cChatStepKey = "product" | "knowledge" | "chat" | "polish";

export interface B2cChatStepDef {
  key: B2cChatStepKey;
  label: string;
  hint: string;
}

export const B2C_CHAT_STEPS: B2cChatStepDef[] = [
  { key: "product", label: "产品资料", hint: "上传产品文档作为唯一素材依据" },
  { key: "knowledge", label: "知识库提取", hint: "7 维度结构化整理产品知识点" },
  { key: "chat", label: "私聊群发话术", hint: "6 条话术 · 6 步框架 · ≥2000 字/条" },
  { key: "polish", label: "合规润色", hint: "广告法合规 + 微信风控规避" },
];

/** 任务模式 */
export type TaskMode = "single_product_20" | "weekly_8" | "b2c_marketing_5" | "b2c_chat_6";

// =====================================================================
// 公众号图片规格（像素）
// =====================================================================
export const WX_COVER_SIZE = { width: 1280, height: 544 } as const; // 2.35:1 公众号封面
export const WX_INLINE_SIZE = { width: 1024, height: 1024 } as const; // 1:1 正文通用配图
