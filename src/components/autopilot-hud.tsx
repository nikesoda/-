"use client";

import { AutopilotStage, TaskMode } from "@/lib/types";
import { Button } from "@/components/ui/button";
import {
  CheckCircle2,
  FileSearch,
  ImagePlus,
  Loader2,
  Sparkles,
  X,
  PenLine,
  AlertCircle,
  BookOpenText,
  Users,
  CalendarDays,
  MessageCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface Props {
  stage: AutopilotStage;
  message: string;
  progress: { total: number; done: number };
  mode?: TaskMode;
  onClose: () => void;
}

const STAGE_ORDER: AutopilotStage[] = [
  "extracting",
  "topicing",
  "writing",
  "imaging",
];

type StageRunning = Exclude<AutopilotStage, "idle" | "done" | "failed">;

const STAGE_DEF_BY_MODE: Record<
  TaskMode,
  Record<StageRunning, { icon: typeof FileSearch; label: string }>
> = {
  single_product_20: {
    extracting: { icon: FileSearch, label: "产品资料" },
    topicing: { icon: Sparkles, label: "选题构思" },
    writing: { icon: PenLine, label: "软文撰写" },
    imaging: { icon: ImagePlus, label: "配图制作" },
  },
  weekly_8: {
    extracting: { icon: FileSearch, label: "产品资料" },
    topicing: { icon: CalendarDays, label: "选题构思" },
    writing: { icon: PenLine, label: "软文撰写" },
    imaging: { icon: Sparkles, label: "排版润色" },
  },
  b2c_marketing_5: {
    extracting: { icon: Users, label: "产品资料" },
    topicing: { icon: BookOpenText, label: "知识库提取" },
    writing: { icon: PenLine, label: "群分享课件" },
    imaging: { icon: Sparkles, label: "合规润色" },
  },
  b2c_chat_6: {
    extracting: { icon: Users, label: "产品资料" },
    topicing: { icon: BookOpenText, label: "知识库提取" },
    writing: { icon: MessageCircle, label: "私聊群发话术" },
    imaging: { icon: Sparkles, label: "合规润色" },
  },
};

const MODE_PROGRESS_LABEL: Record<TaskMode, { line: string; suffix: string }> = {
  single_product_20: { line: "软文进度", suffix: "篇" },
  weekly_8: { line: "软文进度", suffix: "篇" },
  b2c_marketing_5: { line: "课件进度", suffix: "篇" },
  b2c_chat_6: { line: "话术进度", suffix: "条" },
};

export function AutopilotHud({
  stage,
  message,
  progress,
  mode = "single_product_20",
  onClose,
}: Props) {
  if (stage === "idle") return null;

  const isFailed = stage === "failed";
  const isDone = stage === "done";
  const currentIndex = STAGE_ORDER.indexOf(stage as never);
  const STAGE_DEF = STAGE_DEF_BY_MODE[mode];
  const progressMeta = MODE_PROGRESS_LABEL[mode];

  return (
    <div className="fixed bottom-4 right-4 z-30 max-w-[360px] yz-card border border-[var(--border)] rounded-xl shadow-xl bg-[var(--surface)]/95 backdrop-blur p-4">
      <div className="flex items-start justify-between mb-2.5">
        <div className="flex items-center gap-2">
          {isDone ? (
            <CheckCircle2 className="size-4 text-[var(--text)]" />
          ) : isFailed ? (
            <AlertCircle className="size-4 text-[var(--rose)]" />
          ) : (
            <Loader2 className="size-4 text-[var(--brand)] animate-spin" />
          )}
          <span className="text-[13px] font-semibold text-[var(--text)]">
            {isDone
              ? "全流程已完成"
              : isFailed
                ? "出错了"
                : mode === "b2c_marketing_5"
                  ? "私域社群课件正在自动生成"
                  : "主编正在自动赶稿"}
          </span>
        </div>
        {(isDone || isFailed) && (
          <button
            onClick={onClose}
            className="text-[var(--text-soft)] hover:text-[var(--text)]"
          >
            <X className="size-3.5" />
          </button>
        )}
      </div>

      {/* Stage 节点 */}
      <div className="flex items-center justify-between mb-2.5 px-1">
        {STAGE_ORDER.map((s, i) => {
          const def = STAGE_DEF[s as StageRunning];
          const Icon = def.icon;
          const status: "pending" | "active" | "done" =
            isDone || (currentIndex >= 0 && i < currentIndex)
              ? "done"
              : i === currentIndex
                ? "active"
                : "pending";
          return (
            <div key={s} className="flex flex-col items-center gap-1 flex-1">
              <div
                className={cn(
                  "size-7 rounded-full flex items-center justify-center transition-colors",
                  status === "done" &&
                    "bg-[var(--text)] text-[var(--surface)]",
                  status === "active" &&
                    "bg-[var(--brand)] text-[var(--surface)]",
                  status === "pending" &&
                    "bg-[var(--surface-soft)] text-[var(--text-soft)]",
                )}
              >
                {status === "done" ? (
                  <CheckCircle2 className="size-3.5" />
                ) : status === "active" ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Icon className="size-3.5" />
                )}
              </div>
              <span
                className={cn(
                  "text-[10px]",
                  status === "active"
                    ? "text-[var(--brand)] font-medium"
                    : status === "done"
                      ? "text-[var(--text)]"
                      : "text-[var(--text-soft)]",
                )}
              >
                {def.label}
              </span>
            </div>
          );
        })}
      </div>

      {/* 信息 */}
      <p className="text-[11px] text-[var(--text-soft)] leading-relaxed mb-2">
        {message || (isDone ? "可以开始润色和导出啦" : "请稍候...")}
      </p>

      {/* 撰写并发进度条 */}
      {(stage === "writing" || stage === "imaging" || isDone) &&
        progress.total > 0 && (
          <div className="mt-2">
            <div className="flex items-center justify-between text-[10px] text-[var(--text-soft)] mb-1">
              <span>{progressMeta.line}</span>
              <span>
                {progress.done} / {progress.total} {progressMeta.suffix}
              </span>
            </div>
            <div className="h-1.5 rounded bg-[var(--surface-soft)] overflow-hidden">
              <div
                className="h-full bg-[var(--text)] transition-all"
                style={{
                  width: `${Math.min(
                    100,
                    Math.round((progress.done / progress.total) * 100),
                  )}%`,
                }}
              />
            </div>
          </div>
        )}

      {isFailed && (
        <Button
          variant="outline"
          size="sm"
          className="mt-3 w-full"
          onClick={onClose}
        >
          知道了
        </Button>
      )}
    </div>
  );
}
