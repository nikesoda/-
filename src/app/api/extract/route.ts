import { NextRequest, NextResponse } from "next/server";
import {
  Config,
  FetchClient,
  HeaderUtils,
  LLMClient,
} from "coze-coding-dev-sdk";

export const runtime = "nodejs";
export const maxDuration = 180;

const SYSTEM_PROMPT = `你是一名 10 年经验的产品营销总监，擅长把杂乱的产品资料梳理为结构化、可直接用于种草软文的产品档案。

【任务】
基于用户提交的（可能是多份）产品文档原文，整合提取关键信息并形成连贯的总结。

【输出格式 - 严格 JSON，无其它文字】
{
  "name": "产品名称（必填）",
  "features": "核心功能：3~6 句话覆盖主要用法/规格",
  "sellingPoints": "核心卖点：用「、」分隔的 3~6 条差异化优势",
  "audience": "目标人群：精准画像（年龄/性别/生活方式）",
  "priceRange": "价格区间或单价（如未提及写「未知」）",
  "extra": "其它值得注意的信息：荣誉/背书/故事/优惠/赠品/包装/赠品",
  "summary": "150~250 字的总结性产品档案，连贯通顺有质感，可以直接给文案写手作为参考。务必体现产品的灵魂、能打动哪类人、为什么值得入手。"
}

【硬性要求】
1. 多份文档要做信息合并去重
2. 所有字段都要有值，未识别到的写「未提及」或「待补充」
3. summary 不要堆砌，要有故事感
4. 不要解释，不要 markdown 语法，仅输出 JSON

【附加上下文】
如果用户在 overrides 中提供了字段覆盖（用户手动修改的内容），必须尊重 overrides 的内容并以此为准展开 summary 的描述。`;

interface ExtractResult {
  name: string;
  features: string;
  sellingPoints: string;
  audience: string;
  priceRange: string;
  extra: string;
  summary: string;
}

interface RequestBody {
  docs?: Array<{ url: string; name: string }>;
  images?: Array<{ url: string; name: string }>;
  overrides?: Partial<ExtractResult>;
}

export async function POST(request: NextRequest) {
  try {
    const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);
    const body = (await request.json()) as RequestBody;
    const docs = body.docs || [];
    const images = body.images || [];
    const overrides = body.overrides || {};

    if (docs.length === 0 && Object.keys(overrides).length === 0) {
      return NextResponse.json(
        { success: false, error: "请上传至少一个产品文档，或在表单中手动填写" },
        { status: 400 },
      );
    }

    // If we have overrides but no docs, skip document parsing entirely
    const hasDocs = docs.length > 0;

    const config = new Config();
    const fetchClient = new FetchClient(config, customHeaders);

    // 1) 解析所有文档（并行，无文档则跳过）
    const docTexts = hasDocs
      ? await Promise.all(
          docs.map(async (doc) => {
            try {
              const r = await fetchClient.fetch(doc.url);
              const parts: string[] = [];
              if (r.title) parts.push(`# ${r.title}`);
              for (const it of r.content || []) {
                if (it.type === "text" && it.text) parts.push(it.text);
              }
              return `===== 文档：${doc.name} =====\n${parts.join("\n").slice(0, 6000)}`;
            } catch (e) {
              const msg = e instanceof Error ? e.message : "解析失败";
              return `===== 文档：${doc.name}（解析失败：${msg}） =====`;
            }
          }),
        )
      : [];
    const combinedDocText = docTexts.join("\n\n").slice(0, 16000);

    // 2) LLM 抽取
    const llm = new LLMClient(config, customHeaders);
    const overrideHint =
      Object.keys(overrides).length > 0
        ? `\n\n【用户手动覆盖字段（必须尊重）】\n${JSON.stringify(overrides, null, 2)}`
        : "";
    const productImageHint =
      images.length > 0
        ? `\n\n【附：用户额外提供了 ${images.length} 张产品图片，请在 features 或 extra 中体现"已有产品实物图，可用于配图"。】`
        : "";

    const userPrompt = `请基于下面的产品资料整合提取产品档案：${overrideHint}${productImageHint}\n\n${combinedDocText || "（用户未上传文档，请基于覆盖字段补全）"}`;

    const resp = await llm.invoke(
      [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userPrompt },
      ],
      { model: "doubao-seed-1-8-251228", temperature: 0.5 },
    );

    const raw = resp.content || "";
    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) {
      return NextResponse.json(
        { success: false, error: "产品档案解析失败" },
        { status: 500 },
      );
    }
    let parsed: ExtractResult;
    try {
      parsed = JSON.parse(match[0]) as ExtractResult;
    } catch {
      return NextResponse.json(
        { success: false, error: "产品档案 JSON 解析失败" },
        { status: 500 },
      );
    }

    // 3) overrides 强制覆盖
    const merged: ExtractResult = {
      name: overrides.name || parsed.name || "未识别产品",
      features: overrides.features || parsed.features || "",
      sellingPoints: overrides.sellingPoints || parsed.sellingPoints || "",
      audience: overrides.audience || parsed.audience || "",
      priceRange: overrides.priceRange || parsed.priceRange || "",
      extra: overrides.extra || parsed.extra || "",
      summary: parsed.summary || "",
    };

    return NextResponse.json({
      success: true,
      info: {
        name: merged.name,
        features: merged.features,
        sellingPoints: merged.sellingPoints,
        audience: merged.audience,
        priceRange: merged.priceRange,
        extra: merged.extra,
      },
      summary: merged.summary,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "未知错误";
    return NextResponse.json(
      { success: false, error: `产品档案识别失败：${message}` },
      { status: 500 },
    );
  }
}
