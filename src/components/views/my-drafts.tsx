"use client";

import { useEffect, useMemo, useState } from "react";
import { listTasks, type TaskRecord, formatHours, getTask } from "@/lib/task-store";
import { ArticleDraft } from "@/lib/types";
import { renderMarkdown } from "@/lib/markdown";
import {
  CalendarDays,
  Copy,
  FileText,
  Image as ImageIcon,
  Inbox,
  Loader2,
  Search,
  X,
} from "lucide-react";
import { toast } from "sonner";

function fmtDate(s?: string | null) {
  if (!s) return "—";
  const d = new Date(s);
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(
    d.getDate(),
  ).padStart(2, "0")}`;
}

function fmtDateTime(s?: string | null) {
  if (!s) return "—";
  const d = new Date(s);
  return `${fmtDate(s)} ${String(d.getHours()).padStart(2, "0")}:${String(
    d.getMinutes(),
  ).padStart(2, "0")}`;
}

export function MyDrafts() {
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [keyword, setKeyword] = useState("");
  const [modeFilter, setModeFilter] = useState<
    "all" | "single_product_20" | "weekly_8" | "b2c_marketing_5" | "b2c_chat_6"
  >("all");
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    listTasks("completed")
      .then((rows) => {
        if (alive) setTasks(rows);
      })
      .catch((e) => toast.error(e?.message || "加载失败"))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  const filtered = useMemo(() => {
    let arr = tasks;
    if (modeFilter !== "all") {
      arr = arr.filter((t) => t.mode === modeFilter);
    }
    if (keyword.trim()) {
      const k = keyword.toLowerCase();
      arr = arr.filter((t) => t.title.toLowerCase().includes(k));
    }
    return arr;
  }, [tasks, keyword, modeFilter]);

  return (
    <div>
      <div className="mb-6 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text mb-1">我的稿件</h1>
          <p className="text-sm text-text-soft">
            历史完成的自动化任务，按生成日期归档、按类目分类展示。点击任意卡片查看软文详情与配图。
          </p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center bg-surface-soft rounded-lg p-1 border border-border">
            {(
              [
                { v: "all" as const, label: "全部" },
                { v: "single_product_20" as const, label: "单品 20 条" },
                { v: "weekly_8" as const, label: "单周 8 条" },
                { v: "b2c_marketing_5" as const, label: "B2c 营销课件" },
                { v: "b2c_chat_6" as const, label: "B2c 私聊话术" },
              ]
            ).map((t) => (
              <button
                key={t.v}
                type="button"
                onClick={() => setModeFilter(t.v)}
                className={
                  modeFilter === t.v
                    ? "px-3 h-8 rounded-md text-xs font-semibold bg-surface text-brand shadow-sm"
                    : "px-3 h-8 rounded-md text-xs text-text-soft hover:text-text"
                }
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="relative w-full sm:w-60">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
            <input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="搜索任务标题…"
              className="w-full h-10 pl-9 pr-3 rounded-lg border border-border bg-surface text-sm text-text placeholder:text-text-muted focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
            />
          </div>
        </div>
      </div>

      {loading ? (
        <div className="py-20 flex flex-col items-center text-text-muted">
          <Loader2 className="w-6 h-6 animate-spin mb-2" />
          加载历史稿件…
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-20 flex flex-col items-center text-text-muted">
          <Inbox className="w-10 h-10 mb-3 text-text-muted" />
          <p className="text-sm">还没有完成的任务，去工作台开启一次自动化吧。</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((t) => (
            <DraftCard key={t.id} task={t} onOpen={() => setActiveTaskId(t.id)} />
          ))}
        </div>
      )}

      {activeTaskId && (
        <DraftDetailModal
          taskId={activeTaskId}
          onClose={() => setActiveTaskId(null)}
        />
      )}
    </div>
  );
}

function DraftCard({ task, onOpen }: { task: TaskRecord; onOpen: () => void }) {
  return (
    <button
      onClick={onOpen}
      className="text-left yz-card p-5 hover:border-brand/60 hover:shadow-md transition group"
    >
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="yz-badge yz-badge-success">已完成</span>
          <span
            className={
              task.mode === "weekly_8"
                ? "yz-badge yz-badge-violet"
                : task.mode === "b2c_marketing_5"
                  ? "yz-badge yz-badge-rose"
                  : task.mode === "b2c_chat_6"
                    ? "yz-badge yz-badge-amber"
                    : "yz-badge yz-badge-brand"
            }
          >
            {task.mode === "weekly_8"
              ? "单周 8 条"
              : task.mode === "b2c_marketing_5"
                ? "B2c 营销课件"
                : task.mode === "b2c_chat_6"
                  ? "B2c 私聊话术"
                  : "单品 20 条"}
          </span>
        </div>
        <span className="text-xs text-text-muted flex items-center gap-1">
          <CalendarDays className="w-3.5 h-3.5" />
          {fmtDate(task.finished_at || task.created_at)}
        </span>
      </div>
      <h3 className="text-base font-semibold text-text leading-snug mb-2 line-clamp-2 group-hover:text-brand transition">
        {task.title}
      </h3>
      <p className="text-xs text-text-soft mb-4">
        创建于 {fmtDateTime(task.started_at)}
      </p>
      <div className="grid grid-cols-3 gap-2 text-center pt-3 border-t border-border-soft">
        <KPI label="文章" value={task.completed_articles} accent="brand" />
        <KPI label="耗时" value={formatHours(task.duration_ms)} accent="amber" />
        <KPI
          label="节省"
          value={`${(task.completed_articles * 0.5).toFixed(1)}h`}
          accent="success"
        />
      </div>
    </button>
  );
}

function KPI({
  label,
  value,
  accent,
}: {
  label: string;
  value: string | number;
  accent: "brand" | "amber" | "success";
}) {
  const accentCls =
    accent === "brand"
      ? "text-brand"
      : accent === "amber"
      ? "text-amber"
      : "text-success";
  return (
    <div>
      <div className={`text-base font-bold ${accentCls}`}>{value}</div>
      <div className="text-[11px] text-text-muted mt-0.5">{label}</div>
    </div>
  );
}

function DraftDetailModal({
  taskId,
  onClose,
}: {
  taskId: string;
  onClose: () => void;
}) {
  const [task, setTask] = useState<TaskRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeArticleId, setActiveArticleId] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    getTask(taskId)
      .then((t) => {
        if (!alive) return;
        setTask(t);
        const drafts = (t?.articles || []) as ArticleDraft[];
        if (drafts[0]) setActiveArticleId(drafts[0].id);
      })
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [taskId]);

  const drafts = (task?.articles || []) as ArticleDraft[];
  const active = drafts.find((d) => d.id === activeArticleId) || drafts[0];

  function copyArticle() {
    if (!active) return;
    const text = active.finalContent || active.content || "";
    navigator.clipboard.writeText(text).then(
      () => toast.success("已复制全文到剪贴板"),
      () => toast.error("复制失败"),
    );
  }

  function copyAllTitles() {
    const lines = drafts.map((d, i) => `${i + 1}. ${d.topic.title}`).join("\n");
    navigator.clipboard.writeText(lines).then(
      () => toast.success("已复制 20 个标题"),
      () => toast.error("复制失败"),
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-[1400px] h-[92vh] bg-surface rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        <header className="flex items-center justify-between gap-4 px-6 h-16 border-b border-border bg-surface-soft">
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-bold text-text truncate">
              {task?.title || "稿件详情"}
            </h2>
            <p className="text-xs text-text-soft mt-0.5">
              {task && (
                <>
                  完成于 {fmtDateTime(task.finished_at)} · {drafts.length} 篇 ·
                  耗时 {formatHours(task.duration_ms)}
                </>
              )}
            </p>
          </div>
          <button
            onClick={copyAllTitles}
            className="hidden md:inline-flex items-center gap-1.5 px-3 h-9 rounded-lg border border-border bg-surface text-text-soft text-sm hover:border-brand hover:text-brand transition"
          >
            <Copy className="w-4 h-4" /> 复制全部标题
          </button>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-lg hover:bg-surface flex items-center justify-center text-text-soft hover:text-text transition"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        {loading ? (
          <div className="flex-1 flex items-center justify-center text-text-muted">
            <Loader2 className="w-5 h-5 animate-spin mr-2" />
            加载中…
          </div>
        ) : (
          <div className="flex-1 flex min-h-0">
            {/* 左侧：标题列表 */}
            <aside className="w-[300px] border-r border-border bg-surface-soft overflow-y-auto">
              <div className="px-4 pt-4 pb-2 text-[11px] font-semibold text-text-muted tracking-wider">
                {drafts.length} 个标题
              </div>
              <ul>
                {drafts.map((d, i) => {
                  const activeNow = d.id === active?.id;
                  return (
                    <li key={d.id}>
                      <button
                        onClick={() => setActiveArticleId(d.id)}
                        className={
                          activeNow
                            ? "w-full text-left px-4 py-3 bg-brand-soft border-l-[3px] border-brand"
                            : "w-full text-left px-4 py-3 hover:bg-surface border-l-[3px] border-transparent"
                        }
                      >
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-[11px] text-text-muted">
                            #{String(i + 1).padStart(2, "0")}
                          </span>
                          <span
                            className={
                              d.topic.style === "article"
                                ? "yz-badge yz-badge-violet"
                                : "yz-badge yz-badge-cyan"
                            }
                          >
                            {d.topic.style === "article" ? "软文" : "测评"}
                          </span>
                        </div>
                        <div
                          className={
                            activeNow
                              ? "text-[13px] font-semibold text-brand line-clamp-2"
                              : "text-[13px] text-text line-clamp-2"
                          }
                        >
                          {d.topic.title}
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </aside>

            {/* 右侧：正文 + 配图 */}
            <section className="flex-1 min-w-0 overflow-y-auto">
              {active ? (
                <div className="px-8 py-6 max-w-[860px] mx-auto">
                  {active.assets?.cover && (
                    <div className="rounded-xl overflow-hidden mb-6 border border-border">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={active.assets.cover.url}
                        alt="封面"
                        className="w-full h-auto"
                      />
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-4 mb-4">
                    <div className="flex items-center gap-2">
                      <span
                        className={
                          active.topic.style === "article"
                            ? "yz-badge yz-badge-violet"
                            : "yz-badge yz-badge-cyan"
                        }
                      >
                        {active.topic.style === "article" ? "软文" : "测评"}
                      </span>
                      <span className="text-xs text-text-muted flex items-center gap-1">
                        <FileText className="w-3.5 h-3.5" />
                        {(active.finalContent || active.content || "").length} 字
                      </span>
                      <span className="text-xs text-text-muted flex items-center gap-1">
                        <ImageIcon className="w-3.5 h-3.5" />
                        {active.assets?.inline?.length || 0} 张配图
                      </span>
                    </div>
                    <button
                      onClick={copyArticle}
                      className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg bg-brand text-white text-sm font-medium hover:bg-brand-strong transition"
                    >
                      <Copy className="w-4 h-4" /> 复制全文
                    </button>
                  </div>
                  <article
                    className="prose prose-slate max-w-none yz-prose"
                    dangerouslySetInnerHTML={{
                      __html: renderMarkdown(
                        active.finalContent || active.content || "",
                      ),
                    }}
                  />
                  {active.assets?.inline && active.assets.inline.length > 0 && (
                    <div className="mt-8 pt-6 border-t border-border">
                      <h3 className="text-sm font-semibold text-text-soft mb-3">
                        正文配图（{active.assets.inline.length} 张）
                      </h3>
                      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                        {active.assets.inline.map((img, i) => (
                          <div
                            key={i}
                            className="rounded-lg overflow-hidden border border-border"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={img.url}
                              alt={`配图${i + 1}`}
                              className="w-full h-32 object-cover"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="h-full flex items-center justify-center text-text-muted">
                  暂无内容
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
