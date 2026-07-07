/**
 * Coze Coding Dev SDK 兼容层
 *
 * 将原项目中的 coze-coding-dev-sdk 引用重定向到此文件，
 * 使用标准 OpenAI 兼容 API + 本地文件存储替代扣子平台依赖。
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

// ============================================================
// 环境变量说明
// ============================================================
// LLM_API_KEY     - OpenAI 兼容 API Key（如 DeepSeek、通义千问等）
// LLM_BASE_URL    - API 地址，默认 https://api.deepseek.com/v1
// LLM_MODEL       - 模型名称，默认 deepseek-chat
// IMAGE_API_KEY   - 图片生成 API Key（可选，不配则返回占位图）
// IMAGE_BASE_URL  - 图片生成 API 地址
// IMAGE_MODEL     - 图片生成模型
// LLM_FALLBACK    - 如果没有 API Key，是否用 mock 假数据（true/false）
// ============================================================

// ── 工具函数 ──────────────────────────────────────────────
const UPLOAD_DIR = path.resolve(process.cwd(), 'public/uploads');

function ensureUploadDir() {
  if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  }
}

export class Config {
  constructor() {
    // Config 原用于读取扣子环境变量，这里保留兼容接口
  }

  get apiKey() {
    return process.env.LLM_API_KEY || '';
  }

  get baseUrl() {
    return process.env.LLM_BASE_URL || 'https://api.deepseek.com/v1';
  }

  get model() {
    return process.env.LLM_MODEL || 'deepseek-chat';
  }
}

// ── HeaderUtils ───────────────────────────────────────────
export class HeaderUtils {
  static extractForwardHeaders(headers: Headers): Record<string, string> {
    const result: Record<string, string> = {};
    const forwardKeys = [
      'x-llm-key',
      'x-llm-base-url',
      'x-llm-model',
      'x-image-key',
      'x-image-base-url',
      'x-image-model',
      'authorization',
    ];
    for (const key of forwardKeys) {
      const val = headers.get(key);
      if (val) result[key] = val;
    }
    return result;
  }
}

// ── LLMClient ─────────────────────────────────────────────
interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface LLMOptions {
  model?: string;
  temperature?: number;
  max_tokens?: number;
}

interface LLMResponse {
  content: string;
  usage?: { prompt_tokens: number; completion_tokens: number };
}

const FALLBACK_MODE = process.env.LLM_FALLBACK === 'true' || !process.env.LLM_API_KEY;

export class LLMClient {
  private headers: Record<string, string>;

  constructor(private config: Config, customHeaders: Record<string, string> = {}) {
    this.headers = customHeaders;
  }

  async invoke(messages: ChatMessage[], options: LLMOptions = {}): Promise<LLMResponse> {
    if (FALLBACK_MODE) {
      console.warn('[LLMClient] 未配置 LLM_API_KEY，使用 mock 响应');
      return this.mockResponse(messages);
    }

    const apiKey = this.headers['x-llm-key'] || this.config.apiKey;
    const baseUrl = this.headers['x-llm-base-url'] || this.config.baseUrl;
    const model = options.model || this.headers['x-llm-model'] || this.config.model;

    try {
      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages,
          temperature: options.temperature ?? 0.7,
          max_tokens: options.max_tokens ?? 4096,
        }),
      });

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`LLM API 错误 (${res.status}): ${errText.slice(0, 200)}`);
      }

      const data = await res.json();
      return {
        content: data.choices?.[0]?.message?.content || '',
        usage: data.usage,
      };
    } catch (err) {
      console.error('[LLMClient] 调用失败:', err);
      // 失败时回退到 mock
      return this.mockResponse(messages);
    }
  }

  /**
   * 流式调用 LLM（模拟流式，实际为一次性返回）
   */
  async *stream(messages: ChatMessage[], options: LLMOptions = {}): AsyncGenerator<{ content: string }> {
    const response = await this.invoke(messages, options);
    if (response.content) {
      yield { content: response.content };
    }
  }

  private mockResponse(messages: ChatMessage[]): LLMResponse {
    const lastUser = [...messages].reverse().find((m) => m.role === 'user');
    const systemMsg = messages.find((m) => m.role === 'system')?.content || '';

    // 根据 system prompt 关键词返回不同的 mock JSON
    if (systemMsg.includes('选题策划')) {
      return {
        content: JSON.stringify({
          articleTopics: Array.from({ length: 10 }, (_, i) => ({
            title: `第${i + 1}篇选题：产品如何改变你的日常生活`,
            angle: '生活场景共鸣',
            audience: '25-35岁都市女性',
            hookType: '共鸣型',
            style: 'article',
          })),
          reviewTopics: Array.from({ length: 10 }, (_, i) => ({
            title: `亲测第${i + 1}天：这款产品到底值不值得买`,
            angle: '深度体验测评',
            audience: '注重品质的消费者',
            hookType: '体验型',
            style: 'review',
          })),
        }),
      };
    }

    if (systemMsg.includes('产品档案') || systemMsg.includes('productInfo')) {
      return {
        content: JSON.stringify({
          name: '示例产品',
          features: '功能强大，体验流畅，适合各类用户日常使用',
          sellingPoints: '高品质材料、人性化设计、性价比突出、售后服务好、口碑优秀',
          audience: '25-40岁注重生活品质的都市人群',
          priceRange: '¥99-299',
          extra: '获得多项行业认证，用户好评率98%',
          summary:
            '这是一款真正从用户角度出发设计的产品。它解决了日常生活中的真实痛点，用料考究、做工精良，在同等价位中性价比突出。适合对生活品质有要求但不盲目追求奢侈的消费者。',
        }),
      };
    }

    if (systemMsg.includes('英文提示词')) {
      return {
        content:
          'editorial lifestyle photography, warm beige paper texture, soft amber lighting, cozy minimalist scene, product placed naturally, magazine editorial style, shallow depth of field, no text, no logo',
      };
    }

    if (systemMsg.includes('润色') || systemMsg.includes('上稿前最后')) {
      // 返回原文，不做修改
      return { content: lastUser?.content || '' };
    }

    if (systemMsg.includes('微信群')) {
      return {
        content: `## 📝 姐妹们，今天来聊聊这件事

姐妹们，最近我发现了一个特别好的东西，忍不住想跟大家分享。

作为一个长期关注生活品质的人，我一直在寻找能真正解决问题的好产品。这次的使用体验真的让我惊喜。

### ✨ 核心亮点

> 好用、实在、不花冤枉钱

具体来说，它完美解决了我们日常中那些看似小但很烦人的问题。而且使用方法简单，完全不需要什么技巧。

### 💡 我的使用心得

说实话，一开始我也没抱太大期待，但用了一周之后就离不开了。好东西就是这样，不需要多惊艳，但真的能提升生活幸福感。

姐妹们，遇到好东西就是要分享。如果你们也在找类似的解决方案，这个真的值得试试。`,
      };
    }

    if (systemMsg.includes('知识库') || systemMsg.includes('卖点库')) {
      return {
        content: JSON.stringify({
          base_info: '示例产品基础知识',
          ingredients: [{ name: '核心成分A', effect: '保湿养护' }],
          highlights: ['高品质', '高性价比', '口碑好'],
          target_audience: ['25-35岁女性', '注重品质的消费者'],
          pain_points: ['选择困难', '担心效果'],
          benefits: ['使用方便', '效果明显'],
          usage_notes: ['每日使用一次', '配合其他产品效果更佳'],
          knowledge_summary: '这是一款优质产品，适合日常使用。',
        }),
      };
    }

    return { content: lastUser?.content || '{}' };
  }
}

// ── ImageGenerationClient ─────────────────────────────────
interface ImageGenRequest {
  prompt: string;
  size?: string;
  watermark?: boolean;
}
interface ImageGenResponse {
  data?: Array<{ url: string }>;
}
interface ImageGenHelper {
  success: boolean;
  imageUrls: string[];
  errorMessages: string[];
}

export class ImageGenerationClient {
  constructor(private config: Config, private customHeaders: Record<string, string> = {}) {}

  async generate(req: ImageGenRequest): Promise<ImageGenResponse> {
    const apiKey = this.customHeaders['x-image-key'] || process.env.IMAGE_API_KEY;

    if (!apiKey) {
      console.warn('[ImageGen] 未配置 IMAGE_API_KEY，返回占位图');
      return this.placeholderResponse(req);
    }

    const baseUrl = this.customHeaders['x-image-base-url'] || process.env.IMAGE_BASE_URL || '';

    try {
      // 尝试 OpenAI 兼容的图片生成 API
      const res = await fetch(`${baseUrl}/images/generations`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: this.customHeaders['x-image-model'] || process.env.IMAGE_MODEL || 'dall-e-3',
          prompt: req.prompt,
          n: 1,
          size: req.size || '1024x1024',
        }),
      });

      if (!res.ok) {
        throw new Error(`Image API error (${res.status})`);
      }

      return await res.json();
    } catch (err) {
      console.error('[ImageGen] 生成失败:', err);
      return this.placeholderResponse(req);
    }
  }

  getResponseHelper(res: ImageGenResponse): ImageGenHelper {
    const urls = res.data?.map((d) => d.url).filter(Boolean) ?? [];
    return {
      success: urls.length > 0,
      imageUrls: urls,
      errorMessages: urls.length === 0 ? ['图片生成失败'] : [],
    };
  }

  private placeholderResponse(req: ImageGenRequest): ImageGenResponse {
    const [w, h] = (req.size || '2560x1088').split('x').map(Number);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
      <rect width="${w}" height="${h}" fill="#f5f0eb"/>
      <text x="${w / 2}" y="${h / 2}" text-anchor="middle" dominant-baseline="middle"
        font-family="sans-serif" font-size="${Math.min(w, h) * 0.08}" fill="#c4b5a5">
        🌿 AI 配图
      </text>
    </svg>`;

    ensureUploadDir();
    const fname = `img_${Date.now()}.svg`;
    const fpath = path.join(UPLOAD_DIR, fname);
    fs.writeFileSync(fpath, svg);
    return { data: [{ url: `/uploads/${fname}` }] };
  }
}

// ── FetchClient ───────────────────────────────────────────
interface FetchResult {
  title?: string;
  content: Array<{ type: string; text?: string }>;
}

export class FetchClient {
  constructor(private config: Config, private customHeaders: Record<string, string> = {}) {}

  async fetch(url: string): Promise<FetchResult> {
    try {
      const res = await fetch(url);
      const text = await res.text();
      // 简单提取标题和正文
      const titleMatch = text.match(/<title[^>]*>([^<]+)<\/title>/i);
      const title = titleMatch?.[1] || url.split('/').pop() || '';
      // 去除 HTML 标签，保留文本
      const plainText = text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      return {
        title,
        content: [{ type: 'text', text: plainText.slice(0, 16000) }],
      };
    } catch (err) {
      throw new Error(`获取文档失败: ${(err as Error).message}`);
    }
  }
}

// ── S3Storage（本地文件存储） ────────────────────────────
interface S3Config {
  endpointUrl?: string;
  accessKey?: string;
  secretKey?: string;
  bucketName?: string;
  region?: string;
}

interface UploadParams {
  fileContent: Buffer;
  fileName: string;
  contentType: string;
}

interface PresignedUrlParams {
  key: string;
  expireTime: number;
}

export class S3Storage {
  constructor(private s3Config: S3Config) {}

  async uploadFile(params: UploadParams): Promise<string> {
    ensureUploadDir();

    // 生成安全的文件名
    const key = params.fileName.replace(/\.\./g, '').replace(/^\//, '');
    const fullPath = path.join(UPLOAD_DIR, key);
    const dir = path.dirname(fullPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    fs.writeFileSync(fullPath, params.fileContent);
    return key;
  }

  async generatePresignedUrl(params: PresignedUrlParams): Promise<string> {
    // 本地存储直接返回 public 路径
    return `/uploads/${params.key.replace(/^\//, '')}`;
  }
}
