"use client";

import { ChangeEvent, DragEvent, useCallback, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { StepShell } from "@/components/step-shell";
import {
  ProductImage,
  ProductInfo,
  ProductProfile,
  UploadedDoc,
} from "@/lib/types";
import { uploadFile } from "@/lib/services";
import { toast } from "sonner";
import {
  FileText,
  ImageIcon,
  Loader2,
  RefreshCw,
  Trash2,
  Upload,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface Props {
  profile: ProductProfile | null;
  isExtracting: boolean;
  onExtractFromUploads: (
    docs: UploadedDoc[],
    images: ProductImage[],
  ) => Promise<void>;
  onUpdateProfile: (next: ProductProfile) => Promise<void>;
}

const DOC_ACCEPT = ".pdf,.doc,.docx,.txt,.md,.csv,.xls,.xlsx,.ppt,.pptx";
const IMG_ACCEPT = "image/*";

export function ProductStep({
  profile,
  isExtracting,
  onExtractFromUploads,
  onUpdateProfile,
}: Props) {
  const [pendingDocs, setPendingDocs] = useState<UploadedDoc[]>([]);
  const [pendingImages, setPendingImages] = useState<ProductImage[]>([]);
  const [docUploading, setDocUploading] = useState(false);
  const [imgUploading, setImgUploading] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [draftInfo, setDraftInfo] = useState<ProductInfo | null>(
    profile?.info ?? null,
  );

  const docInputRef = useRef<HTMLInputElement>(null);
  const imgInputRef = useRef<HTMLInputElement>(null);

  // 当 profile 变化（外部刷新），同步草稿
  if (profile && draftInfo === null) {
    setDraftInfo(profile.info);
  }

  const handleFiles = useCallback(
    async (files: FileList | File[], category: "doc" | "image") => {
      const list = Array.from(files);
      if (list.length === 0) return;
      if (category === "doc") setDocUploading(true);
      else setImgUploading(true);
      try {
        const results = await Promise.all(
          list.map((f) => uploadFile(f, category)),
        );
        if (category === "doc") {
          const docs = results.map((r) => ({
            url: r.url,
            name: r.name,
            size: r.size,
          }));
          setPendingDocs((prev) => [...prev, ...docs]);
          toast.success(`已上传 ${docs.length} 份文档`);
        } else {
          const imgs: ProductImage[] = results.map((r) => ({
            url: r.url,
            name: r.name,
          }));
          setPendingImages((prev) => [...prev, ...imgs]);
          toast.success(`已上传 ${imgs.length} 张产品图`);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "上传失败";
        toast.error(msg);
      } finally {
        if (category === "doc") setDocUploading(false);
        else setImgUploading(false);
      }
    },
    [],
  );

  const onDocDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (e.dataTransfer.files?.length) handleFiles(e.dataTransfer.files, "doc");
  };
  const onImgDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (e.dataTransfer.files?.length) handleFiles(e.dataTransfer.files, "image");
  };

  const onDocChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.length) handleFiles(e.target.files, "doc");
    e.target.value = "";
  };
  const onImgChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.length) handleFiles(e.target.files, "image");
    e.target.value = "";
  };

  const handleStartExtract = async () => {
    if (pendingDocs.length === 0 && pendingImages.length === 0) {
      toast.warning("请先至少上传一份产品文档或一张产品图");
      return;
    }
    await onExtractFromUploads(pendingDocs, pendingImages);
  };

  const handleUpdate = async () => {
    if (!profile || !draftInfo) return;
    setUpdating(true);
    try {
      await onUpdateProfile({
        ...profile,
        info: draftInfo,
      });
      toast.success("已根据修改后的资料重跑下游环节");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "更新失败";
      toast.error(msg);
    } finally {
      setUpdating(false);
    }
  };

  const removePendingDoc = (idx: number) =>
    setPendingDocs((prev) => prev.filter((_, i) => i !== idx));
  const removePendingImage = (idx: number) =>
    setPendingImages((prev) => prev.filter((_, i) => i !== idx));

  const showProfile = profile !== null;

  return (
    <StepShell
      title="产品资料"
      description="上传文档与产品图，AI 将自动识别并整理为可用于下游写作的产品档案。"
    >
      {/* 上传区 */}
      {!showProfile && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* 文档上传 */}
          <div
            onDrop={onDocDrop}
            onDragOver={(e) => e.preventDefault()}
            className="yz-card border-dashed border-2 border-[var(--border)] rounded-xl p-6 hover:border-[var(--text)] transition-colors"
          >
            <div className="flex items-center gap-2 mb-2">
              <FileText className="size-4 text-[var(--text)]" />
              <span className="font-medium">产品文档</span>
              <Badge variant="outline" className="text-[11px]">
                可多选
              </Badge>
            </div>
            <p className="text-sm text-[var(--text-soft)] mb-3 leading-relaxed">
              支持 PDF / Word / Excel / TXT / Markdown / PPT，单个 ≤ 20MB
            </p>
            <input
              ref={docInputRef}
              type="file"
              hidden
              multiple
              accept={DOC_ACCEPT}
              onChange={onDocChange}
            />
            <Button
              variant="outline"
              size="sm"
              onClick={() => docInputRef.current?.click()}
              disabled={docUploading}
            >
              {docUploading ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" />
                  上传中
                </>
              ) : (
                <>
                  <Upload className="size-3.5" />
                  选择文档
                </>
              )}
            </Button>
            {pendingDocs.length > 0 && (
              <ul className="mt-4 space-y-1.5">
                {pendingDocs.map((d, i) => (
                  <li
                    key={d.url}
                    className="flex items-center justify-between text-xs bg-[var(--surface-soft)] rounded px-2 py-1.5"
                  >
                    <span className="truncate flex-1 mr-2">{d.name}</span>
                    <span className="text-[var(--text-soft)] mr-2">
                      {(d.size / 1024).toFixed(1)}KB
                    </span>
                    <button
                      onClick={() => removePendingDoc(i)}
                      className="text-[var(--text-soft)] hover:text-[var(--rose)]"
                    >
                      <Trash2 className="size-3" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* 产品图上传 */}
          <div
            onDrop={onImgDrop}
            onDragOver={(e) => e.preventDefault()}
            className="yz-card border-dashed border-2 border-[var(--border)] rounded-xl p-6 hover:border-[var(--text)] transition-colors"
          >
            <div className="flex items-center gap-2 mb-2">
              <ImageIcon className="size-4 text-[var(--brand)]" />
              <span className="font-medium">产品图片</span>
              <Badge variant="outline" className="text-[11px]">
                可多选
              </Badge>
            </div>
            <p className="text-sm text-[var(--text-soft)] mb-3 leading-relaxed">
              用作软文中的产品实拍图，AI 会智能选择穿插位置
            </p>
            <input
              ref={imgInputRef}
              type="file"
              hidden
              multiple
              accept={IMG_ACCEPT}
              onChange={onImgChange}
            />
            <Button
              variant="outline"
              size="sm"
              onClick={() => imgInputRef.current?.click()}
              disabled={imgUploading}
            >
              {imgUploading ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" />
                  上传中
                </>
              ) : (
                <>
                  <Upload className="size-3.5" />
                  选择图片
                </>
              )}
            </Button>
            {pendingImages.length > 0 && (
              <div className="mt-4 grid grid-cols-3 gap-2">
                {pendingImages.map((img, i) => (
                  <div
                    key={img.url}
                    className="relative aspect-square rounded-md overflow-hidden bg-[var(--surface-soft)] group"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={img.url}
                      alt={img.name}
                      className="w-full h-full object-cover"
                    />
                    <button
                      onClick={() => removePendingImage(i)}
                      className="absolute top-1 right-1 bg-[var(--text)]/80 text-[var(--surface)] rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      <Trash2 className="size-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 开始识别按钮 */}
      {!showProfile && (
        <div className="mt-6 flex justify-end">
          <Button
            size="lg"
            onClick={handleStartExtract}
            disabled={isExtracting || (pendingDocs.length === 0 && pendingImages.length === 0)}
            className="bg-[var(--text)] hover:bg-[var(--text)]/90"
          >
            {isExtracting ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                AI 识别中...
              </>
            ) : (
              <>开始识别 · 自动跑完全流程</>
            )}
          </Button>
        </div>
      )}

      {/* 产品档案展示 */}
      {showProfile && profile && draftInfo && (
        <div className="space-y-5">
          {/* 总结 */}
          <Card className="yz-card p-5 bg-[var(--surface-soft)] border-[var(--border)]">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <span className="text-xs uppercase tracking-wider text-[var(--brand)] font-semibold">
                  产品档案 · 主编笔触
                </span>
              </div>
              <div className="flex flex-wrap gap-1">
                {profile.sourceDocs.map((d) => (
                  <Badge key={d.url} variant="secondary" className="text-[10px]">
                    <FileText className="size-3" />
                    {d.name}
                  </Badge>
                ))}
              </div>
            </div>
            <p className="text-[15px] leading-[1.85] font-serif text-[var(--text)] whitespace-pre-wrap">
              {profile.summary || "（未生成总结）"}
            </p>
          </Card>

          {/* 产品图 */}
          {profile.images.length > 0 && (
            <div>
              <Label className="text-xs uppercase tracking-wider text-[var(--brand)] mb-2 block">
                产品实拍图（{profile.images.length} 张 · 终稿润色时自动穿插）
              </Label>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2">
                {profile.images.map((img) => (
                  <div
                    key={img.url}
                    className="aspect-square rounded-md overflow-hidden bg-[var(--surface-soft)]"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={img.url}
                      alt={img.name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 字段编辑 */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FieldRow
              label="产品名称"
              value={draftInfo.name}
              onChange={(v) => setDraftInfo({ ...draftInfo, name: v })}
            />
            <FieldRow
              label="价格区间"
              value={draftInfo.priceRange}
              onChange={(v) => setDraftInfo({ ...draftInfo, priceRange: v })}
            />
            <FieldArea
              label="核心功能"
              value={draftInfo.features}
              onChange={(v) => setDraftInfo({ ...draftInfo, features: v })}
              className="md:col-span-2"
            />
            <FieldArea
              label="核心卖点"
              value={draftInfo.sellingPoints}
              onChange={(v) => setDraftInfo({ ...draftInfo, sellingPoints: v })}
              className="md:col-span-2"
            />
            <FieldRow
              label="目标人群"
              value={draftInfo.audience}
              onChange={(v) => setDraftInfo({ ...draftInfo, audience: v })}
              className="md:col-span-2"
            />
            <FieldArea
              label="补充信息"
              value={draftInfo.extra}
              onChange={(v) => setDraftInfo({ ...draftInfo, extra: v })}
              className="md:col-span-2"
            />
          </div>

          {/* 操作 */}
          <div
            className={cn(
              "flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-4",
              "border-t border-dashed border-[var(--border)]",
            )}
          >
            <p className="text-xs text-[var(--text-soft)]">
              修改任何字段后点击「更新资料」，将暂停当前自动化进度并基于新资料重跑选题、软文、配图。
            </p>
            <Button
              onClick={handleUpdate}
              disabled={updating || isExtracting}
              className="bg-[var(--rose)] hover:bg-[var(--rose)]/90"
            >
              {updating ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  正在重跑...
                </>
              ) : (
                <>
                  <RefreshCw className="size-4" />
                  更新资料 · 重跑全流程
                </>
              )}
            </Button>
          </div>
        </div>
      )}
    </StepShell>
  );
}

function FieldRow({
  label,
  value,
  onChange,
  className,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label className="text-xs text-[var(--text-soft)]">{label}</Label>
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="bg-[var(--surface)] border-[var(--border)]"
      />
    </div>
  );
}

function FieldArea({
  label,
  value,
  onChange,
  className,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label className="text-xs text-[var(--text-soft)]">{label}</Label>
      <Textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={2}
        className="bg-[var(--surface)] border-[var(--border)] resize-none"
      />
    </div>
  );
}
