import { NextRequest } from 'next/server';
import { LLMClient, Config, HeaderUtils } from 'coze-coding-dev-sdk';

export const runtime = 'nodejs';
export const maxDuration = 120;

interface ProductInfo {
  name: string;
  features: string;
  sellingPoints?: string;
  audience?: string;
  priceRange?: string;
  extra?: string;
}

interface Ingredient {
  name: string;
  effect: string;
}

interface KnowledgeBase {
  base_info: string;
  ingredients: Ingredient[];
  highlights: string[];
  target_audience: string[];
  pain_points: string[];
  benefits: string[];
  usage_notes: string[];
  knowledge_summary: string;
}

const SYSTEM_PROMPT = `你是资深私域女性社群内容专家，擅长从产品资料中提炼结构化知识点，作为后续社群分享课件的素材依据。

【硬性要求】
1. 仅依据用户提供的产品资料 / 主编总结进行提取，**禁止编造文档未提及的信息**
2. 信息缺失项统一标注「文档未提及」
3. 输出严格按照 JSON Schema，**只输出 JSON 本身**，不要 Markdown 代码块包裹，不要其他文字

【提取维度】
1. base_info：产品基础信息（产品全称 + 品类，单一字符串）
2. ingredients：核心成分及作用清单，数组，每项 {name, effect}；如果文档未提及成分，输出 [{"name":"文档未提及","effect":"文档未提及"}]
3. highlights：产品核心亮点与优势清单（≥3 条短句）
4. target_audience：目标需求人群清单（人群特征 / 身体状态 / 生活场景，≥3 条）
5. pain_points：对应痛点场景清单（真实生活困扰 / 不适症状 / 情绪焦虑点，≥3 条）
6. benefits：核心功效与解决价值清单（与 pain_points 一一对应，≥3 条）
7. usage_notes：补充实用信息清单（使用方法 / 注意事项 / 周期建议）
8. knowledge_summary：对前述 1~7 项进行一段连贯的口语化总结（200~300 字），便于后续课件撰写引用

【输出格式 · JSON Schema】
{
  "base_info": "string",
  "ingredients": [{"name":"string","effect":"string"}],
  "highlights": ["string"],
  "target_audience": ["string"],
  "pain_points": ["string"],
  "benefits": ["string"],
  "usage_notes": ["string"],
  "knowledge_summary": "string"
}`;

function safeParseJSON(text: string): KnowledgeBase | null {
  let body = text.trim();
  // 去掉 markdown 代码块
  if (body.startsWith('```')) {
    body = body.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  }
  // 找出第一个 { 到最后一个 }
  const start = body.indexOf('{');
  const end = body.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    const parsed = JSON.parse(body.slice(start, end + 1));
    return parsed as KnowledgeBase;
  } catch {
    return null;
  }
}

function fallbackKnowledge(product: ProductInfo, raw?: string): KnowledgeBase {
  return {
    base_info: `${product.name}${product.features ? ` · ${product.features.slice(0, 30)}` : ''}`,
    ingredients: [{ name: '文档未提及', effect: '文档未提及' }],
    highlights: (product.sellingPoints || product.features || '')
      .split(/[、；;,，\n]/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 5)
      .concat(['文档未提及更多核心亮点'])
      .slice(0, 5),
    target_audience: [product.audience || '文档未提及'].filter(Boolean),
    pain_points: ['文档未提及'],
    benefits: ['文档未提及'],
    usage_notes: ['文档未提及'],
    knowledge_summary:
      raw ||
      `${product.name}：${product.features || '产品基础信息待补充'}。其余维度文档未提及，建议补充资料以提升课件准确度。`,
  };
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      product?: ProductInfo;
      summary?: string;
      docs?: Array<{ name: string; text?: string }>;
    };
    const { product, summary, docs } = body;
    if (!product) {
      return new Response(
        JSON.stringify({ error: '缺少 product 字段' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } },
      );
    }

    const docDigest = (docs || [])
      .filter((d) => d && d.text)
      .map((d) => `《${d.name}》:\n${(d.text || '').slice(0, 2400)}`)
      .join('\n\n');

    const userPrompt = `请基于以下产品资料，按系统提示约定的 JSON Schema 提取结构化知识点。

【产品基础信息】
- 名称：${product.name}
- 核心功能：${product.features}
- 卖点：${product.sellingPoints || '（未填写）'}
- 目标人群：${product.audience || '（未填写）'}
- 价格：${product.priceRange || '（未填写）'}
- 补充：${product.extra || '（无）'}

${summary ? `【主编总结】\n${summary}\n\n` : ''}${docDigest ? `【文档原文摘录】\n${docDigest}\n\n` : ''}请直接输出 JSON，不要任何额外说明。`;

    const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);
    const config = new Config();
    const client = new LLMClient(config, customHeaders);

    let aggregated = '';
    try {
      const stream = client.stream(
        [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: userPrompt },
        ],
        { model: 'doubao-seed-1-8-251228', temperature: 0.3 },
      );
      for await (const chunk of stream) {
        if (chunk.content) aggregated += chunk.content.toString();
      }
    } catch (e) {
      // LLM 失败走兜底
      const message = e instanceof Error ? e.message : '未知错误';
      console.error('[b2c-knowledge] LLM 失败:', message);
    }

    const parsed = safeParseJSON(aggregated) || fallbackKnowledge(product, summary);
    return Response.json({ success: true, knowledge: parsed });
  } catch (err) {
    const message = err instanceof Error ? err.message : '未知错误';
    return new Response(
      JSON.stringify({ error: `知识库提取失败：${message}` }),
      { status: 500, headers: { 'Content-Type': 'application/json' } },
    );
  }
}
