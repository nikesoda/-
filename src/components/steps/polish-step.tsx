"use client";

import { useEffect, useMemo, useState } from "react";
import { ArticleDraft, ProductImage } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StepShell } from "@/components/step-shell";
import { renderMarkdown } from "@/lib/markdown";
import { polishArticle } from "@/lib/services";
import { toast } from "sonner";
import {
  Copy,
  Download,
  Eraser,
  Loader2,
  Sparkles,
  Wand2,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface Props {
  drafts: ArticleDraft[];
  productImages: ProductImage[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onUpdateFinal: (articleId: string, finalContent: string) => void;
}

const EMOJI_BANKS: Record<string, string[]> = {
  情绪共鸣: ["💭", "✨", "🌙", "☁️", "💔", "😮‍💨", "🥺"],
  好物种草: ["🛍️", "🎁", "💝", "📦", "✨", "🪄", "🌟"],
  日常生活: ["☕", "🌿", "📓", "🕯️", "🍃", "🛋️", "🌅"],
  成就彩蛋: ["🎉", "💯", "🔥", "🚀", "👏", "🥂", "💖"],
};

export function PolishStep({
  drafts,
  productImages,
  activeId,
  onSelect,
  onUpdateFinal,
}: Props) {
  const active = useMemo(
    () => drafts.find((d) => d.id === (activeId || drafts[0]?.id)) || null,
    [drafts, activeId],
  );

  const [editing, setEditing] = useState("");
  const [polishing, setPolishing] = useState(false);

  // 切换文章时同步编辑文本
  useEffect(() => {
    if (active) {
      setEditing(active.finalContent || active.content);
    }
  }, [active?.id, active?.finalContent, active?.content]);

  if (!active) {
    return (
      <StepShell title="终稿润色" description="选择一篇文章进行润色与导出。">
        <div className="yz-card border border-dashed border-[var(--border)] rounded-xl p-12 text-center text-[var(--text-soft)] text-sm">
          完成软文撰写后即可润色
        </div>
      </StepShell>
    );
  }

  const handleAIPolish = async () => {
    if (!active.content) return;
    setPolishing(true);
    try {
      const polished = await polishArticle({
        content: active.content,
        productImages,
        inlineImages: active.assets.inline,
      });
      setEditing(polished);
      onUpdateFinal(active.id, polished);
      toast.success("已 AI 润色（emoji + 产品图智能穿插）");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "润色失败";
      toast.error(msg);
    } finally {
      setPolishing(false);
    }
  };

  const insertEmoji = (theme: string) => {
    const bank = EMOJI_BANKS[theme] || [];
    if (!bank.length) return;
    let next = editing;
    const lines = next.split("\n");
    let used = 0;
    const max = 6;
    for (let i = 0; i < lines.length && used < max; i++) {
      const ln = lines[i];
      // 二级标题且未带 emoji
      if (/^##\s/.test(ln) && !/^##\s+\p{Extended_Pictographic}/u.test(ln)) {
        const emoji = bank[(used + i) % bank.length];
        lines[i] = ln.replace(/^##\s+/, `## ${emoji} `);
        used++;
      }
    }
    next = lines.join("\n");
    setEditing(next);
    onUpdateFinal(active.id, next);
  };

  const clearEmoji = () => {
    const next = editing.replace(/\p{Extended_Pictographic}\s?/gu, "");
    setEditing(next);
    onUpdateFinal(active.id, next);
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(editing);
    toast.success("已复制到剪贴板");
  };

  const handleDownload = () => {
    const safe = active.topic.title.replace(/[\\/:*?"<>|]/g, "_") || "article";
    const blob = new Blob([editing], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${safe}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const wordCount = editing.replace(/\s/g, "").length;
  const finalDoneCount = drafts.filter((d) => d.finalContent).length;

  const activeIdx = drafts.findIndex((d) => d.id === active.id);
  const prevId = activeIdx > 0 ? drafts[activeIdx - 1].id : null;
  const nextId =
    activeIdx >= 0 && activeIdx < drafts.length - 1
      ? drafts[activeIdx + 1].id
      : null;

  return (
    <StepShell
      title="终稿润色"
      description={`已润色 ${finalDoneCount} / ${drafts.length} 篇 · 点击上方标题切换、AI 一键润色、emoji 散布、产品图自动穿插。`}
    >
      {/* 顶部：所有文章标题列表（横向滚动） */}
      <div className="yz-card p-3 mb-5">
        <div className="flex items-center justify-between mb-2 px-2">
          <span className="text-[11px] uppercase tracking-[0.18em] text-text-muted font-semibold">
            ALL ARTICLES · {drafts.length}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={!prevId}
              onClick={() => prevId && onSelect(prevId)}
              className="w-7 h-7 rounded-md hover:bg-surface-soft disabled:opacity-30 flex items-center justify-center text-text-soft"
              aria-label="上一篇"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={!nextId}
              onClick={() => nextId && onSelect(nextId)}
              className="w-7 h-7 rounded-md hover:bg-surface-soft disabled:opacity-30 flex items-center justify-center text-text-soft"
              aria-label="下一篇"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className="overflow-x-auto pb-2">
          <div className="flex gap-2 min-w-max px-1">
            {drafts.map((d, idx) => {
              const isActive = d.id === active.id;
              const polished = !!d.finalContent;
              const isReview = d.topic.style === "review";
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => onSelect(d.id)}
                  className={cn(
                    "min-w-[200px] max-w-[240px] text-left rounded-lg border px-3 py-2 transition-all",
                    isActive
                      ? "border-brand bg-brand-soft shadow-sm"
                      : "border-border bg-surface hover:border-brand/40",
                  )}
                >
                  <div className="flex items-center justify-between mb-1.5 gap-2">
                    <span className="text-[10px] font-mono text-text-muted">
                      #{String(idx + 1).padStart(2, "0")}
                    </span>
                    <div className="flex items-center gap-1">
                      <span
                        className={cn(
                          "yz-badge !px-1.5",
                          isReview ? "yz-badge-cyan" : "yz-badge-violet",
                        )}
                      >
                        {isReview ? "测评" : "软文"}
                      </span>
                      {polished && (
                        <span className="yz-badge yz-badge-success !px-1.5">
                          <Sparkles className="w-2.5 h-2.5" />
                        </span>
                      )}
                    </div>
                  </div>
                  <h5
                    className={cn(
                      "text-[12.5px] leading-snug font-medium line-clamp-2",
                      isActive ? "text-brand" : "text-text",
                    )}
                  >
                    {d.topic.title}
                  </h5>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 主预览区 */}
      <div className="yz-card p-5 lg:p-6">
        {/* 当前篇 meta */}
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4 pb-4 border-b border-border">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 mb-2">
              <span
                className={cn(
                  "yz-badge",
                  active.topic.style === "review"
                    ? "yz-badge-cyan"
                    : "yz-badge-violet",
                )}
              >
                {active.topic.style === "review" ? "产品测评" : "软文风格"}
              </span>
              <span className="yz-badge yz-badge-warn">
                {active.topic.hookType}
              </span>
              <Badge variant="outline" className="text-[10px] font-mono">
                #{String(activeIdx + 1).padStart(2, "0")} / {drafts.length}
              </Badge>
            </div>
            <h3 className="text-[20px] font-bold text-text leading-tight">
              {active.topic.title}
            </h3>
            <p className="text-[12px] text-text-muted mt-1">
              {active.topic.angle} · 受众：{active.topic.audience}
            </p>
          </div>
        </div>

        {/* 工具条 */}
        <div className="flex flex-wrap items-center gap-2 mb-4">
          <Button
            size="sm"
            onClick={handleAIPolish}
            disabled={polishing || !active.content}
            className="bg-brand hover:bg-brand/90 text-white"
          >
            {polishing ? (
              <>
                <Loader2 className="size-3.5 animate-spin" />
                润色中
              </>
            ) : (
              <>
                <Wand2 className="size-3.5" />
                AI 一键润色
              </>
            )}
          </Button>
          {Object.keys(EMOJI_BANKS).map((k) => (
            <Button
              key={k}
              variant="outline"
              size="sm"
              onClick={() => insertEmoji(k)}
              className="h-8 text-[11px]"
            >
              + {k}
            </Button>
          ))}
          <Button
            variant="ghost"
            size="sm"
            onClick={clearEmoji}
            className="h-8 text-[11px] text-text-soft"
          >
            <Eraser className="size-3.5" />
            清空
          </Button>
          <div className="flex-1" />
          <Badge variant="secondary" className="text-[11px]">
            {wordCount} 字 · {active.assets.inline.length} 配图
          </Badge>
          <Button variant="outline" size="sm" onClick={handleCopy}>
            <Copy className="size-3.5" />
            复制
          </Button>
          <Button variant="outline" size="sm" onClick={handleDownload}>
            <Download className="size-3.5" />
            下载 MD
          </Button>
        </div>

        {/* 双视图 */}
        <Tabs defaultValue="preview">
          <TabsList className="bg-surface-soft mb-3">
            <TabsTrigger value="preview">预览</TabsTrigger>
            <TabsTrigger value="edit">编辑</TabsTrigger>
          </TabsList>
          <TabsContent value="preview">
            <div className="rounded-xl bg-surface border border-border-soft p-6 lg:p-8 min-h-[640px]">
              {active.assets.cover && (
                <div className="mb-6 rounded-lg overflow-hidden bg-surface-soft">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={active.assets.cover.url}
                    alt="封面"
                    className="w-full h-auto"
                  />
                </div>
              )}
              <article
                className="prose-yj max-w-none"
                dangerouslySetInnerHTML={{
                  __html: renderMarkdown(editing),
                }}
              />
            </div>
          </TabsContent>
          <TabsContent value="edit">
            <Textarea
              value={editing}
              onChange={(e) => {
                setEditing(e.target.value);
                onUpdateFinal(active.id, e.target.value);
              }}
              rows={28}
              className="min-h-[640px] bg-surface border-border leading-[1.85] font-mono text-[13.5px]"
            />
          </TabsContent>
        </Tabs>
      </div>
    </StepShell>
  );
}
