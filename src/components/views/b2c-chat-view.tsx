"use client";

import { useState, useMemo, useRef } from "react";
import type {
  ArticleDraft,
  AutopilotStage,
  B2cChatAngleKey,
  B2cChatStepKey,
  ProductInfo,
  UploadedDoc,
} from "@/lib/types";
import {
  B2C_CHAT_ANGLES,
  B2C_CHAT_STEPS,
  b2cChatAngleLabel,
} from "@/lib/types";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { StepShell } from "@/components/step-shell";
import { renderMarkdown } from "@/lib/markdown";
import { uploadFile } from "@/lib/services";
import { toast } from "sonner";
import {
  Upload,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Copy,
  MessageCircle,
  BookOpen,
  Wand2,
  FileText,
} from "lucide-react";

// =====================================================================
// B2cChatView — full auto pipeline view for b2c_chat_6 mode
// =====================================================================
interface B2cChatViewProps {
  step: B2cChatStepKey;
  drafts: ArticleDraft[];
  uploadedDocs: UploadedDoc[];
  knowledgeMarkdown: string;
  productName: string;
  stage: AutopilotStage;
  stageMessage: string;
  onLaunch: (docs: UploadedDoc[]) => Promise<void>;
}

export function B2cChatView({
  step,
  drafts,
  uploadedDocs,
  knowledgeMarkdown,
  productName,
  stage,
  stageMessage,
  onLaunch,
}: B2cChatViewProps) {
  const productInfo: ProductInfo | null = productName
    ? { name: productName, features: "", sellingPoints: "", audience: "", priceRange: "", extra: "" }
    : null;
  if (step === "product") {
    return (
      <ProductSection
        stage={stage}
        stageMessage={stageMessage}
        productInfo={productInfo}
        uploadedDocs={uploadedDocs}
        onLaunch={onLaunch}
      />
    );
  }
  if (step === "knowledge") {
    return <KnowledgeSection productSummary={knowledgeMarkdown} stage={stage} />;
  }
  if (step === "chat") {
    return <ScriptsSection drafts={drafts} stage={stage} />;
  }
  if (step === "polish") {
    return <PolishSection drafts={drafts} stage={stage} />;
  }
  return null;
}

// =====================================================================
// 1. 产品资料（上传）
// =====================================================================
function ProductSection({
  stage,
  stageMessage,
  productInfo,
  uploadedDocs,
  onLaunch,
}: {
  stage: AutopilotStage;
  stageMessage: string;
  productInfo: ProductInfo | null;
  uploadedDocs: UploadedDoc[];
  onLaunch: (docs: UploadedDoc[]) => Promise<void>;
}) {
  const [pendingDocs, setPendingDocs] = useState<UploadedDoc[]>([]);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isRunning = stage !== "idle" && stage !== "done" && stage !== "failed";

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files?.length) return;
    if (pendingDocs.length + files.length > 10) {
      toast.error("最多上传 10 个文档");
      return;
    }
    setUploading(true);
    try {
      const uploaded: UploadedDoc[] = [];
      for (const f of Array.from(files)) {
        const res = await uploadFile(f, "doc");
        uploaded.push({ name: res.name, url: res.url, size: f.size });
      }
      setPendingDocs((prev) => [...prev, ...uploaded]);
      toast.success(`已上传 ${uploaded.length} 个文档`);
    } catch {
      toast.error("文档上传失败");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleRemoveDoc = (idx: number) => {
    setPendingDocs((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleStart = () => {
    if (pendingDocs.length === 0 && uploadedDocs.length === 0) {
      toast.error("请先上传至少 1 个产品文档");
      return;
    }
    onLaunch(pendingDocs.length > 0 ? pendingDocs : uploadedDocs);
  };

  const existingDocs = uploadedDocs.length > 0 ? uploadedDocs : pendingDocs;

  return (
    <StepShell
      title="产品资料"
      description="上传产品文档（最多 10 个），启动后全自动完成后续步骤"
    >
      <Card className="p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-[14px] font-semibold text-text">
            产品文档（{existingDocs.length}/10）
          </h3>
          {(stage === "idle" || !productInfo) && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.doc,.docx,.txt,.md"
                multiple
                className="hidden"
                onChange={handleFileChange}
                disabled={uploading || isRunning}
              />
              <Button
                size="sm"
                variant="outline"
                disabled={uploading || isRunning}
                onClick={() => fileInputRef.current?.click()}
              >
                {uploading ? (
                  <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                ) : (
                  <Upload className="w-4 h-4 mr-1.5" />
                )}
                {uploading ? "上传中…" : "添加文档"}
              </Button>
            </>
          )}
        </div>
        {existingDocs.length > 0 ? (
          <ul className="space-y-2 mb-4">
            {existingDocs.map((d, idx) => (
              <li
                key={idx}
                className="flex items-center gap-2 px-3 py-2 rounded-lg bg-surface-soft"
              >
                <FileText className="w-4 h-4 text-brand" />
                <span className="text-[13px] text-text flex-1 truncate">
                  {d.name}
                </span>
                {stage === "idle" && !isRunning && (
                  <button
                    type="button"
                    onClick={() => handleRemoveDoc(idx)}
                    className="text-text-muted hover:text-danger text-[12px]"
                  >
                    移除
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : null}
        {!productInfo && existingDocs.length > 0 && stage === "idle" && (
          <Button onClick={handleStart} className="w-full">
            <MessageCircle className="w-4 h-4 mr-2" />
            开始生成私聊话术
          </Button>
        )}
        {productInfo && (
          <div className="mt-3 px-3 py-2 rounded-lg bg-success-soft text-success text-[13px] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            产品资料已识别，共 {existingDocs.length} 个文档
          </div>
        )}
        {stage !== "idle" && !productInfo && (
          <div className="flex items-center gap-2 text-brand text-[13px] mt-3">
            <Loader2 className="w-4 h-4 animate-spin" />
            {stageMessage || "正在提取产品知识库…"}
          </div>
        )}
      </Card>
    </StepShell>
  );
}

// =====================================================================
// 2. 知识库提取
// =====================================================================
function KnowledgeSection({
  productSummary,
  stage,
}: {
  productSummary: string | null;
  stage: AutopilotStage;
}) {
  const html = useMemo(
    () => (productSummary ? renderMarkdown(productSummary) : ""),
    [productSummary],
  );

  const [copied, setCopied] = useState(false);
  const handleCopy = async () => {
    if (!productSummary) return;
    try {
      await navigator.clipboard.writeText(productSummary);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("复制失败");
    }
  };

  return (
    <StepShell
      title="知识库提取"
      description="7 维度结构化产品知识库"
      meta={
        productSummary ? (
          <Button size="sm" variant="outline" onClick={handleCopy}>
            <Copy className="w-4 h-4 mr-1.5" />
            {copied ? "已复制" : "复制"}
          </Button>
        ) : null
      }
    >
      <Card className="p-6 min-h-[200px]">
        {!productSummary ? (
          <div className="flex flex-col items-center justify-center py-8 text-text-muted">
            {stage === "extracting" ? (
              <>
                <Loader2 className="w-8 h-8 animate-spin mb-3 text-brand" />
                <div className="text-[14px] font-medium text-text mb-1">
                  正在提取知识库…
                </div>
              </>
            ) : (
              <>
                <BookOpen className="w-8 h-8 mb-3" />
                <div className="text-[14px] font-medium text-text">
                  暂无知识库
                </div>
                <div className="text-[12px]">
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
// 3. 私聊群发话术（6 条）
// =====================================================================
function ScriptsSection({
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
        title="私聊群发话术"
        description="6 条独立话术 · 6 步框架 · 每条 ≥2000 字"
      >
        <Card className="p-6 flex flex-col items-center justify-center min-h-[280px]">
          {stage === "topicing" || stage === "extracting" ? (
            <>
              <Loader2 className="w-8 h-8 text-brand animate-spin mb-3" />
              <div className="text-[14px] font-medium text-text mb-1">
                正在准备话术框架…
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
      title="私聊群发话术"
      description={`已完成 ${doneCount} / ${drafts.length} 条 · 6 条独立话术 · 每条 ≥2000 字`}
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
      {/* 3 条话术平铺 */}
      <div className="space-y-5">
        <div>
          <div className="flex items-center gap-2 mb-3">
            <span className="yz-badge yz-badge-brand !text-[11px]">
              6 条独立私聊话术
            </span>
            <span className="text-[11px] text-text-muted">
              6 步框架 · 每条 ≥2000 字
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-2">
            {drafts.map((d, idx) => (
              <ScriptCard
                key={d.id}
                draft={d}
                idx={idx}
                isActive={d.id === active?.id}
                onClick={() => setActiveId(d.id)}
              />
            ))}
          </div>
        </div>
      </div>

      {/* 预览 */}
      <Card className="p-6 mt-4 min-h-[360px]">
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

function ScriptCard({
  draft,
  idx,
  isActive,
  onClick,
}: {
  draft: ArticleDraft;
  idx: number;
  isActive: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "text-left rounded-lg border p-3 transition-all",
        isActive
          ? "border-brand bg-brand-soft/40 shadow-sm"
          : "border-border bg-surface hover:border-brand-soft",
      )}
    >
      <div className="flex items-center justify-between mb-1.5">
        <span className="yz-badge yz-badge-brand !text-[10.5px]">
          第 {idx + 1} 条
        </span>
        {draft.status === "done" ? (
          <span className="yz-badge yz-badge-success !text-[10.5px]">
            <CheckCircle2 className="w-3 h-3" /> 已完成
          </span>
        ) : draft.status === "writing" ? (
          <span className="yz-badge yz-badge-brand !text-[10.5px]">
            <Loader2 className="w-3 h-3 animate-spin" /> 撰写中
          </span>
        ) : draft.status === "failed" ? (
          <span className="yz-badge yz-badge-danger !text-[10.5px]">
            <AlertCircle className="w-3 h-3" /> 失败
          </span>
        ) : (
          <span className="yz-badge !text-[10.5px]">等待中</span>
        )}
      </div>
      <div className="text-[12.5px] font-medium text-text leading-snug line-clamp-2 mb-1.5">
        {draft.topic.title}
      </div>
      <div className="text-[11px] text-text-muted">
        视角：{draft.b2cChatAngleLabel || draft.topic.angle || "—"}
      </div>
    </button>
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
        description="广告法合规 + 风控词规避 + 语句润色 + emoji 散布"
      >
        <Card className="p-6 flex flex-col items-center justify-center min-h-[280px]">
          <AlertCircle className="w-8 h-8 text-text-muted mb-3" />
          <div className="text-[14px] font-medium text-text mb-1">
            等待话术撰写完成
          </div>
        </Card>
      </StepShell>
    );
  }

  const copyOne = async () => {
    if (!active) return;
    try {
      await navigator.clipboard.writeText(finalText);
      toast.success("已复制当前话术");
    } catch {
      toast.error("复制失败");
    }
  };

  return (
    <StepShell
      title="合规润色"
      description={
        stage === "imaging"
          ? `正在做合规润色（${polishingCount} 条排队中）…`
          : stage === "done"
            ? `已完成 ${polished.length} 条 · 合规校验 + 润色`
            : "广告法合规 + 风控词规避 + 语句润色 + emoji 散布"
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
        <Card className="p-3 max-h-[600px] overflow-y-auto">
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
                      <span className="yz-badge yz-badge-brand !text-[10.5px]">
                        第 {idx + 1} 条
                      </span>
                      {done ? (
                        <CheckCircle2 className="w-3 h-3 text-success" />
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
        <Card className="p-6 min-h-[400px]">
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
