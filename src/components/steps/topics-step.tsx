"use client";

import { ArticleTopic } from "@/lib/types";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StepShell } from "@/components/step-shell";
import { Sparkles } from "lucide-react";

interface Props {
  articleTopics: ArticleTopic[];
  reviewTopics: ArticleTopic[];
  generating: boolean;
}

export function TopicsStep({ articleTopics, reviewTopics, generating }: Props) {
  const total = articleTopics.length + reviewTopics.length;
  return (
    <StepShell
      title="选题构思"
      description="AI 自动产出 20 条选题（10 软文 + 10 测评），全部进入下一步软文撰写。"
    >
      {generating && total === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3 text-[var(--text-soft)]">
          <Sparkles className="size-8 text-[var(--brand)] animate-pulse" />
          <p className="text-sm">AI 正在撰写 20 条爆款选题...</p>
        </div>
      ) : total === 0 ? (
        <div className="yz-card border border-dashed border-[var(--border)] rounded-xl p-12 text-center text-[var(--text-soft)] text-sm">
          上传产品资料后将自动生成选题
        </div>
      ) : (
        <Tabs defaultValue="article" className="w-full">
          <TabsList className="bg-[var(--surface-soft)] mb-4">
            <TabsTrigger value="article">
              软文风格 · {articleTopics.length} 条
            </TabsTrigger>
            <TabsTrigger value="review">
              产品测评 · {reviewTopics.length} 条
            </TabsTrigger>
          </TabsList>
          <TabsContent value="article">
            <TopicGrid topics={articleTopics} accent="rouge" />
          </TabsContent>
          <TabsContent value="review">
            <TopicGrid topics={reviewTopics} accent="amber" />
          </TabsContent>
        </Tabs>
      )}
    </StepShell>
  );
}

function TopicGrid({
  topics,
  accent,
}: {
  topics: ArticleTopic[];
  accent: "rouge" | "amber";
}) {
  if (topics.length === 0) return null;
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
      {topics.map((t, idx) => (
        <Card
          key={t.id}
          className="yz-card p-4 hover:shadow-sm transition-all"
        >
          <div className="flex items-start gap-3">
            <span
              className={`shrink-0 size-6 rounded-full flex items-center justify-center text-[11px] font-semibold text-[var(--surface)] ${
                accent === "rouge"
                  ? "bg-[var(--rose)]"
                  : "bg-[var(--brand)]"
              }`}
            >
              {idx + 1}
            </span>
            <div className="flex-1 min-w-0">
              <h4 className="font-serif text-[15px] leading-snug text-[var(--text)] mb-2">
                {t.title}
              </h4>
              <p className="text-xs text-[var(--text-soft)] leading-relaxed mb-2">
                {t.angle}
              </p>
              <div className="flex flex-wrap gap-1.5">
                <Badge variant="outline" className="text-[10px]">
                  {t.hookType}
                </Badge>
                <Badge variant="secondary" className="text-[10px] font-normal">
                  {t.audience}
                </Badge>
              </div>
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
}
