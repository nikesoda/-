"use client";

import { useEffect, useMemo, useState } from "react";
import { ArticleDraft, ArticleStatus } from "@/lib/types";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { StepShell } from "@/components/step-shell";
import { renderMarkdown } from "@/lib/markdown";
import { CheckCircle2, Loader2, AlertCircle, FileEdit, Pause } from "lucide-react";
import { cn } from "@/lib/utils";

interface Props {
  drafts: ArticleDraft[];
  /** 当前选中预览的文章 id；若为 null 则默认第一条 */
  activeId: string | null;
  onSelect: (id: string) => void;
}

export function ArticleStep({ drafts, activeId, onSelect }: Props) {
  const [internalActive, setInternalActive] = useState<string | null>(activeId);

  useEffect(() => {
    setInternalActive(activeId);
  }, [activeId]);

  const active = useMemo(() => {
    const id = internalActive || activeId;
    return drafts.find((d) => d.id === id) || drafts[0] || null;
  }, [drafts, internalActive, activeId]);

  const stats = useMemo(() => {
    const counters = { pending: 0, writing: 0, done: 0, failed: 0 };
    for (const d of drafts) counters[d.status]++;
    return counters;
  }, [drafts]);

  return (
    <StepShell
      title="软文撰写"
      description={`20 篇软文并发生成中。已完成 ${stats.done} / ${drafts.length}，撰写中 ${stats.writing}，等待 ${stats.pending}${stats.failed ? `，失败 ${stats.failed}` : ""}。`}
    >
      {drafts.length === 0 ? (
        <div className="yz-card border border-dashed border-[var(--border)] rounded-xl p-12 text-center text-[var(--text-soft)] text-sm">
          选题完成后将自动开始撰写
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[420px_1fr] gap-5">
          {/* 左：BRIEF 卡片网格 */}
          <ScrollArea className="h-[520px] pr-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-2.5">
              {drafts.map((d, idx) => (
                <BriefCard
                  key={d.id}
                  draft={d}
                  index={idx}
                  active={active?.id === d.id}
                  onClick={() => {
                    setInternalActive(d.id);
                    onSelect(d.id);
                  }}
                />
              ))}
            </div>
          </ScrollArea>

          {/* 右：当前预览 */}
          <Card className="yz-card p-5 paper-grain">
            {active ? (
              <div>
                <div className="flex items-center justify-between mb-3">
                  <Badge
                    variant="outline"
                    className={cn(
                      "text-[11px]",
                      active.topic.style === "review"
                        ? "border-[var(--brand)] text-[var(--brand)]"
                        : "border-[var(--rose)] text-[var(--rose)]",
                    )}
                  >
                    {active.topic.style === "review" ? "产品测评" : "软文风格"}
                  </Badge>
                  <StatusPill status={active.status} />
                </div>
                <h3 className="font-serif text-[18px] leading-snug text-[var(--text)] mb-1">
                  {active.topic.title}
                </h3>
                <p className="text-xs text-[var(--text-soft)] mb-4">
                  {active.topic.angle} · 受众：{active.topic.audience}
                </p>

                <ScrollArea className="h-[400px] pr-3">
                  {active.content ? (
                    <article
                      className="prose-yj"
                      dangerouslySetInnerHTML={{
                        __html: renderMarkdown(active.content),
                      }}
                    />
                  ) : active.status === "writing" ? (
                    <div className="flex items-center gap-2 text-[var(--text-soft)] text-sm">
                      <Loader2 className="size-4 animate-spin" />
                      正在撰写...
                    </div>
                  ) : active.status === "failed" ? (
                    <div className="text-[var(--rose)] text-sm">
                      撰写失败：{active.error || "未知错误"}
                    </div>
                  ) : (
                    <div className="text-[var(--text-soft)] text-sm">
                      排队中
                    </div>
                  )}
                </ScrollArea>
              </div>
            ) : (
              <div className="text-[var(--text-soft)] text-sm">
                点击左侧任一 BRIEF 卡片查看正文
              </div>
            )}
          </Card>
        </div>
      )}
    </StepShell>
  );
}

function BriefCard({
  draft,
  index,
  active,
  onClick,
}: {
  draft: ArticleDraft;
  index: number;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "text-left yz-card p-3 rounded-lg border transition-all",
        active
          ? "border-[var(--text)] shadow-md ring-1 ring-[var(--text)]"
          : "border-[var(--border)] hover:border-[var(--text)]/40",
      )}
    >
      <div className="flex items-center justify-between mb-1.5">
        <div className="flex items-center gap-1.5">
          <span
            className={cn(
              "text-[10px] font-mono px-1.5 py-0.5 rounded",
              draft.topic.style === "review"
                ? "bg-[var(--brand)]/15 text-[var(--brand)]"
                : "bg-[var(--rose)]/15 text-[var(--rose)]",
            )}
          >
            #{String(index + 1).padStart(2, "0")}
          </span>
          <span className="text-[10px] text-[var(--text-soft)]">
            {draft.topic.hookType}
          </span>
        </div>
        <StatusIcon status={draft.status} />
      </div>
      <h5 className="font-serif text-[13px] leading-snug text-[var(--text)] line-clamp-2">
        {draft.topic.title}
      </h5>
    </button>
  );
}

function StatusIcon({ status }: { status: ArticleStatus }) {
  if (status === "writing")
    return (
      <Loader2 className="size-3.5 text-[var(--brand)] animate-spin" />
    );
  if (status === "done")
    return <CheckCircle2 className="size-3.5 text-[var(--text)]" />;
  if (status === "failed")
    return <AlertCircle className="size-3.5 text-[var(--rose)]" />;
  return <Pause className="size-3.5 text-[var(--text-soft)]" />;
}

function StatusPill({ status }: { status: ArticleStatus }) {
  const map: Record<
    ArticleStatus,
    { label: string; cls: string; icon: typeof Loader2 }
  > = {
    pending: {
      label: "排队中",
      cls: "bg-[var(--surface-soft)] text-[var(--text-soft)]",
      icon: Pause,
    },
    writing: {
      label: "撰写中",
      cls: "bg-[var(--brand)]/15 text-[var(--brand)]",
      icon: FileEdit,
    },
    done: {
      label: "已完成",
      cls: "bg-[var(--text)]/10 text-[var(--text)]",
      icon: CheckCircle2,
    },
    failed: {
      label: "失败",
      cls: "bg-[var(--rose)]/15 text-[var(--rose)]",
      icon: AlertCircle,
    },
  };
  const m = map[status];
  const Icon = m.icon;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full font-medium",
        m.cls,
      )}
    >
      <Icon className="size-3" />
      {m.label}
    </span>
  );
}
