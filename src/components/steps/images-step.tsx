"use client";

import { useMemo, useState } from "react";
import { ArticleDraft, ArticleImage } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { StepShell } from "@/components/step-shell";
import { generateImage } from "@/lib/services";
import { toast } from "sonner";
import { CheckCircle2, ImagePlus, Loader2, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";

interface Props {
  drafts: ArticleDraft[];
  productName: string;
  activeId: string | null;
  onSelect: (id: string) => void;
  onUpdateAssets: (
    articleId: string,
    next: ArticleDraft["assets"],
  ) => void;
}

export function ImagesStep({
  drafts,
  productName,
  activeId,
  onSelect,
  onUpdateAssets,
}: Props) {
  const active = useMemo(
    () => drafts.find((d) => d.id === (activeId || drafts[0]?.id)) || null,
    [drafts, activeId],
  );

  const [busy, setBusy] = useState(false);

  if (!active) {
    return (
      <StepShell title="配图制作" description="生成微信公众号封面与正文配图。">
        <div className="yz-card border border-dashed border-[var(--border)] rounded-xl p-12 text-center text-[var(--text-soft)] text-sm">
          软文撰写完成后会自动生成配图
        </div>
      </StepShell>
    );
  }

  const generateForArticle = async (target: ArticleDraft) => {
    setBusy(true);
    try {
      onUpdateAssets(target.id, { ...target.assets, generating: true });
      const excerpt = target.content.slice(0, 600);

      const cover = await generateImage({
        type: "cover",
        productName,
        topicTitle: target.topic.title,
        articleExcerpt: excerpt,
      });

      const inlineHints = [
        "使用场景特写",
        "产品细节质感",
        "情绪氛围画面",
      ];
      const inlines: ArticleImage[] = [];
      for (const hint of inlineHints) {
        const r = await generateImage({
          type: "inline",
          productName,
          topicTitle: target.topic.title,
          articleExcerpt: excerpt,
          hint,
        });
        inlines.push({
          url: r.url,
          prompt: r.prompt,
          width: r.width,
          height: r.height,
        });
      }

      onUpdateAssets(target.id, {
        cover: {
          url: cover.url,
          prompt: cover.prompt,
          width: cover.width,
          height: cover.height,
        },
        inline: inlines,
        generating: false,
      });
      toast.success("配图已生成（封面 + 3 张正文）");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "配图失败";
      toast.error(msg);
      onUpdateAssets(target.id, { ...target.assets, generating: false });
    } finally {
      setBusy(false);
    }
  };

  const regenInline = async (target: ArticleDraft, idx: number) => {
    setBusy(true);
    try {
      const r = await generateImage({
        type: "inline",
        productName,
        topicTitle: target.topic.title,
        articleExcerpt: target.content.slice(0, 600),
        hint: `第 ${idx + 1} 张正文配图，换一个画面角度`,
      });
      const newInline = [...target.assets.inline];
      newInline[idx] = {
        url: r.url,
        prompt: r.prompt,
        width: r.width,
        height: r.height,
      };
      onUpdateAssets(target.id, { ...target.assets, inline: newInline });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "重生失败";
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  const totalDone = drafts.filter(
    (d) => d.assets.cover && d.assets.inline.length >= 3,
  ).length;

  return (
    <StepShell
      title="配图制作"
      description={`微信公众号规格：封面 2.35:1，正文 1:1。已完成 ${totalDone} / ${drafts.length} 篇配图。`}
    >
      <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-5">
        {/* 左：篇目列表 */}
        <ScrollArea className="h-[560px] pr-2">
          <div className="space-y-2">
            {drafts.map((d, idx) => (
              <button
                key={d.id}
                onClick={() => onSelect(d.id)}
                className={cn(
                  "w-full text-left yz-card p-3 rounded-lg border transition-all",
                  active.id === d.id
                    ? "border-[var(--text)] shadow-md"
                    : "border-[var(--border)] hover:border-[var(--text)]/40",
                )}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-mono text-[var(--text-soft)]">
                    #{String(idx + 1).padStart(2, "0")} · {d.topic.style === "review" ? "测评" : "软文"}
                  </span>
                  {d.assets.cover && d.assets.inline.length >= 3 ? (
                    <CheckCircle2 className="size-3.5 text-[var(--text)]" />
                  ) : d.assets.generating ? (
                    <Loader2 className="size-3.5 animate-spin text-[var(--brand)]" />
                  ) : null}
                </div>
                <h5 className="font-serif text-[12px] leading-snug text-[var(--text)] line-clamp-2">
                  {d.topic.title}
                </h5>
              </button>
            ))}
          </div>
        </ScrollArea>

        {/* 右：配图详情 */}
        <Card className="yz-card p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-serif text-[16px] text-[var(--text)]">
              {active.topic.title}
            </h3>
            <Button
              variant="outline"
              size="sm"
              disabled={busy || active.status !== "done"}
              onClick={() => generateForArticle(active)}
            >
              {active.assets.cover ? (
                <>
                  <RefreshCw className="size-3.5" />
                  重新生成全部配图
                </>
              ) : (
                <>
                  <ImagePlus className="size-3.5" />
                  生成配图
                </>
              )}
            </Button>
          </div>

          {active.assets.cover ? (
            <div className="space-y-5">
              <ImageBlock
                title="公众号封面图 · 2.35:1"
                badge="封面"
                images={[active.assets.cover]}
              />
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-xs uppercase tracking-wider text-[var(--brand)]">
                    正文配图 · {active.assets.inline.length} 张
                  </h4>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {active.assets.inline.map((img, i) => (
                    <div
                      key={img.url}
                      className="relative group rounded-md overflow-hidden bg-[var(--surface-soft)] aspect-square"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={img.url}
                        alt={`正文配图 ${i + 1}`}
                        className="w-full h-full object-cover"
                      />
                      <button
                        onClick={() => regenInline(active, i)}
                        disabled={busy}
                        className="absolute bottom-1 right-1 bg-[var(--text)]/85 text-[var(--surface)] rounded-full p-1.5 opacity-0 group-hover:opacity-100 transition-opacity disabled:opacity-30"
                      >
                        <RefreshCw className="size-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : active.assets.generating ? (
            <div className="flex flex-col items-center justify-center py-12 gap-2 text-[var(--text-soft)]">
              <Loader2 className="size-6 animate-spin text-[var(--brand)]" />
              <p className="text-sm">正在生成配图...</p>
            </div>
          ) : (
            <div className="yz-card border border-dashed border-[var(--border)] rounded-xl p-12 text-center text-[var(--text-soft)] text-sm">
              点击右上角「生成配图」开始
            </div>
          )}
        </Card>
      </div>
    </StepShell>
  );
}

function ImageBlock({
  title,
  badge,
  images,
}: {
  title: string;
  badge: string;
  images: ArticleImage[];
}) {
  return (
    <div>
      <div className="flex items-center gap-2 mb-2">
        <Badge variant="outline" className="text-[10px]">
          {badge}
        </Badge>
        <h4 className="text-xs uppercase tracking-wider text-[var(--brand)]">
          {title}
        </h4>
      </div>
      {images.map((img) => (
        <div
          key={img.url}
          className="rounded-lg overflow-hidden bg-[var(--surface-soft)]"
          style={{
            aspectRatio: img.width && img.height ? `${img.width}/${img.height}` : undefined,
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={img.url} alt={badge} className="w-full h-full object-cover" />
        </div>
      ))}
    </div>
  );
}
