import { NextRequest, NextResponse } from 'next/server';
import { LLMClient, Config, HeaderUtils } from 'coze-coding-dev-sdk';

export const runtime = 'nodejs';
export const maxDuration = 90;

interface ProductInfo {
  name: string;
  features: string;
  sellingPoints: string;
  audience: string;
  priceRange?: string;
  extra?: string;
}

export type TopicStyle = 'article' | 'review';

interface TopicItem {
  title: string;
  angle: string;
  audience: string;
  hookType: string;
  style: TopicStyle;
}

const SYSTEM_PROMPT = `你是一名拥有 10 年经验的微信公众号爆款选题策划主编，深谙咪蒙、新世相、丁香医生、什么值得买、神奇好物等头部账号的爆款选题逻辑。

你的任务：基于用户提交的产品信息，**同时**为微信公众号生成两组共 20 条选题：

【A组 · 软文风格 articleTopics】10 条
- 写作风格：咪蒙式煽情软文。靠故事/痛点/共鸣/情绪打动读者
- 标题禁止直白出现产品名作为主体，要把产品包裹在生活场景、情绪宣泄、人生感悟里
- 钩子覆盖：共鸣型 / 恐惧型 / 反差型 / 八卦型 / 数字型 / 反常识型 / 利益型
- angle 强调"故事化共鸣"、"痛点宣泄"、"圈层身份"等

【B组 · 产品测评风格 reviewTopics】10 条
- 写作风格：达人测评、第一视角体验。"我亲测"、"我用了一个月"、"我对比了 3 款"
- 标题可以出现产品名/品类，体现真实使用感、专业测评感、对比分析感
- 钩子覆盖：体验型 / 对比型 / 数据型 / 拔草型 / 避雷型 / 上手型 / 翻车型
- angle 强调"亲测体验"、"横向对比"、"数据测试"、"使用全过程记录"等

【两组共有的硬性要求】
1. 每条标题 14~30 个汉字，可使用「，｜：？」标点制造节奏
2. 钩子 hookType 字段：A 组使用上面 A 的钩子词，B 组使用 B 的钩子词
3. 同组内 10 条角度不能重复，覆盖不同人群、不同场景
4. audience 要给出具体读者画像，不要写"年轻人"这种笼统表达

【输出格式 - 严格 JSON，无其它文字】
{
  "articleTopics": [
    { "title": "...", "angle": "...", "audience": "...", "hookType": "...", "style": "article" }
  ],
  "reviewTopics": [
    { "title": "...", "angle": "...", "audience": "...", "hookType": "...", "style": "review" }
  ]
}`;

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      product?: ProductInfo;
      summary?: string;
      mode?: "default" | "single_article";
    };
    const product = body.product;

    if (!product || !product.name || !product.features) {
      return NextResponse.json(
        { error: '请至少提供产品名称和功能描述' },
        { status: 400 },
      );
    }

    const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);
    const config = new Config();
    const client = new LLMClient(config, customHeaders);

    // 单文章模式：用于「单周 8 条软文」流水线，每个产品只生成 1 条咪蒙风格选题
    if (body.mode === "single_article") {
      const singleSystem = `你是公众号头部选题策划主编，擅长咪蒙式煽情软文路数。
请基于用户提交的产品信息，生成**1 条**最有爆款潜力的咪蒙风格选题。

要求：
1. 标题 14~30 个汉字，靠故事/痛点/共鸣/情绪/反差打动读者；
2. 标题不要把产品名作为主体，要把产品包裹进生活场景、情绪宣泄、人生感悟里；
3. angle 给出选题角度（一句话）；audience 给出具体读者画像；hookType 从 共鸣型/恐惧型/反差型/八卦型/反常识型/利益型 中选一个。

【输出格式 - 严格 JSON，无任何其他文字】
{
  "title": "...",
  "angle": "...",
  "audience": "...",
  "hookType": "..."
}`;
      const singleUser = `产品档案：
${body.summary ? `【主编总结】\n${body.summary}\n\n` : ''}- 产品名称：${product.name}
- 核心功能：${product.features}
- 核心卖点：${product.sellingPoints || '（未填写）'}
- 目标人群：${product.audience || '（未填写）'}
- 价格区间：${product.priceRange || '（未填写）'}
- 补充信息：${product.extra || '（无）'}

请输出 1 条最具爆款潜力的咪蒙风格选题。`;
      const r = await client.invoke(
        [
          { role: 'system', content: singleSystem },
          { role: 'user', content: singleUser },
        ],
        { model: 'doubao-seed-1-8-251228', temperature: 0.95 },
      );
      const rawSingle = r.content || '';
      const m = rawSingle.match(/\{[\s\S]*\}/);
      if (!m) {
        return NextResponse.json(
          { error: '选题返回内容无法解析' },
          { status: 500 },
        );
      }
      let oneTopic: TopicItem | null = null;
      try {
        const parsedOne = JSON.parse(m[0]);
        oneTopic = {
          title: String(parsedOne.title || '').slice(0, 60),
          angle: String(parsedOne.angle || ''),
          audience: String(parsedOne.audience || ''),
          hookType: String(parsedOne.hookType || ''),
          style: 'article',
        };
      } catch {
        return NextResponse.json({ error: '选题 JSON 解析失败' }, { status: 500 });
      }
      if (!oneTopic || !oneTopic.title) {
        return NextResponse.json({ error: '选题为空' }, { status: 500 });
      }
      return NextResponse.json({
        success: true,
        articleTopics: [oneTopic],
        reviewTopics: [],
      });
    }

    const userPrompt = `产品档案如下：
${body.summary ? `【主编总结】\n${body.summary}\n\n` : ''}- 产品名称：${product.name}
- 核心功能：${product.features}
- 核心卖点：${product.sellingPoints || '（未填写）'}
- 目标人群：${product.audience || '（未填写）'}
- 价格区间：${product.priceRange || '（未填写）'}
- 补充信息：${product.extra || '（无）'}

请同时生成 A 组（软文风格 10 条）+ B 组（产品测评风格 10 条），严格按系统提示中的 JSON 格式输出，每组各 10 条，合计 20 条。`;

    const response = await client.invoke(
      [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userPrompt },
      ],
      { model: 'doubao-seed-1-8-251228', temperature: 0.95 },
    );

    const raw = response.content || '';
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return NextResponse.json(
        { error: '模型返回内容无法解析', raw: raw.slice(0, 500) },
        { status: 500 },
      );
    }

    let parsed: { articleTopics?: TopicItem[]; reviewTopics?: TopicItem[] };
    try {
      parsed = JSON.parse(jsonMatch[0]);
    } catch {
      return NextResponse.json(
        { error: '选题 JSON 解析失败' },
        { status: 500 },
      );
    }

    const articleTopics = (parsed.articleTopics || [])
      .slice(0, 10)
      .map((t) => ({ ...t, style: 'article' as const }));
    const reviewTopics = (parsed.reviewTopics || [])
      .slice(0, 10)
      .map((t) => ({ ...t, style: 'review' as const }));

    if (articleTopics.length === 0 && reviewTopics.length === 0) {
      return NextResponse.json(
        { error: '选题列表为空，请重试' },
        { status: 500 },
      );
    }

    return NextResponse.json({
      success: true,
      articleTopics,
      reviewTopics,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : '未知错误';
    return NextResponse.json(
      { error: `选题生成失败：${message}` },
      { status: 500 },
    );
  }
}
