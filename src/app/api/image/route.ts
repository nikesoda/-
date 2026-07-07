import { NextRequest, NextResponse } from 'next/server';
import {
  LLMClient,
  ImageGenerationClient,
  Config,
  HeaderUtils,
} from 'coze-coding-dev-sdk';

export const runtime = 'nodejs';
export const maxDuration = 120;

interface ImageRequestBody {
  productName?: string;
  topicTitle?: string;
  articleExcerpt?: string;
  type: 'cover' | 'inline';
  hint?: string;
}

const PROMPT_SYSTEM = `你是公众号视觉设计总监，擅长把文章主旨翻译为高质量的中文公众号封面图/插图的英文 Stable Diffusion 提示词。

输出要求：
1. 仅输出 1 段英文提示词，长度 60~120 词
2. 风格定位：editorial illustration / lifestyle photography，**禁止** 3D render、cyberpunk、neon、futuristic、blue tech glow 等科技感词汇
3. 主体清晰、构图舒适、暖色调（warm beige, soft amber, paper-like texture）
4. **不要**包含真实品牌 Logo、文字、水印、人脸特写
5. **不要**输出任何中文或解释，只给英文 prompt`;

async function buildPrompt(
  llm: LLMClient,
  body: ImageRequestBody,
): Promise<string> {
  const userMsg = `请为微信公众号生成一张${body.type === 'cover' ? '【封面图】' : '【文章内配图】'}的英文提示词。

文章主题：${body.topicTitle || '未提供'}
产品类型/主题词：${body.productName || '生活好物'}
${body.articleExcerpt ? `文章摘要：${body.articleExcerpt}\n` : ''}${body.hint ? `画面侧重：${body.hint}\n` : ''}
${body.type === 'cover'
  ? '封面图要求：横向构图，主体居中，留出标题区，强氛围、有故事感'
  : '配图要求：辅助说明文章内容，构图轻盈，可以是物件特写、场景片段或氛围画面'}`;

  const resp = await llm.invoke(
    [
      { role: 'system', content: PROMPT_SYSTEM },
      { role: 'user', content: userMsg },
    ],
    { model: 'doubao-seed-1-8-251228', temperature: 0.8 },
  );

  let prompt = (resp.content || '').trim();
  prompt = prompt.replace(/^["'`]|["'`]$/g, '').replace(/\n+/g, ' ');
  if (!prompt) {
    prompt = `editorial lifestyle photography, ${body.productName || 'lifestyle item'}, warm beige paper texture, soft amber light, cozy scene, magazine spread, shallow depth of field, no text, no logo`;
  }
  return prompt;
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as ImageRequestBody;
    if (!body || !body.type) {
      return NextResponse.json(
        { error: '缺少图片类型' },
        { status: 400 },
      );
    }

    const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);
    const config = new Config();
    const llm = new LLMClient(config, customHeaders);
    const imgClient = new ImageGenerationClient(config, customHeaders);

    const prompt = await buildPrompt(llm, body);

    // 公众号图片规格：封面 2.35:1 大尺寸；正文 1:1 通用
    const size = body.type === 'cover' ? '2560x1088' : '2048x2048';
    const [w, h] = size.split('x').map((n) => parseInt(n, 10));
    const response = await imgClient.generate({
      prompt,
      size,
      watermark: false,
    });

    const helper = imgClient.getResponseHelper(response);
    if (!helper.success || helper.imageUrls.length === 0) {
      const msg = helper.errorMessages.join(';') || '图片生成失败';
      return NextResponse.json({ error: msg }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      url: helper.imageUrls[0],
      prompt,
      type: body.type,
      width: w,
      height: h,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : '未知错误';
    return NextResponse.json(
      { error: `图片生成失败：${message}` },
      { status: 500 },
    );
  }
}
