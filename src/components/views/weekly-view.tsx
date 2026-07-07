"use client";

import {
  ChangeEvent,
  DragEvent,
  useCallback,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ArticleDraft,
  UploadedDoc,
  WeeklyStepKey,
  AutopilotStage,
} from "@/lib/types";
import { uploadFile } from "@/lib/services";
import { renderMarkdown } from "@/lib/markdown";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { StepShell } from "@/components/step-shell";
import { toast } from "sonner";
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  FileText,
  Loader2,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
} from "lucide-react";
import { cn } from "@/lib/utils";

const DOC_ACCEPT = ".pdf,.doc,.docx,.txt,.md,.csv,.xls,.xlsx,.ppt,.pptx";
const MAX_DOCS = 10;

interface WeeklyViewProps {
  step: WeeklyStepKey;
  /** 是否已存在一个 weekly_8 任务（含 drafts 数据） */
  drafts: ArticleDraft[];
  /** 已上传的文档（来自当前 weekly 任务） */
  uploadedDocs: UploadedDoc[];
  stage: AutopilotStage;
  isLoadingTask: boolean;
  /** 启动一个 weekly_8 任务 */
  onLaunch: (docs: UploadedDoc[]) => Promise<void>;
}

export function WeeklyView({
  step,
  drafts,
  uploadedDocs,
  stage,
  isLoadingTask,
  onLaunch,
}: WeeklyViewProps) {
  if (step === "product") {
    return (
      <ProductSection
        uploadedDocs={uploadedDocs}
        isLoadingTask={isLoadingTask}
        stage={stage}
        onLaunch={onLaunch}
      />
    );
  }
  if (step === "topics") {
    return <TopicsSection drafts={drafts} stage={stage} />;
  }
  if (step === "article") {
    return <ArticlesSection drafts={drafts} stage={stage} />;
  }
  return <PolishSection drafts={drafts} stage={stage} />;
}

// =====================================================================
// 1. 产品资料：多文档上传（最多 10）
// =====================================================================

function ProductSection({
  uploadedDocs,
  isLoadingTask,
  stage,
  onLaunch,
}: {
  uploadedDocs: UploadedDoc[];
  isLoadingTask: boolean;
  stage: AutopilotStage;
  onLaunch: (docs: UploadedDoc[]) => Promise<void>;
}) {
  const [pendingDocs, setPendingDocs] = useState<UploadedDoc[]>([]);
  const [docUploading, setDocUploading] = useState(false);
  const [launching, setLaunching] = useState(false);

  const docInputRef = useRef<HTMLInputElement>(null);

  const remainingSlots = MAX_DOCS - pendingDocs.length;

  const handleFiles = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files);
      if (list.length === 0) return;
      if (remainingSlots <= 0) {
        toast.warning(`最多上传 ${MAX_DOCS} 个产品文档`);
        return;
      }
      const allow = list.slice(0, remainingSlots);
      if (list.length > allow.length) {
        toast.warning(`超出上限，仅上传前 ${allow.length} 个`);
      }
      setDocUploading(true);
      try {
        const results = await Promise.all(
          allow.map((f) => uploadFile(f, "doc")),
        );
        const docs = results.map((r) => ({
          url: r.url,
          name: r.name,
          size: r.size,
        }));
        setPendingDocs((prev) => [...prev, ...docs]);
        toast.success(`已上传 ${docs.length} 份文档`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "上传失败";
        toast.error(msg);
      } finally {
        setDocUploading(false);
      }
    },
    [remainingSlots],
  );

  const onDocDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (e.dataTransfer.files?.length) handleFiles(e.dataTransfer.files);
  };

  const onDocChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.length) handleFiles(e.target.files);
    e.target.value = "";
  };

  const removePendingDoc = (idx: number) =>
    setPendingDocs((prev) => prev.filter((_, i) => i !== idx));

  const handleLaunch = async () => {
    if (pendingDocs.length === 0) {
      toast.warning("请至少上传 1 个产品文档");
      return;
    }
    setLaunching(true);
    try {
      await onLaunch(pendingDocs);
      setPendingDocs([]);
    } finally {
      setLaunching(false);
    }
  };

  const hasActiveTask = uploadedDocs.length > 0;

  return (
    <StepShell
      title="产品资料"
      description={`一次最多上传 ${MAX_DOCS} 个产品文档，AI 会针对每一个文档生成 1 篇 ≥1500 字的咪蒙风格软文（自动排版润色 + 重点标红高亮）。`}
      meta={
        <Button
          onClick={handleLaunch}
          disabled={
            launching ||
            isLoadingTask ||
            pendingDocs.length === 0 ||
            stage === "extracting" ||
            stage === "topicing" ||
            stage === "writing"
          }
        >
          {launching ? (
            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
          ) : (
            <Sparkles className="w-4 h-4 mr-2" />
          )}
          启动单周 8 条流水线
        </Button>
      }
    >
      {hasActiveTask && (
        <Card className="p-4 mb-4 border-brand-soft bg-brand-soft/40">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-5 h-5 text-brand" />
            <div className="text-[13px] text-text-soft">
              当前已有一个单周 8 条软文任务正在跑（{uploadedDocs.length} 个产品）。
              <span className="text-text-muted">
                上传新的产品资料并点击“启动”，会自动取消旧任务并重新开始。
              </span>
            </div>
          </div>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-5">
        {/* 文档上传 */}
        <Card className="p-5">
          <div className="flex items-center justify-between mb-3">
            <div className="text-[14px] font-semibold text-text flex items-center gap-2">
              <FileText className="w-4 h-4 text-brand" />
              产品文档（{pendingDocs.length}/{MAX_DOCS}）
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => docInputRef.current?.click()}
              disabled={docUploading || pendingDocs.length >= MAX_DOCS}
            >
              {docUploading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Upload className="w-4 h-4" />
              )}
              选择文件
            </Button>
            <input
              type="file"
              ref={docInputRef}
              className="hidden"
              accept={DOC_ACCEPT}
              multiple
              onChange={onDocChange}
            />
          </div>
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={onDocDrop}
            className={cn(
              "rounded-lg border border-dashed border-border bg-surface-soft/60 p-5 text-center text-[12.5px] text-text-soft",
              docUploading && "opacity-50",
            )}
          >
            将 PDF / Word / TXT 拖到这里，或点击右上「选择文件」上传，单次最多 {MAX_DOCS} 份
          </div>
          {pendingDocs.length > 0 && (
            <ul className="mt-3 space-y-2">
              {pendingDocs.map((d, i) => (
                <li
                  key={`${d.url}-${i}`}
                  className="flex items-center gap-2 text-[12.5px] bg-surface-soft rounded-lg px-3 py-2"
                >
                  <FileText className="w-3.5 h-3.5 text-brand shrink-0" />
                  <span className="text-text truncate flex-1">{d.name}</span>
                  <button
                    type="button"
                    onClick={() => removePendingDoc(i)}
                    className="text-text-muted hover:text-danger"
                    aria-label="删除"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </StepShell>
  );
}

// =====================================================================
// 2. 选题构思
// =====================================================================

function TopicsSection({
  drafts,
  stage,
}: {
  drafts: ArticleDraft[];
  stage: AutopilotStage;
}) {
  const generating = stage === "topicing" || stage === "extracting";
  const topicsReady = drafts.filter((d) => d.topic.angle).length;
  return (
    <StepShell
      title="选题构思"
      description={`已上传 ${drafts.length} 个产品，AI 为每个产品独立生成 1 条最具爆款潜力的咪蒙风格选题。`}
    >
      {drafts.length === 0 ? (
        <EmptyHint
          message="先到「产品资料」上传文档并启动流水线，AI 会为每个产品独立出 1 条爆款选题"
        />
      ) : (
        <div className="space-y-3">
          {drafts.map((d, idx) => (
            <Card key={d.id} className="p-4">
              <div className="flex items-start gap-3">
                <div className="shrink-0 w-9 h-9 rounded-lg bg-brand-soft text-brand flex items-center justify-center font-semibold">
                  {idx + 1}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1.5">
                    <Badge variant="outline" className="border-border-soft">
                      产品来源：{d.sourceDoc || d.productInfo?.name || "—"}
                    </Badge>
                    {d.topic.hookType && (
                      <Badge className="bg-violet-soft text-violet border-0">
                        {d.topic.hookType}
                      </Badge>
                    )}
                  </div>
                  {d.topic.angle ? (
                    <>
                      <div className="text-[15px] font-semibold text-text leading-snug">
                        {d.topic.title}
                      </div>
                      <div className="text-[12.5px] text-text-soft mt-1">
                        角度：{d.topic.angle}
                      </div>
                      <div className="text-[12px] text-text-muted mt-0.5">
                        目标读者：{d.topic.audience}
                      </div>
                    </>
                  ) : (
                    <div className="text-[13px] text-text-muted flex items-center gap-2">
                      {generating ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          AI 正在构思中…
                        </>
                      ) : (
                        <>等待中</>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </Card>
          ))}
          <div className="text-[12px] text-text-muted text-right">
            已生成 {topicsReady} / {drafts.length}
          </div>
        </div>
      )}
    </StepShell>
  );
}

// =====================================================================
// 3. 软文撰写：BRIEF 卡片 + 预览
// =====================================================================

function ArticlesSection({
  drafts,
  stage,
}: {
  drafts: ArticleDraft[];
  stage: AutopilotStage;
}) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const active = useMemo(() => {
    const id = activeId || drafts[0]?.id;
    return drafts.find((d) => d.id === id) || drafts[0] || null;
  }, [drafts, activeId]);

  const writing = stage === "writing";
  const stats = useMemo(() => {
    const c = { pending: 0, writing: 0, done: 0, failed: 0 };
    for (const d of drafts) c[d.status]++;
    return c;
  }, [drafts]);

  return (
    <StepShell
      title="软文撰写"
      description={`${drafts.length} 篇咪蒙风格软文并发生成（每篇 ≥1500 字）。已完成 ${stats.done} / ${drafts.length}${writing ? `，撰写中 ${stats.writing}` : ""}${stats.failed ? `，失败 ${stats.failed}` : ""}。`}
    >
      {drafts.length === 0 ? (
        <EmptyHint message="选题完成后将自动撰写软文" />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-5">
          <div className="space-y-2 max-h-[680px] overflow-y-auto pr-1">
            {drafts.map((d, idx) => {
              const isActive = active?.id === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setActiveId(d.id)}
                  className={cn(
                    "w-full text-left rounded-lg border transition p-3 flex items-start gap-2",
                    isActive
                      ? "border-brand bg-brand-soft/40"
                      : "border-border hover:border-brand-soft",
                  )}
                >
                  <div className="shrink-0 w-7 h-7 rounded-md bg-surface-soft text-text-soft flex items-center justify-center text-[12px] font-semibold">
                    {idx + 1}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[12.5px] font-semibold text-text leading-snug line-clamp-2">
                      {d.topic.title || d.sourceDoc || "未命名"}
                    </div>
                    <div className="flex items-center gap-2 mt-1.5 text-[11px] text-text-muted">
                      <StatusBadge status={d.status} />
                      {d.sourceDoc && <span>· {d.sourceDoc}</span>}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
          <Card className="p-5 min-h-[400px]">
            {!active ? (
              <EmptyHint message="左侧选一篇查看预览" />
            ) : active.status === "failed" ? (
              <div className="text-danger text-[13px] flex items-center gap-2">
                <AlertCircle className="w-4 h-4" /> {active.error || "生成失败"}
              </div>
            ) : active.content ? (
              <div
                className="yz-prose"
                dangerouslySetInnerHTML={{
                  __html: renderMarkdown(active.content),
                }}
              />
            ) : (
              <div className="text-text-muted text-[13px] flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" /> 准备撰写中…
              </div>
            )}
          </Card>
        </div>
      )}
    </StepShell>
  );
}

function StatusBadge({ status }: { status: ArticleDraft["status"] }) {
  if (status === "done") {
    return (
      <Badge className="bg-success-soft text-success border-0 !px-1.5 !py-0">
        已完成
      </Badge>
    );
  }
  if (status === "writing") {
    return (
      <Badge className="bg-brand-soft text-brand border-0 !px-1.5 !py-0">
        撰写中
      </Badge>
    );
  }
  if (status === "failed") {
    return (
      <Badge className="bg-danger-soft text-danger border-0 !px-1.5 !py-0">
        失败
      </Badge>
    );
  }
  return (
    <Badge className="bg-surface-soft text-text-muted border-0 !px-1.5 !py-0">
      等待
    </Badge>
  );
}

// =====================================================================
// 4. 排版润色：emoji + 重点标红高亮 · 大区域预览
// =====================================================================

function PolishSection({
  drafts,
  stage,
}: {
  drafts: ArticleDraft[];
  stage: AutopilotStage;
}) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const active = useMemo(() => {
    const id = activeId || drafts[0]?.id;
    return drafts.find((d) => d.id === id) || drafts[0] || null;
  }, [drafts, activeId]);

  const handleCopy = () => {
    if (!active) return;
    const text = active.content;
    navigator.clipboard.writeText(text).then(
      () => toast.success("已复制 Markdown 到剪贴板"),
      () => toast.error("复制失败"),
    );
  };

  const polishing = stage === "writing" || stage === "topicing";

  return (
    <StepShell
      title="排版润色"
      description="单周 8 条流水线完成后，软文已自动加入公众号排版、emoji 散布与重点标红高亮，可直接复制使用。"
      meta={
        active && (
          <Button onClick={handleCopy}>
            <Copy className="w-4 h-4 mr-2" />
            复制 Markdown
          </Button>
        )
      }
    >
      {drafts.length === 0 ? (
        <EmptyHint message="还没有软文，等流水线跑完后自动展示在这里" />
      ) : (
        <>
          {/* 上方：标题胶囊 */}
          <div className="flex flex-wrap gap-2 mb-4">
            {drafts.map((d, idx) => {
              const isActive = active?.id === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setActiveId(d.id)}
                  className={cn(
                    "rounded-full px-3 py-1.5 text-[12px] border transition",
                    isActive
                      ? "border-brand bg-brand text-white"
                      : "border-border bg-surface text-text-soft hover:border-brand-soft",
                  )}
                >
                  <span className="font-semibold">{idx + 1}.</span>
                  <span className="ml-1 max-w-[280px] truncate inline-block align-middle">
                    {d.topic.title || d.sourceDoc || "未命名"}
                  </span>
                  <StatusDot status={d.status} />
                </button>
              );
            })}
          </div>

          {/* 下方：大区域预览 */}
          <Card className="p-6 min-h-[720px]">
            {!active ? (
              <EmptyHint message="左侧选一篇查看预览" />
            ) : active.status === "failed" ? (
              <div className="text-danger text-[13px] flex items-center gap-2">
                <AlertCircle className="w-4 h-4" /> {active.error || "生成失败"}
              </div>
            ) : active.content ? (
              <div className="grid grid-cols-1 lg:grid-cols-[1fr_240px] gap-6">
                <div
                  className="yz-prose"
                  dangerouslySetInnerHTML={{
                    __html: renderMarkdown(active.content),
                  }}
                />
                <aside className="space-y-3">
                  <div className="rounded-lg bg-surface-soft p-3 text-[12px] text-text-soft">
                    <div className="font-semibold text-text mb-1 flex items-center gap-1.5">
                      <Wand2 className="w-3.5 h-3.5 text-violet" />
                      润色亮点
                    </div>
                    <ul className="space-y-1 list-disc pl-4">
                      <li>公众号短段落 + 标题 emoji</li>
                      <li>正文 5~12 处情绪 emoji</li>
                      <li>重点观点 5~10 处<span className="text-danger font-semibold">标红高亮</span></li>
                      <li>AI 自动配图（封面 + 正文图）</li>
                    </ul>
                  </div>
                  {active.sourceDoc && (
                    <div className="rounded-lg bg-surface-soft p-3 text-[12px]">
                      <div className="font-semibold text-text mb-1">来源</div>
                      <div className="text-text-soft truncate">
                        {active.sourceDoc}
                      </div>
                    </div>
                  )}
                </aside>
              </div>
            ) : (
              <div className="text-text-muted text-[13px] flex items-center gap-2">
                {polishing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" /> 润色中…
                  </>
                ) : (
                  "准备中…"
                )}
              </div>
            )}
          </Card>
        </>
      )}
    </StepShell>
  );
}

function StatusDot({ status }: { status: ArticleDraft["status"] }) {
  const cls =
    status === "done"
      ? "bg-success"
      : status === "writing"
        ? "bg-brand"
        : status === "failed"
          ? "bg-danger"
          : "bg-text-muted/50";
  return <span className={cn("inline-block w-1.5 h-1.5 rounded-full ml-1.5", cls)} />;
}

function EmptyHint({ message }: { message: string }) {
  return (
    <div className="yz-card border border-dashed border-border rounded-xl p-12 text-center text-[13px] text-text-soft">
      {message}
    </div>
  );
}
