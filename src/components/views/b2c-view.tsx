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
  AutopilotStage,
  B2C_ANGLES,
  B2cStepKey,
  UploadedDoc,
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
  BadgeCheck,
  CheckCircle2,
  Copy,
  FileText,
  Heart,
  Loader2,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
} from "lucide-react";
import { cn } from "@/lib/utils";

const DOC_ACCEPT = ".pdf,.doc,.docx,.txt,.md,.csv,.xls,.xlsx,.ppt,.pptx";
const MAX_DOCS = 10;

interface B2cViewProps {
  step: B2cStepKey;
  drafts: ArticleDraft[];
  uploadedDocs: UploadedDoc[];
  knowledgeMarkdown: string;
  productName: string;
  stage: AutopilotStage;
  stageMessage: string;
  onLaunch: (docs: UploadedDoc[]) => Promise<void>;
}

export function B2cView({
  step,
  drafts,
  uploadedDocs,
  knowledgeMarkdown,
  productName,
  stage,
  stageMessage,
  onLaunch,
}: B2cViewProps) {
  if (step === "product") {
    return (
      <ProductSection
        uploadedDocs={uploadedDocs}
        stage={stage}
        onLaunch={onLaunch}
      />
    );
  }
  if (step === "knowledge") {
    return (
      <KnowledgeSection
        knowledgeMarkdown={knowledgeMarkdown}
        productName={productName}
        stage={stage}
        stageMessage={stageMessage}
      />
    );
  }
  if (step === "courseware") {
    return <CoursewareSection drafts={drafts} stage={stage} />;
  }
  return <PolishSection drafts={drafts} stage={stage} />;
}

// =====================================================================
// 1. 产品资料：多文档上传
// =====================================================================
function ProductSection({
  uploadedDocs,
  stage,
  onLaunch,
}: {
  uploadedDocs: UploadedDoc[];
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
  const disabled =
    launching ||
    pendingDocs.length === 0 ||
    stage === "extracting" ||
    stage === "topicing" ||
    stage === "writing" ||
    stage === "imaging";

  return (
    <StepShell
      title="产品资料"
      description="上传产品相关文档，AI 会精读、归纳、梳理为结构化知识库，然后自动生成 5 篇 ≥2000 字的私域微信群分享课件（合规润色 + emoji 自然散布）。"
      meta={
        <Button onClick={handleLaunch} disabled={disabled}>
          {launching ? (
            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
          ) : (
            <Sparkles className="w-4 h-4 mr-2" />
          )}
          启动 B2c 营销课件流水线
        </Button>
      }
    >
      {hasActiveTask && (
        <Card className="p-4 mb-4 border-brand-soft bg-brand-soft/40">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-5 h-5 text-brand" />
            <div className="text-[13px] text-text-soft">
              当前已有一个 B2c 营销课件任务在跑（{uploadedDocs.length} 份产品资料）。
              <span className="text-text-muted">
                上传新的产品资料并点击启动，会自动取消旧任务并重新开始。
              </span>
            </div>
          </div>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-5">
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
            将 PDF / Word / TXT 拖到这里，或点击右上「选择文件」上传，最多 {MAX_DOCS} 份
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

        <Card className="p-5">
          <div className="text-[14px] font-semibold text-text mb-3 flex items-center gap-2">
            <BadgeCheck className="w-4 h-4 text-brand" />
            将自动产出 5 篇差异化课件
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {B2C_ANGLES.map((a, idx) => (
              <div
                key={a.key}
                className="flex items-start gap-3 rounded-lg border border-border-soft bg-surface-soft/60 px-3 py-2.5"
              >
                <span className="yz-icon-tile yz-icon-tile-rose w-7 h-7 rounded-lg shrink-0 text-[12px] font-semibold">
                  {idx + 1}
                </span>
                <div className="min-w-0">
                  <div className="text-[12.5px] font-medium text-text leading-tight">
                    第 {idx + 1} 篇 · {a.label}
                  </div>
                  <div className="text-[11px] text-text-muted leading-tight mt-0.5">
                    {a.hint}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </StepShell>
  );
}

// =====================================================================
// 2. 知识库提取
// =====================================================================
function KnowledgeSection({
  knowledgeMarkdown,
  productName,
  stage,
  stageMessage,
}: {
  knowledgeMarkdown: string;
  productName: string;
  stage: AutopilotStage;
  stageMessage: string;
}) {
  const html = useMemo(
    () => (knowledgeMarkdown ? renderMarkdown(knowledgeMarkdown) : ""),
    [knowledgeMarkdown],
  );
  const generating =
    stage === "extracting" || stage === "topicing" || stage === "idle";
  const empty = !knowledgeMarkdown;

  const copyAll = async () => {
    try {
      await navigator.clipboard.writeText(knowledgeMarkdown);
      toast.success("知识库已复制");
    } catch {
      toast.error("复制失败");
    }
  };

  return (
    <StepShell
      title="结构化产品知识库"
      description={
        productName
          ? `「${productName}」 — 7 维度结构化知识点，作为后续 5 篇课件的素材依据。`
          : "AI 正在精读上传文档，按 7 维度提取产品知识点……"
      }
      meta={
        knowledgeMarkdown ? (
          <Button size="sm" variant="outline" onClick={copyAll}>
            <Copy className="w-4 h-4 mr-2" /> 复制全部
          </Button>
        ) : undefined
      }
    >
      <Card className="p-6 min-h-[400px]">
        {empty ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            {generating ? (
              <>
                <Loader2 className="w-8 h-8 text-brand animate-spin mb-3" />
                <div className="text-[14px] font-medium text-text mb-1">
                  正在抽取结构化知识库…
                </div>
                <div className="text-[12px] text-text-muted">{stageMessage}</div>
              </>
            ) : (
              <>
                <AlertCircle className="w-8 h-8 text-text-muted mb-3" />
                <div className="text-[14px] font-medium text-text mb-1">
                  暂无知识库
                </div>
                <div className="text-[12px] text-text-muted">
                  请先到「产品资料」上传文档并启动任务。
                </div>
              </>
            )}
          </div>
        ) : (
          <article
            className="yz-prose"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        )}
      </Card>
    </StepShell>
  );
}

// =====================================================================
// 3. 群分享课件（5 篇）
// =====================================================================
function CoursewareSection({
  drafts,
  stage,
}: {
  drafts: ArticleDraft[];
  stage: AutopilotStage;
}) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const active = useMemo(() => {
    if (drafts.length === 0) return null;
    const found = drafts.find((d) => d.id === activeId);
    return found || drafts[0];
  }, [drafts, activeId]);

  if (drafts.length === 0) {
    return (
      <StepShell
        title="群分享课件"
        description="5 篇 ≥2000 字 · 8 模块结构 · 姐妹群分享口吻"
      >
        <Card className="p-6 flex flex-col items-center justify-center min-h-[280px]">
          {stage === "topicing" || stage === "extracting" ? (
            <>
              <Loader2 className="w-8 h-8 text-brand animate-spin mb-3" />
              <div className="text-[14px] font-medium text-text mb-1">
                正在准备课件框架…
              </div>
              <div className="text-[12px] text-text-muted">
                抽取完知识库后会自动开始撰写
              </div>
            </>
          ) : (
            <>
              <AlertCircle className="w-8 h-8 text-text-muted mb-3" />
              <div className="text-[14px] font-medium text-text">
                等待启动
              </div>
            </>
          )}
        </Card>
      </StepShell>
    );
  }

  const doneCount = drafts.filter((d) => d.status === "done").length;

  return (
    <StepShell
      title="群分享课件"
      description={`已完成 ${doneCount} / ${drafts.length} 篇 · 8 模块结构 · 单篇 ≥2000 字`}
      meta={
        <Badge variant="secondary" className="bg-brand-soft text-brand">
          {stage === "writing"
            ? "撰写中"
            : stage === "imaging"
              ? "合规润色中"
              : stage === "done"
                ? "已完成"
                : "运行中"}
        </Badge>
      }
    >
      {/* 课件卡片网格 */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 mb-5">
        {drafts.map((d, idx) => {
          const isActive = d.id === active?.id;
          return (
            <button
              key={d.id}
              type="button"
              onClick={() => setActiveId(d.id)}
              className={cn(
                "text-left rounded-lg border p-3 transition-all",
                isActive
                  ? "border-brand bg-brand-soft/40 shadow-sm"
                  : "border-border bg-surface hover:border-brand-soft",
              )}
            >
              <div className="flex items-center justify-between mb-1.5">
                <span className="yz-badge yz-badge-rose !text-[10.5px]">
                  第 {idx + 1} 篇
                </span>
                {d.status === "done" ? (
                  <span className="yz-badge yz-badge-success !text-[10.5px]">
                    <CheckCircle2 className="w-3 h-3" /> 已完成
                  </span>
                ) : d.status === "writing" ? (
                  <span className="yz-badge yz-badge-brand !text-[10.5px]">
                    <Loader2 className="w-3 h-3 animate-spin" /> 撰写中
                  </span>
                ) : d.status === "failed" ? (
                  <span className="yz-badge yz-badge-danger !text-[10.5px]">
                    <AlertCircle className="w-3 h-3" /> 失败
                  </span>
                ) : (
                  <span className="yz-badge !text-[10.5px]">等待中</span>
                )}
              </div>
              <div className="text-[12.5px] font-medium text-text leading-snug line-clamp-2 mb-1.5">
                {d.topic.title}
              </div>
              <div className="text-[11px] text-text-muted">
                视角：{d.b2cAngleLabel || d.topic.angle || "—"}
              </div>
            </button>
          );
        })}
      </div>

      {/* 预览 */}
      <Card className="p-6 min-h-[500px]">
        {active ? (
          active.content ? (
            <article
              className="yz-prose"
              dangerouslySetInnerHTML={{
                __html: renderMarkdown(active.content),
              }}
            />
          ) : (
            <div className="flex flex-col items-center justify-center py-12 text-text-muted">
              <Loader2 className="w-6 h-6 animate-spin mb-2" />
              等待撰写中…
            </div>
          )
        ) : null}
      </Card>
    </StepShell>
  );
}

// =====================================================================
// 4. 合规润色（终稿）
// =====================================================================
function PolishSection({
  drafts,
  stage,
}: {
  drafts: ArticleDraft[];
  stage: AutopilotStage;
}) {
  const [activeId, setActiveId] = useState<string | null>(null);

  const polished = drafts.filter((d) => d.status === "done");
  const active = useMemo(() => {
    if (polished.length === 0) return null;
    const found = polished.find((d) => d.id === activeId);
    return found || polished[0];
  }, [polished, activeId]);

  const polishingCount = drafts.filter(
    (d) => d.status === "done" && !d.finalContent,
  ).length;

  const finalText = active?.finalContent || active?.content || "";
  const html = useMemo(() => renderMarkdown(finalText), [finalText]);

  if (polished.length === 0) {
    return (
      <StepShell
        title="合规润色"
        description="严谨性核查 + emoji 自然散布 + 重点高亮"
      >
        <Card className="p-6 flex flex-col items-center justify-center min-h-[280px]">
          <AlertCircle className="w-8 h-8 text-text-muted mb-3" />
          <div className="text-[14px] font-medium text-text mb-1">
            等待课件撰写完成
          </div>
        </Card>
      </StepShell>
    );
  }

  const copyOne = async () => {
    if (!active) return;
    try {
      await navigator.clipboard.writeText(finalText);
      toast.success("已复制当前课件");
    } catch {
      toast.error("复制失败");
    }
  };

  return (
    <StepShell
      title="合规润色"
      description={
        stage === "imaging"
          ? `正在做合规润色（${polishingCount} 篇排队中）…`
          : stage === "done"
            ? `已完成 ${polished.length} 篇 · 严谨性核查 + emoji + 高亮`
            : "严谨性核查 + emoji 自然散布 + 重点 ==高亮=="
      }
      meta={
        <div className="flex items-center gap-2">
          {stage === "imaging" && (
            <Badge variant="secondary" className="bg-brand-soft text-brand">
              <Wand2 className="w-3 h-3 mr-1" /> 润色中
            </Badge>
          )}
          {stage === "done" && (
            <Badge variant="secondary" className="bg-success-soft text-success">
              <CheckCircle2 className="w-3 h-3 mr-1" /> 全部完成
            </Badge>
          )}
          {active && (
            <Button size="sm" variant="outline" onClick={copyOne}>
              <Copy className="w-4 h-4 mr-2" /> 复制
            </Button>
          )}
        </div>
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-5">
        {/* 左侧列表 */}
        <Card className="p-3 max-h-[700px] overflow-y-auto">
          <ul className="space-y-1.5">
            {polished.map((d, idx) => {
              const isActive = d.id === active?.id;
              const done = !!d.finalContent;
              return (
                <li key={d.id}>
                  <button
                    type="button"
                    onClick={() => setActiveId(d.id)}
                    className={cn(
                      "w-full text-left rounded-md px-3 py-2 transition-colors",
                      isActive
                        ? "bg-brand-soft text-brand font-semibold"
                        : "hover:bg-surface-soft text-text",
                    )}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="yz-badge yz-badge-rose !text-[10.5px]">
                        第 {idx + 1} 篇
                      </span>
                      {done ? (
                        <Heart className="w-3 h-3 text-rose" />
                      ) : (
                        <Loader2 className="w-3 h-3 animate-spin text-text-muted" />
                      )}
                    </div>
                    <div className="text-[12px] leading-snug line-clamp-2">
                      {d.topic.title}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </Card>

        {/* 右侧预览 */}
        <Card className="p-6 min-h-[500px]">
          {active && (
            <article
              className="yz-prose"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          )}
        </Card>
      </div>
    </StepShell>
  );
}
