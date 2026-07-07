import {
  ArticleImage,
  ArticleTopic,
  ProductImage,
  ProductInfo,
  ProductProfile,
  UploadedDoc,
  WX_COVER_SIZE,
  WX_INLINE_SIZE,
} from "@/lib/types";

// =====================================================================
// 1. 文件上传 — 通过 /api/upload 拿到对象存储 URL
// =====================================================================
export async function uploadFile(
  file: File,
  category: "doc" | "image",
): Promise<{ url: string; name: string; size: number }> {
  const fd = new FormData();
  fd.append("file", file);
  fd.append("category", category);
  const resp = await fetch("/api/upload", { method: "POST", body: fd });
  const data = await resp.json();
  if (!resp.ok || !data.success) {
    throw new Error(data?.error || `${file.name} 上传失败`);
  }
  return { url: data.url as string, name: file.name, size: file.size };
}

// =====================================================================
// 2. 提取产品档案
// =====================================================================
export interface ExtractResponse {
  info: ProductInfo;
  summary: string;
}

export async function fetchProductProfile(opts: {
  docs: UploadedDoc[];
  images: ProductImage[];
  /** 用户手动覆盖的字段（用于「更新资料」） */
  overrides?: Partial<ProductInfo>;
  signal?: AbortSignal;
}): Promise<ProductProfile> {
  const { docs, images, overrides, signal } = opts;
  const resp = await fetch("/api/extract", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ docs, images, overrides }),
    signal,
  });
  const data = await resp.json();
  if (!resp.ok || !data.success) {
    throw new Error(data?.error || "产品资料识别失败");
  }
  return {
    info: data.info as ProductInfo,
    summary: (data.summary as string) || "",
    images,
    sourceDocs: docs,
  };
}

// =====================================================================
// 3. 选题
// =====================================================================
export interface TopicResponse {
  articleTopics: ArticleTopic[];
  reviewTopics: ArticleTopic[];
}

export async function fetchTopics(
  product: ProductInfo,
  summary: string,
  signal?: AbortSignal,
): Promise<TopicResponse> {
  const resp = await fetch("/api/topics", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ product, summary }),
    signal,
  });
  const data = await resp.json();
  if (!resp.ok || !data.success) {
    throw new Error(data?.error || "选题生成失败");
  }
  const stamp = (arr: unknown[], style: "article" | "review"): ArticleTopic[] =>
    (arr as ArticleTopic[]).map((t, idx) => ({
      ...t,
      style,
      id: `${style}-${Date.now()}-${idx}`,
    }));
  return {
    articleTopics: stamp(data.articleTopics || [], "article"),
    reviewTopics: stamp(data.reviewTopics || [], "review"),
  };
}

// =====================================================================
// 4. 软文流式生成
// =====================================================================
export async function streamArticle(opts: {
  product: ProductInfo;
  topic: ArticleTopic;
  summary: string;
  onChunk: (acc: string) => void;
  signal?: AbortSignal;
}): Promise<string> {
  const { product, topic, summary, onChunk, signal } = opts;
  const resp = await fetch("/api/article", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ product, topic, summary }),
    signal,
  });
  if (!resp.ok || !resp.body) {
    const txt = await resp.text().catch(() => "");
    throw new Error(txt || "软文生成失败");
  }
  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let acc = "";
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    acc += decoder.decode(value, { stream: true });
    onChunk(acc);
  }
  acc += decoder.decode();
  onChunk(acc);
  return acc;
}

// =====================================================================
// 5. 配图（按公众号规格）
// =====================================================================
export interface ImageGenResult {
  url: string;
  prompt: string;
  width: number;
  height: number;
}

export async function generateImage(opts: {
  type: "cover" | "inline";
  productName: string;
  topicTitle?: string;
  articleExcerpt?: string;
  hint?: string;
  signal?: AbortSignal;
}): Promise<ImageGenResult> {
  const { type, productName, topicTitle, articleExcerpt, hint, signal } = opts;
  const resp = await fetch("/api/image", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      type,
      productName,
      topicTitle,
      articleExcerpt,
      hint,
    }),
    signal,
  });
  const data = await resp.json();
  if (!resp.ok || !data.success) {
    throw new Error(data?.error || "图片生成失败");
  }
  const size = type === "cover" ? WX_COVER_SIZE : WX_INLINE_SIZE;
  return {
    url: data.url,
    prompt: data.prompt,
    width: data.width || size.width,
    height: data.height || size.height,
  };
}

// =====================================================================
// 6. 终稿润色（emoji 散布 + 产品图穿插）
// =====================================================================
export async function polishArticle(opts: {
  content: string;
  productImages: ProductImage[];
  inlineImages: ArticleImage[];
  signal?: AbortSignal;
}): Promise<string> {
  const { content, productImages, inlineImages, signal } = opts;
  const resp = await fetch("/api/polish", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content, productImages, inlineImages }),
    signal,
  });
  const data = await resp.json();
  if (!resp.ok || !data.success) {
    throw new Error(data?.error || "终稿润色失败");
  }
  return data.content as string;
}
