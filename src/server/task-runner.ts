/**
 * 任务后台调度器（Task Runner）
 *
 * 设计目标：让自动化流水线脱离浏览器、托管在 Node.js 进程里跑。
 * 用户上传完文档 → POST /api/tasks 创建任务并 fire-and-forget 启动 runner
 *  → 浏览器关闭 / 刷新 / 切到别的标签都不影响后台
 *  → 前端通过 GET /api/tasks/:id 轮询拿最新状态
 *
 * 后台调用本进程内的 /api/extract、/api/topics、/api/article、/api/image
 * 以复用所有 LLM 业务逻辑，不重复实现。
 *
 * 每个阶段开始前都会从 DB 读取最新状态，因此即使进程被 hot reload
 * 中断、或后续启动 resumeOrphanTasks 接管，都可以从断点继续，
 * 不会重复跑已完成阶段。
 */
import type {
  ProductInfo,
  ProductImage,
  UploadedDoc,
  ArticleTopic,
  ArticleDraft,
  ArticleImage,
  B2cKnowledgeBase,
  B2cAngleKey,
} from "@/lib/types";
import { WX_COVER_SIZE, WX_INLINE_SIZE, B2C_ANGLES } from "@/lib/types";

const PORT = process.env.DEPLOY_RUN_PORT || "5000";
const SELF_BASE = `http://127.0.0.1:${PORT}`;

interface TaskRow {
  id: string;
  mode?: string;
  status: string;
  autopilot_stage: string;
  product_info: ProductInfo | null;
  product_summary: string | null;
  product_docs: UploadedDoc[] | null;
  product_images: ProductImage[] | null;
  topics: ArticleTopic[] | null;
  articles: ArticleDraft[] | null;
  started_at: string;
}

interface PatchBody {
  status?: string;
  autopilot_stage?: string;
  autopilot_phase?: string;
  autopilot_message?: string | null;
  product_info?: ProductInfo | null;
  product_summary?: string | null;
  product_docs?: UploadedDoc[] | null;
  product_images?: ProductImage[] | null;
  topics?: ArticleTopic[] | null;
  articles?: ArticleDraft[] | null;
  completed_articles?: number;
  duration_ms?: number;
  finished_at?: string | null;
}

const activeRunners = new Set<string>();

async function patchTask(id: string, patch: PatchBody): Promise<void> {
  try {
    const resp = await fetch(`${SELF_BASE}/api/tasks/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (!resp.ok) {
      const t = await resp.text().catch(() => "");
      console.warn(`[runner] patch ${id} ${resp.status}:`, t.slice(0, 200));
    }
  } catch (err) {
    console.warn(`[runner] patch ${id} error:`, err);
  }
}

async function readTask(id: string): Promise<TaskRow | null> {
  try {
    const resp = await fetch(`${SELF_BASE}/api/tasks/${id}`);
    if (!resp.ok) return null;
    const data = await resp.json();
    return data?.task || null;
  } catch {
    return null;
  }
}

function flattenTopics(resp: {
  articleTopics?: ArticleTopic[];
  reviewTopics?: ArticleTopic[];
}): ArticleTopic[] {
  const a = (resp.articleTopics || []).map((t, i) => ({
    ...t,
    id: t.id || `a-${i + 1}`,
    style: "article" as const,
  }));
  const r = (resp.reviewTopics || []).map((t, i) => ({
    ...t,
    id: t.id || `r-${i + 1}`,
    style: "review" as const,
  }));
  return [...a, ...r];
}

async function selfFetch(url: string, body: unknown, retries = 3): Promise<Response> {
  for (let attempt = 1; attempt <= retries; attempt++) {
    const resp = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (resp.ok || attempt === retries) return resp;
    // 503 / compile-in-progress → retry with back-off
    await new Promise((r) => setTimeout(r, 2000 * attempt));
  }
  return new Response("all retries failed", { status: 502 });
}

async function callExtract(
  docs: UploadedDoc[],
  images: ProductImage[],
  overrides?: Partial<ProductInfo>,
): Promise<{ info: ProductInfo; summary: string }> {
  const resp = await selfFetch(`${SELF_BASE}/api/extract`, { docs, images, overrides });
  if (!resp.ok) {
    const txt = await resp.text().catch(() => "");
    throw new Error(`extract HTTP ${resp.status}: ${txt.slice(0, 300)}`);
  }
  const data = await resp.json();
  if (!data.success) throw new Error(`extract: ${data.error}`);
  return { info: data.info, summary: data.summary };
}

async function callTopics(
  product: ProductInfo,
  summary: string,
  mode?: "default" | "single_article",
): Promise<ArticleTopic[]> {
  const resp = await selfFetch(`${SELF_BASE}/api/topics`, { product, summary, mode });
  if (!resp.ok) throw new Error(`topics HTTP ${resp.status}`);
  const data = await resp.json();
  if (!data.success) throw new Error(`topics: ${data.error}`);
  return flattenTopics(data);
}

async function callArticle(
  product: ProductInfo,
  topic: ArticleTopic,
  summary: string,
  minWords?: number,
): Promise<string> {
  const resp = await selfFetch(`${SELF_BASE}/api/article`, {
    product,
    topic,
    summary,
    minWords,
  });
  if (!resp.ok) throw new Error(`article HTTP ${resp.status}`);
  return await resp.text();
}

async function callB2cKnowledge(
  product: ProductInfo,
  summary: string,
  docs: UploadedDoc[],
): Promise<B2cKnowledgeBase & { knowledge_summary?: string }> {
  const resp = await selfFetch(`${SELF_BASE}/api/b2c-knowledge`, {
    product,
    summary,
    docs,
  });
  if (!resp.ok) throw new Error(`b2c-knowledge HTTP ${resp.status}`);
  const data = await resp.json();
  if (!data.success) throw new Error(`b2c-knowledge: ${data.error}`);
  return data.knowledge;
}

async function callPolish(
  content: string,
  productImages: ProductImage[],
  mode: "default" | "weekly_highlight" | "b2c_compliance" | "b2c_chat_compliance" = "default",
): Promise<string> {
  try {
    const resp = await selfFetch(`${SELF_BASE}/api/polish`, {
      content,
      productImages: productImages.map((p) => ({ url: p.url, name: p.name })),
      mode,
    });
    if (!resp.ok) return content;
    const data = await resp.json();
    if (!data?.success || !data?.content) return content;
    return data.content as string;
  } catch {
    return content;
  }
}

async function callImage(
  topicTitle: string,
  excerpt: string,
  type: "cover" | "inline",
  productName?: string,
  hint?: string,
): Promise<ArticleImage | null> {
  try {
    const resp = await selfFetch(`${SELF_BASE}/api/image`, {
      productName: productName || "",
      topicTitle,
      articleExcerpt: excerpt,
      type,
      hint,
    });
    if (!resp.ok) return null;
    const data = await resp.json();
    if (!data?.url) return null;
    return {
      url: data.url,
      prompt: data.prompt,
      width: type === "cover" ? WX_COVER_SIZE.width : WX_INLINE_SIZE.width,
      height: type === "cover" ? WX_COVER_SIZE.height : WX_INLINE_SIZE.height,
    };
  } catch {
    return null;
  }
}

function countWords(text: string): number {
  const zh = (text.match(/[\u4e00-\u9fa5]/g) || []).length;
  const en = (text.match(/[A-Za-z]+/g) || []).length;
  return zh + en;
}

async function runWithLimit<T>(
  items: T[],
  limit: number,
  worker: (item: T, idx: number) => Promise<void>,
): Promise<void> {
  let cursor = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }).map(
    async () => {
      while (true) {
        const idx = cursor++;
        if (idx >= items.length) return;
        try {
          await worker(items[idx], idx);
        } catch (err) {
          console.warn(`[runner] worker ${idx} error:`, err);
        }
      }
    },
  );
  await Promise.all(runners);
}

async function runTask(id: string): Promise<void> {
  console.log(`[runner] task ${id} start`);
  const task = await readTask(id);
  if (!task) throw new Error("task not found");
  if (task.status !== "running") {
    console.log(`[runner] task ${id} status=${task.status}, skip`);
    return;
  }

  if (task.mode === "weekly_8") {
    await runWeekly8(id, task);
  } else if (task.mode === "b2c_marketing_5") {
    await runB2cMarketing5(id, task);
  } else if (task.mode === "b2c_chat_6") {
    await runB2cChat6(id, task);
  } else {
    await runSingleProduct20(id, task);
  }
}

async function runSingleProduct20(id: string, taskInit: TaskRow): Promise<void> {
  let task = taskInit;
  const startedMs = task.started_at
    ? new Date(task.started_at).getTime()
    : Date.now();

  // ========== Stage 1: 识别产品 ==========
  if (!task.product_info || !task.product_summary) {
    await patchTask(id, {
      autopilot_stage: "extracting",
      autopilot_phase: "running",
      autopilot_message: "正在识别产品资料…",
    });
    // 从 product_info 中提取 overrides（前端传入的字段已存储在 product_info 中）
    const overrides = task.product_info || undefined;
    const { info, summary } = await callExtract(
      task.product_docs || [],
      task.product_images || [],
      overrides as Partial<ProductInfo> | undefined,
    );
    await patchTask(id, {
      product_info: info,
      product_summary: summary,
      autopilot_message: "产品档案识别完成",
    });
    task = (await readTask(id)) || task;
  }

  if (!task.product_info) throw new Error("product_info missing after extract");
  const productInfo = task.product_info;
  const productSummary = task.product_summary || "";

  // ========== Stage 2: 选题构思 ==========
  if (!task.topics || task.topics.length === 0) {
    await patchTask(id, {
      autopilot_stage: "topicing",
      autopilot_message: "AI 正在构思 20 条爆款选题…",
    });
    const topics = await callTopics(productInfo, productSummary);
    await patchTask(id, {
      topics,
      autopilot_message: `已生成 ${topics.length} 条选题`,
    });
    task = (await readTask(id)) || task;
  }

  const topics = task.topics || [];
  if (topics.length === 0) throw new Error("topics empty after topicing");

  // ========== Stage 3: 撰写 20 篇 ==========
  let articles: ArticleDraft[] = task.articles && task.articles.length > 0
    ? task.articles
    : topics.map((t) => ({
        id: t.id,
        topic: t,
        content: "",
        status: "pending",
        assets: { inline: [], generating: false },
      }));
  // 状态修复：把 writing 改 pending（重启后没人接续了）
  articles = articles.map((a) =>
    a.status === "writing" ? { ...a, status: "pending" } : a,
  );

  const needWriting = articles.some(
    (a) => a.status !== "done" && a.status !== "failed",
  );
  if (needWriting) {
    await patchTask(id, {
      autopilot_stage: "writing",
      autopilot_message: "20 篇软文正在排队撰写…",
      articles,
    });
    let writeDone = articles.filter((a) => a.status === "done").length;
    await runWithLimit(articles, 3, async (article) => {
      if (article.status === "done") return;
      article.status = "writing";
      await patchTask(id, { articles: [...articles] });

      try {
        const content = await callArticle(
          productInfo,
          article.topic,
          productSummary,
          2000,
        );
        article.content = content;
        article.status = "done";
      } catch (err) {
        article.status = "failed";
        article.error = String(err);
        console.warn(`[runner] article ${article.id} failed:`, err);
      }
      writeDone += 1;
      await patchTask(id, {
        articles: [...articles],
        completed_articles: writeDone,
        autopilot_message: `已完成 ${writeDone} / ${articles.length} 篇 (${
          countWords(article.content)
        } 字)`,
      });
    });
  }

  // ========== Stage 4: 配图（1 封面 + 3 正文）==========
  await patchTask(id, {
    autopilot_stage: "imaging",
    autopilot_message: "正在为每篇文章生成封面 + 3 张正文配图…",
  });
  const successArticles = articles.filter((a) => a.status === "done");
  let imageDone = successArticles.filter(
    (a) => a.assets?.cover && (a.assets?.inline?.length || 0) >= 3,
  ).length;

  await runWithLimit(successArticles, 3, async (article) => {
    const hasCover = !!article.assets?.cover;
    const inlineCount = article.assets?.inline?.length || 0;
    if (hasCover && inlineCount >= 3) return; // 已完成，跳过

    article.assets = { ...article.assets, generating: true };
    await patchTask(id, { articles: [...articles] });

    const excerpt = article.content.slice(0, 600);
    let cover = article.assets.cover;
    if (!cover) {
      cover = (await callImage(
        article.topic.title,
        excerpt,
        "cover",
        productInfo.name,
      )) || undefined;
    }
    const inlines: ArticleImage[] = [...(article.assets.inline || [])];
    while (inlines.length < 3) {
      const img = await callImage(
        article.topic.title,
        excerpt,
        "inline",
        productInfo.name,
        `第 ${inlines.length + 1} 张通用配图`,
      );
      if (!img) break;
      inlines.push(img);
    }

    article.assets = { cover, inline: inlines, generating: false };

    imageDone += 1;
    await patchTask(id, {
      articles: [...articles],
      autopilot_message: `已完成 ${imageDone} / ${successArticles.length} 篇配图`,
    });
  });

  // ========== Stage 5: 完成 ==========
  const duration = Date.now() - startedMs;
  await patchTask(id, {
    status: "completed",
    autopilot_stage: "done",
    autopilot_phase: "idle",
    autopilot_message: "全流程已完成",
    finished_at: new Date().toISOString(),
    duration_ms: duration,
    completed_articles: articles.filter((a) => a.status === "done").length,
    articles,
  });
  console.log(`[runner] task ${id} completed in ${duration}ms`);
}

/**
 * 单周 8 条软文：
 *   N 个产品文档（≤10）→ 每个文档独立 extract → 每个产品 1 条咪蒙风格选题
 *   → 每个产品 1 篇 ≥1500 字软文 → 自动润色（emoji + 重点标红高亮）
 *   → 每篇 1 张封面 + 1 张正文配图
 */
async function runWeekly8(id: string, taskInit: TaskRow): Promise<void> {
  let task = taskInit;
  const startedMs = task.started_at
    ? new Date(task.started_at).getTime()
    : Date.now();

  const docs = (task.product_docs || []).slice(0, 10);
  if (docs.length === 0) {
    throw new Error("weekly_8 需要至少上传 1 个产品文档");
  }

  // ========== Stage 1: 每个文档独立识别 → N 条 product_info ==========
  // 把每个产品的 ProductInfo 暂存到 articles[i].topic 之外的位置不够灵活，
  // 这里用 articles[i].productInfo 字段（透传到 DB jsonb 中）持久化。
  let articles: ArticleDraft[] = task.articles || [];
  const needExtract = articles.length === 0
    || articles.some((a) => !a.productInfo);

  if (needExtract) {
    await patchTask(id, {
      autopilot_stage: "extracting",
      autopilot_phase: "running",
      autopilot_message: `正在识别 ${docs.length} 份产品资料…`,
    });

    const initialArticles: ArticleDraft[] = await Promise.all(
      docs.map(async (doc, idx) => {
        const existing = articles[idx];
        if (existing?.productInfo) return existing;
        try {
          const { info, summary } = await callExtract([doc], task.product_images || []);
          return {
            id: `wk-${idx + 1}`,
            topic: {
              id: `wk-${idx + 1}`,
              title: doc.name,
              angle: "",
              audience: "",
              hookType: "",
              style: "article",
            },
            content: "",
            status: "pending",
            assets: { inline: [], generating: false },
            productInfo: info,
            productSummary: summary,
            sourceDoc: doc.name,
          } as ArticleDraft;
        } catch (err) {
          return {
            id: `wk-${idx + 1}`,
            topic: {
              id: `wk-${idx + 1}`,
              title: doc.name,
              angle: "",
              audience: "",
              hookType: "",
              style: "article",
            },
            content: "",
            status: "failed",
            assets: { inline: [], generating: false },
            error: `识别失败：${String(err)}`,
            sourceDoc: doc.name,
          } as ArticleDraft;
        }
      }),
    );
    articles = initialArticles;
    // 把第一个产品作为整任务的"代表性产品"，方便看板汇总
    const firstInfo = articles.find((a) => a.productInfo)?.productInfo;
    const firstSummary = articles.find((a) => a.productSummary)?.productSummary;
    await patchTask(id, {
      articles,
      product_info: firstInfo || null,
      product_summary: firstSummary || null,
      autopilot_message: `产品识别完成（共 ${articles.length} 个）`,
    });
    task = (await readTask(id)) || task;
    articles = task.articles || articles;
  }

  // ========== Stage 2: 每个产品 1 条咪蒙风格选题 ==========
  const needTopics = articles.some(
    (a) => a.productInfo && (!a.topic.angle || a.topic.angle === ""),
  );
  if (needTopics) {
    await patchTask(id, {
      autopilot_stage: "topicing",
      autopilot_message: `正在为 ${articles.length} 个产品生成爆款选题…`,
    });
    await Promise.all(
      articles.map(async (a) => {
        if (!a.productInfo) return;
        if (a.topic.angle) return;
        try {
          const ts = await callTopics(
            a.productInfo,
            a.productSummary || "",
            "single_article",
          );
          if (ts[0]) {
            a.topic = { ...ts[0], id: a.id, style: "article" };
          }
        } catch (err) {
          console.warn(`[runner] weekly topic ${a.id} failed:`, err);
        }
      }),
    );
    await patchTask(id, {
      articles,
      autopilot_message: `选题构思完成`,
    });
    task = (await readTask(id)) || task;
    articles = task.articles || articles;
  }

  // ========== Stage 3: 每个产品 1 篇 ≥1500 字软文 + 自动润色 ==========
  const writable = articles.filter(
    (a) => a.productInfo && a.topic.angle && a.status !== "failed",
  );
  const needWriting = writable.some(
    (a) => a.status !== "done",
  );
  if (needWriting) {
    await patchTask(id, {
      autopilot_stage: "writing",
      autopilot_message: `${writable.length} 篇咪蒙风格软文撰写中…`,
    });
    let writeDone = writable.filter((a) => a.status === "done").length;
    await runWithLimit(writable, 3, async (article) => {
      if (article.status === "done") return;
      if (!article.productInfo) return;
      article.status = "writing";
      await patchTask(id, { articles: [...articles] });

      try {
        const content = await callArticle(
          article.productInfo,
          article.topic,
          article.productSummary || "",
          1500,
        );
        // 自动润色：emoji + 重点标红高亮
        const polished = await callPolish(
          content,
          task.product_images || [],
          "weekly_highlight",
        );
        article.content = polished;
        article.status = "done";
      } catch (err) {
        article.status = "failed";
        article.error = String(err);
        console.warn(`[runner] weekly article ${article.id} failed:`, err);
      }
      writeDone += 1;
      await patchTask(id, {
        articles: [...articles],
        completed_articles: articles.filter((a) => a.status === "done").length,
        autopilot_message: `已完成 ${writeDone} / ${writable.length} 篇 (${
          countWords(article.content)
        } 字)`,
      });
    });
  }

  // ========== Stage 4: 配图（1 封面 + 1 正文）==========
  await patchTask(id, {
    autopilot_stage: "imaging",
    autopilot_message: "正在为每篇文章生成封面 + 正文配图…",
  });
  const successArticles = articles.filter((a) => a.status === "done");
  let imageDone = successArticles.filter(
    (a) => a.assets?.cover && (a.assets?.inline?.length || 0) >= 1,
  ).length;

  await runWithLimit(successArticles, 3, async (article) => {
    if (!article.productInfo) return;
    const hasCover = !!article.assets?.cover;
    const inlineCount = article.assets?.inline?.length || 0;
    if (hasCover && inlineCount >= 1) return;

    article.assets = { ...article.assets, generating: true };
    await patchTask(id, { articles: [...articles] });

    const excerpt = article.content.slice(0, 600);
    let cover = article.assets.cover;
    if (!cover) {
      cover = (await callImage(
        article.topic.title,
        excerpt,
        "cover",
        article.productInfo.name,
      )) || undefined;
    }
    const inlines: ArticleImage[] = [...(article.assets.inline || [])];
    if (inlines.length < 1) {
      const img = await callImage(
        article.topic.title,
        excerpt,
        "inline",
        article.productInfo.name,
        `通用情绪配图`,
      );
      if (img) inlines.push(img);
    }

    article.assets = { cover, inline: inlines, generating: false };
    imageDone += 1;
    await patchTask(id, {
      articles: [...articles],
      autopilot_message: `已完成 ${imageDone} / ${successArticles.length} 篇配图`,
    });
  });

  // ========== Stage 5: 完成 ==========
  const duration = Date.now() - startedMs;
  await patchTask(id, {
    status: "completed",
    autopilot_stage: "done",
    autopilot_phase: "idle",
    autopilot_message: "全流程已完成",
    finished_at: new Date().toISOString(),
    duration_ms: duration,
    completed_articles: articles.filter((a) => a.status === "done").length,
    articles,
  });
  console.log(`[runner] weekly_8 task ${id} completed in ${duration}ms`);
}

// =====================================================================
// B2c 营销课件流水线（b2c_marketing_5）
//   阶段 1：识别产品资料（继承单品 20 条的 extract，但只生成一个合并 ProductInfo）
//   阶段 2：结构化知识库提取（/api/b2c-knowledge → 7 维度 + 总结）
//   阶段 3：5 篇 ≥2000 字课件（按 5 个差异化视角并发生成）
//   阶段 4：合规润色（emoji + 重点高亮 + 医疗术语合规）
// =====================================================================
function renderKnowledgeMarkdown(k: B2cKnowledgeBase & { knowledge_summary?: string }): string {
  const ingredientLines = (k.ingredients || [])
    .map((it) => `- ${it.name}：${it.effect}`)
    .join("\n");
  const list = (arr: string[]) => (arr || []).map((s) => `- ${s}`).join("\n");
  return `## 产品基础信息
${k.base_info || "（待补充）"}

## 核心成分与作用
${ingredientLines || "- 文档未提及"}

## 核心亮点与优势
${list(k.highlights) || "- 文档未提及"}

## 目标需求人群
${list(k.target_audience) || "- 文档未提及"}

## 对应痛点场景
${list(k.pain_points) || "- 文档未提及"}

## 核心功效与解决价值
${list(k.benefits) || "- 文档未提及"}

## 使用方法与注意事项
${list(k.usage_notes) || "- 文档未提及"}

## 知识库总结
${k.knowledge_summary || ""}`.trim();
}

function buildB2cTopic(angle: B2cAngleKey, productName: string): ArticleTopic {
  const def = B2C_ANGLES.find((a) => a.key === angle);
  const label = def?.label || "";
  const hint = def?.hint || "";
  // 给 5 个视角分别生成一个观点式标题底稿；后续 LLM 会基于此自由创作
  const titles: Record<B2cAngleKey, string> = {
    common_pain: `姐妹们这个问题真的太普遍了，今天必须聊聊${productName}`,
    cognitive_misconception: `这件事 90% 的姐妹都做错了，关于${productName}的正确认知`,
    personal_story: `亲测分享：${productName}让我和身边姐妹的真实改变`,
    niche_audience: `这一类姐妹一定要看，${productName}就是为你准备的`,
    long_term_value: `从长期主义聊聊，为什么${productName}值得纳入日常生活`,
  };
  return {
    id: `b2c-${angle}`,
    title: titles[angle],
    angle: label,
    audience: "私域微信群内对生活品质有追求的姐妹",
    hookType: hint || "观点式",
    style: "b2c_marketing",
  } as ArticleTopic;
}

async function runB2cMarketing5(id: string, taskInit: TaskRow): Promise<void> {
  let task = taskInit;
  const startedMs = task.started_at
    ? new Date(task.started_at).getTime()
    : Date.now();

  // ========== Stage 1: 产品识别（合并所有上传文档） ==========
  if (!task.product_info) {
    await patchTask(id, {
      autopilot_stage: "extracting",
      autopilot_phase: "running",
      autopilot_message: "正在识别产品资料…",
    });
    const docs = task.product_docs || [];
    const images = task.product_images || [];
    if (docs.length === 0) {
      throw new Error("b2c_marketing_5 需要至少上传 1 个产品文档");
    }
    const { info, summary } = await callExtract(docs, images);
    await patchTask(id, {
      product_info: info,
      product_summary: summary,
      autopilot_message: "产品资料识别完成",
    });
    task = (await readTask(id)) || task;
  }

  // ========== Stage 2: 结构化知识库提取 ==========
  // 复用 articles 的第一个槽位存放知识库渲染版（不暴露给最终 5 篇课件）
  const knowledgeStored = task.articles?.find((a) => a.id === "b2c-knowledge");
  let knowledgeMarkdown = knowledgeStored?.content || "";

  if (!knowledgeMarkdown) {
    await patchTask(id, {
      autopilot_stage: "topicing",
      autopilot_phase: "running",
      autopilot_message: "正在抽取 7 维度结构化产品知识库…",
    });
    if (!task.product_info) throw new Error("缺少 product_info");
    const knowledge = await callB2cKnowledge(
      task.product_info,
      task.product_summary || "",
      task.product_docs || [],
    );
    knowledgeMarkdown = renderKnowledgeMarkdown(knowledge);
    // 把知识库整理后的 markdown 存进 product_summary，便于 UI 展示和后续课件复用
    await patchTask(id, {
      product_summary: knowledgeMarkdown,
      autopilot_message: "结构化知识库提取完成",
    });
    task = (await readTask(id)) || task;
  }

  // ========== Stage 3: 并发生成 5 篇课件 ==========
  let articles: ArticleDraft[] = task.articles || [];
  const angleKeys = B2C_ANGLES.map((a) => a.key);
  // 初始化 5 个 article 槽位
  const needSeed = articles.length < 5;
  if (needSeed) {
    const productName = task.product_info?.name || "好物";
    articles = angleKeys.map((angle, idx) => {
      const existed = articles.find((a) => a.b2cAngle === angle);
      if (existed) return existed;
      return {
        id: `b2c-${idx + 1}`,
        topic: buildB2cTopic(angle, productName),
        content: "",
        status: "pending",
        assets: { inline: [], generating: false },
        b2cAngle: angle,
        b2cAngleLabel: B2C_ANGLES.find((a) => a.key === angle)?.label,
      } as ArticleDraft;
    });
    await patchTask(id, { articles });
  }

  await patchTask(id, {
    autopilot_stage: "writing",
    autopilot_phase: "running",
    autopilot_message: `正在并发撰写 5 篇 ≥2000 字社群课件…`,
  });

  let writeDone = articles.filter((a) => a.status === "done").length;
  await runWithLimit(articles, 3, async (article) => {
    if (article.status === "done") return;
    if (!task.product_info) return;
    article.status = "writing";
    await patchTask(id, { articles: [...articles] });

    try {
      const content = await callArticle(
        task.product_info,
        article.topic,
        knowledgeMarkdown,
        2000,
      );
      article.content = content;
      article.status = "done";
    } catch (err) {
      article.status = "failed";
      article.error = String(err);
      console.warn(`[runner] b2c article ${article.id} failed:`, err);
    }
    writeDone += 1;
    await patchTask(id, {
      articles: [...articles],
      completed_articles: articles.filter((a) => a.status === "done").length,
      autopilot_message: `已完成 ${writeDone} / 5 篇（${countWords(article.content)} 字）`,
    });
  });

  // ========== Stage 4: 合规润色（emoji + 高亮 + 医疗术语合规） ==========
  await patchTask(id, {
    autopilot_stage: "imaging", // 沿用枚举位置表示"最后一道工序"
    autopilot_phase: "running",
    autopilot_message: "正在做合规润色（emoji 散布 + 严谨性核查）…",
  });
  let polishDone = articles.filter((a) => a.status === "done" && a.finalContent).length;
  await runWithLimit(
    articles.filter((a) => a.status === "done"),
    3,
    async (article) => {
      if (article.finalContent) return;
      const polished = await callPolish(article.content, [], "b2c_compliance");
      article.finalContent = polished;
      polishDone += 1;
      await patchTask(id, {
        articles: [...articles],
        autopilot_message: `已合规润色 ${polishDone} / ${articles.filter((a) => a.status === "done").length} 篇`,
      });
    },
  );

  // ========== Stage 5: 完成 ==========
  const duration = Date.now() - startedMs;
  await patchTask(id, {
    status: "completed",
    autopilot_stage: "done",
    autopilot_phase: "idle",
    autopilot_message: "5 篇社群课件已全部完成",
    finished_at: new Date().toISOString(),
    duration_ms: duration,
    completed_articles: articles.filter((a) => a.status === "done").length,
    articles,
  });
  console.log(`[runner] b2c_marketing_5 task ${id} completed in ${duration}ms`);
}

// =====================================================================
// B2c 私聊话术流水线（b2c_chat_6）
//   阶段 1：识别产品资料（合并文档生成 1 个 ProductInfo）
//   阶段 2：结构化知识库提取（复用 /api/b2c-knowledge）
//   阶段 3：6 条 ≥2000 字私聊话术（6 步框架）
//   阶段 4：合规润色（绝对化用语 / 医疗化表述检测 + 微信风控敏感词规避）
// =====================================================================
import { B2C_CHAT_ANGLES, type B2cChatAngleKey } from "@/lib/types";

function buildB2cChatTopic(
  angle: B2cChatAngleKey,
  productName: string,
): ArticleTopic {
  const def = B2C_CHAT_ANGLES.find((a) => a.key === angle);
  const label = def?.label || "";
  const hint = def?.hint || "";
  const titles: Record<B2cChatAngleKey, string> = {
    pain_point: `【痛点切入】${productName} 私聊种草话术`,
    scenario: `【场景切入】${productName} 私聊种草话术`,
    crowd: `【人群切入】${productName} 私聊种草话术`,
    cognitive: `【认知切入】${productName} 私聊种草话术`,
    story: `【故事切入】${productName} 私聊种草话术`,
    lifestyle: `【理念切入】${productName} 私聊种草话术`,
  };
  return {
    id: `b2c-chat-${angle}`,
    title: titles[angle],
    angle: label,
    audience: "私域微信一对一姐妹",
    hookType: hint || "私聊种草",
    style: "b2c_chat",
  } as ArticleTopic;
}

async function runB2cChat6(id: string, taskInit: TaskRow): Promise<void> {
  let task = taskInit;
  const startedMs = task.started_at
    ? new Date(task.started_at).getTime()
    : Date.now();

  // ========== Stage 1: 产品识别 ==========
  if (!task.product_info) {
    await patchTask(id, {
      autopilot_stage: "extracting",
      autopilot_phase: "running",
      autopilot_message: "正在识别产品资料…",
    });
    const docs = task.product_docs || [];
    const images = task.product_images || [];
    if (docs.length === 0) {
      throw new Error("b2c_chat_6 需要至少上传 1 个产品文档");
    }
    const { info, summary } = await callExtract(docs, images);
    await patchTask(id, {
      product_info: info,
      product_summary: summary,
      autopilot_message: "产品资料识别完成",
    });
    task = (await readTask(id)) || task;
  }

  // ========== Stage 2: 结构化知识库提取 ==========
  let knowledgeMarkdown = "";
  // 若 product_summary 已经是知识库渲染版（包含「产品基础信息」标题），直接复用
  if (task.product_summary && task.product_summary.includes("## 产品基础信息")) {
    knowledgeMarkdown = task.product_summary;
  } else {
    await patchTask(id, {
      autopilot_stage: "topicing",
      autopilot_phase: "running",
      autopilot_message: "正在抽取 7 维度结构化产品知识库…",
    });
    if (!task.product_info) throw new Error("缺少 product_info");
    const knowledge = await callB2cKnowledge(
      task.product_info,
      task.product_summary || "",
      task.product_docs || [],
    );
    knowledgeMarkdown = renderKnowledgeMarkdown(knowledge);
    await patchTask(id, {
      product_summary: knowledgeMarkdown,
      autopilot_message: "结构化知识库提取完成",
    });
    task = (await readTask(id)) || task;
  }

  // ========== Stage 3: 并发生成 6 条话术（每条 ≥2000 字） ==========
  let articles: ArticleDraft[] = task.articles || [];
  const angleKeys = B2C_CHAT_ANGLES.map((a) => a.key);
  const needSeed = articles.length < 6;
  if (needSeed) {
    const productName = task.product_info?.name || "好物";
    articles = angleKeys.map((angle, idx) => {
      const existed = articles.find((a) => a.b2cChatAngle === angle);
      if (existed) return existed;
      const def = B2C_CHAT_ANGLES.find((a) => a.key === angle);
      return {
        id: `b2c-chat-${idx + 1}`,
        topic: buildB2cChatTopic(angle, productName),
        content: "",
        status: "pending",
        assets: { inline: [], generating: false },
        b2cChatAngle: angle,
        b2cChatAngleLabel: def?.label,
      } as ArticleDraft;
    });
    await patchTask(id, { articles });
  }

  await patchTask(id, {
    autopilot_stage: "writing",
    autopilot_phase: "running",
    autopilot_message: `正在并发撰写 6 条私聊群发话术（每条 ≥2000 字）…`,
  });

  let writeDone = articles.filter((a) => a.status === "done").length;
  await runWithLimit(articles, 3, async (article) => {
    if (article.status === "done") return;
    if (!task.product_info) return;
    article.status = "writing";
    await patchTask(id, { articles: [...articles] });

    try {
      const content = await callArticle(
        task.product_info,
        article.topic,
        knowledgeMarkdown,
        2000, // 目标 ≥2000 字
      );
      article.content = content;
      article.status = "done";
    } catch (err) {
      article.status = "failed";
      article.error = String(err);
      console.warn(`[runner] b2c chat ${article.id} failed:`, err);
    }
    writeDone += 1;
    await patchTask(id, {
      articles: [...articles],
      completed_articles: articles.filter((a) => a.status === "done").length,
      autopilot_message: `已完成 ${writeDone} / 6 条（${countWords(article.content)} 字）`,
    });
  });

  // ========== Stage 4: 合规润色 ==========
  await patchTask(id, {
    autopilot_stage: "imaging",
    autopilot_phase: "running",
    autopilot_message: "正在做合规润色（绝对化用语 / 医疗化表述 / 风控敏感词检测）…",
  });
  let polishDone = articles.filter((a) => a.status === "done" && a.finalContent).length;
  await runWithLimit(
    articles.filter((a) => a.status === "done"),
    3,
    async (article) => {
      if (article.finalContent) return;
      const polished = await callPolish(article.content, [], "b2c_chat_compliance");
      article.finalContent = polished;
      polishDone += 1;
      await patchTask(id, {
        articles: [...articles],
        autopilot_message: `已合规润色 ${polishDone} / ${articles.filter((a) => a.status === "done").length} 条`,
      });
    },
  );

  // ========== Stage 5: 完成 ==========
  const duration = Date.now() - startedMs;
  await patchTask(id, {
    status: "completed",
    autopilot_stage: "done",
    autopilot_phase: "idle",
    autopilot_message: "6 条私聊话术已全部完成",
    finished_at: new Date().toISOString(),
    duration_ms: duration,
    completed_articles: articles.filter((a) => a.status === "done").length,
    articles,
  });
  console.log(`[runner] b2c_chat_6 task ${id} completed in ${duration}ms`);
}

export function startTaskRunner(taskId: string): void {
  if (activeRunners.has(taskId)) {
    console.log(`[runner] task ${taskId} already running, skip`);
    return;
  }
  activeRunners.add(taskId);
  setImmediate(async () => {
    try {
      await runTask(taskId);
    } catch (err) {
      console.error(`[runner] task ${taskId} failed:`, err);
      await patchTask(taskId, {
        status: "failed",
        autopilot_phase: "error",
        autopilot_message: String(err),
        finished_at: new Date().toISOString(),
      });
    } finally {
      activeRunners.delete(taskId);
    }
  });
}

/**
 * 进程启动时（或定时巡检）扫描 running 任务，重新接管。
 * dev 模式 hot reload 时也会触发，但 activeRunners 集合保证不会重复跑。
 */
export async function resumeOrphanTasks(): Promise<void> {
  try {
    const resp = await fetch(`${SELF_BASE}/api/tasks?status=running`);
    if (!resp.ok) return;
    const data = await resp.json();
    const tasks: TaskRow[] = data.tasks || [];
    for (const task of tasks) {
      if (activeRunners.has(task.id)) continue;
      console.log(`[runner] resuming task ${task.id}`);
      startTaskRunner(task.id);
    }
  } catch (err) {
    console.warn("[runner] resume orphan tasks failed:", err);
  }
}

/** 单进程模式：进程启动时跑一次接管，并定时巡检 */
let hasBootstrapped = false;
export function bootstrap(): void {
  if (hasBootstrapped) return;
  hasBootstrapped = true;
  // 延迟 5s 让 next dev 初始化完毕再接管
  setTimeout(() => {
    void resumeOrphanTasks();
  }, 5000);
  // 每 30s 巡检一次（兜底，防止某次 patch 失败、进程卡死）
  setInterval(() => {
    void resumeOrphanTasks();
  }, 30000);
}
