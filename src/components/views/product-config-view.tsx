"use client";

import { useState, useRef, useCallback } from "react";
import {
  UploadCloud,
  FileSpreadsheet,
  Download,
  AlertCircle,
  CheckCircle2,
  Loader2,
  X,
} from "lucide-react";

type ProcessingStatus =
  | "idle"
  | "uploading"
  | "processing"
  | "success"
  | "error";

interface ProcessingResult {
  downloadUrl: string;
  fileName: string;
  stats: {
    totalRows: number;
    sheets: string[];
  };
}

export function ProductConfigView() {
  const [status, setStatus] = useState<ProcessingStatus>("idle");
  const [error, setError] = useState<string>("");
  const [result, setResult] = useState<ProcessingResult | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const reset = useCallback(() => {
    setStatus("idle");
    setError("");
    setResult(null);
    setSelectedFile(null);
    // 清空 file input value，确保再次选择同一文件时仍能触发 onChange
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }, []);

  const handleFile = useCallback((file: File) => {
    // Validate file format
    const validExts = [".xlsx", ".xls"];
    const ext = file.name.substring(file.name.lastIndexOf(".")).toLowerCase();
    if (!validExts.includes(ext)) {
      setStatus("error");
      setError("请上传 .xlsx/.xls 格式的 Excel 文件");
      return;
    }
    setSelectedFile(file);
    setStatus("idle");
    setError("");
    setResult(null);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      setDragOver(false);
      const file = e.dataTransfer.files[0];
      if (file) handleFile(file);
    },
    [handleFile]
  );

  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) handleFile(file);
    },
    [handleFile]
  );

  const processFile = useCallback(async () => {
    if (!selectedFile) return;
    setStatus("uploading");
    setError("");

    try {
      const formData = new FormData();
      formData.append("file", selectedFile);

      setStatus("processing");

      const res = await fetch("/api/product-config", {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "处理失败，请重试");
      }

      // Get the blob for download
      const blob = await res.blob();
      const contentDisposition = res.headers.get("Content-Disposition");
      let fileName = "产品设置表.xlsx";
      if (contentDisposition) {
        const match = contentDisposition.match(/filename\*?=(?:UTF-8'')?["']?([^"']+)/);
        if (match) fileName = decodeURIComponent(match[1]);
      }

      const downloadUrl = URL.createObjectURL(blob);

      // Parse stats from header
      const statsHeader = res.headers.get("X-Processing-Stats");
      const stats = statsHeader
        ? JSON.parse(statsHeader)
        : { totalRows: 0, sheets: ["常规链接设置表", "省钱日链接设置表", "员工内购链接设置表", "员工佣金设置表"] };

      setResult({ downloadUrl, fileName, stats });
      setStatus("success");
    } catch (err: unknown) {
      setStatus("error");
      setError(err instanceof Error ? err.message : "处理失败，请重试");
    }
  }, [selectedFile]);

  const handleDownload = useCallback(() => {
    if (!result) return;
    const link = document.createElement("a");
    link.href = result.downloadUrl;
    link.download = result.fileName;
    link.click();
  }, [result]);

  return (
    <div className="py-2">
      {/* 标题区 */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-text">产品设置表自动生成</h1>
        <p className="text-sm text-text-soft mt-1">
          上传原始产品数据 Excel，自动生成包含 4 个业务工作表的标准化配置文件
        </p>
      </div>

      {/* 主卡片 */}
      <div className="bg-white border border-border rounded-[14px] shadow-sm p-6 mb-6">
        {/* 步骤提示 */}
        <div className="flex items-center gap-3 mb-5">
          <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-brand-soft text-brand text-sm font-bold">
            1
          </div>
          <span className="text-sm font-medium text-text">上传原始产品数据文件</span>
        </div>

        {/* 拖拽上传区 */}
        <div
          className={`relative border-2 border-dashed rounded-xl p-8 text-center transition-colors ${
            dragOver
              ? "border-brand bg-brand-soft/30"
              : selectedFile
              ? "border-success/40 bg-success-soft/20"
              : "border-border-soft hover:border-brand/40 hover:bg-brand-soft/10"
          }`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls"
            onChange={handleInputChange}
            className="hidden"
          />

          {selectedFile ? (
            <div className="flex flex-col items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-success-soft flex items-center justify-center">
                <FileSpreadsheet className="w-6 h-6 text-success" />
              </div>
              <div>
                <p className="text-sm font-medium text-text">{selectedFile.name}</p>
                <p className="text-xs text-text-muted mt-0.5">
                  {(selectedFile.size / 1024).toFixed(1)} KB
                </p>
              </div>
              <button
                onClick={() => fileInputRef.current?.click()}
                className="text-xs text-brand hover:underline"
              >
                更换文件
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-surface-soft flex items-center justify-center">
                <UploadCloud className="w-6 h-6 text-text-muted" />
              </div>
              <div>
                <p className="text-sm text-text-soft">
                  拖拽文件至此处，或
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="text-brand hover:underline ml-1"
                  >
                    点击上传
                  </button>
                </p>
                <p className="text-xs text-text-muted mt-1">
                  支持 .xlsx / .xls 格式，单次最多 500 行数据
                </p>
              </div>
            </div>
          )}
        </div>

        {/* 必填字段提示 */}
        <div className="mt-4 p-3 bg-surface-soft rounded-lg">
          <p className="text-xs text-text-soft font-medium mb-1.5">必填字段：</p>
          <div className="flex flex-wrap gap-1.5">
            {["OA产品名称", "绑定数量", "会员价", "活动价", "结算方案"].map(
              (field) => (
                <span
                  key={field}
                  className="inline-flex items-center px-2 py-0.5 rounded text-xs bg-white border border-border-soft text-text-soft"
                >
                  {field}
                </span>
              )
            )}
          </div>
          <p className="text-xs text-text-muted mt-1.5">
            结算方案可选值：伊匠普通结算、不参与任何结算、B2C 结算、B2C-Pro 结算
          </p>
        </div>

        {/* 开始处理按钮 */}
        {selectedFile && status === "idle" && (
          <div className="mt-5 flex justify-end">
            <button
              onClick={processFile}
              className="inline-flex items-center gap-2 px-6 py-2.5 bg-brand text-white rounded-lg text-sm font-medium hover:bg-brand/90 transition-colors"
            >
              <FileSpreadsheet className="w-4 h-4" />
              开始生成
            </button>
          </div>
        )}

        {/* 处理中状态 */}
        {(status === "uploading" || status === "processing") && (
          <div className="mt-5 flex items-center justify-center gap-3 py-4">
            <Loader2 className="w-5 h-5 text-brand animate-spin" />
            <span className="text-sm text-text-soft">
              {status === "uploading" ? "正在上传文件..." : "正在处理数据，请稍候..."}
            </span>
          </div>
        )}
      </div>

      {/* 成功结果卡片 */}
      {status === "success" && result && (
        <div className="bg-white border border-success/30 rounded-[14px] shadow-sm p-6">
          <div className="flex items-start gap-4">
            <div className="w-10 h-10 rounded-xl bg-success-soft flex items-center justify-center flex-shrink-0">
              <CheckCircle2 className="w-5 h-5 text-success" />
            </div>
            <div className="flex-1 min-w-0">
              <h3 className="text-base font-semibold text-text mb-1">
                生成完成
              </h3>
              <p className="text-sm text-text-soft mb-3">
                已处理 {result.stats.totalRows} 条产品数据，生成 {result.stats.sheets.length} 个工作表
              </p>
              <div className="flex flex-wrap gap-1.5 mb-4">
                {result.stats.sheets.map((sheet) => (
                  <span
                    key={sheet}
                    className="inline-flex items-center px-2.5 py-1 rounded-md text-xs bg-brand-soft text-brand font-medium"
                  >
                    {sheet}
                  </span>
                ))}
              </div>
              <div className="flex items-center gap-3">
                <button
                  onClick={handleDownload}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-success text-white rounded-lg text-sm font-medium hover:bg-success/90 transition-colors"
                >
                  <Download className="w-4 h-4" />
                  下载文件
                </button>
                <button
                  onClick={reset}
                  className="inline-flex items-center gap-2 px-4 py-2.5 border border-border rounded-lg text-sm text-text-soft hover:border-brand hover:text-brand transition-colors"
                >
                  继续上传
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 错误提示 */}
      {status === "error" && (
        <div className="bg-white border border-danger/30 rounded-[14px] shadow-sm p-6">
          <div className="flex items-start gap-4">
            <div className="w-10 h-10 rounded-xl bg-danger-soft flex items-center justify-center flex-shrink-0">
              <AlertCircle className="w-5 h-5 text-danger" />
            </div>
            <div className="flex-1 min-w-0">
              <h3 className="text-base font-semibold text-text mb-1">处理失败</h3>
              <p className="text-sm text-text-soft mb-4 whitespace-pre-wrap">
                {error}
              </p>
              <div className="flex items-center gap-3">
                <button
                  onClick={reset}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-brand text-white rounded-lg text-sm font-medium hover:bg-brand/90 transition-colors"
                >
                  重新上传
                </button>
                {selectedFile && (
                  <button
                    onClick={processFile}
                    className="inline-flex items-center gap-2 px-4 py-2.5 border border-border rounded-lg text-sm text-text-soft hover:border-brand hover:text-brand transition-colors"
                  >
                    重试
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 功能说明卡片 */}
      <div className="mt-6 bg-white border border-border rounded-[14px] shadow-sm p-6">
        <h3 className="text-sm font-semibold text-text mb-3">输出说明</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {[
            {
              title: "常规链接设置表",
              desc: "根据结算方案添加【品质精选】或【1.0引流品】前缀",
              icon: "📋",
            },
            {
              title: "省钱日链接设置表",
              desc: "添加【周三省钱日】前缀，自动计算优惠金额",
              icon: "💰",
            },
            {
              title: "员工内购链接设置表",
              desc: "添加【员工购买】前缀，按结算方案计算内购价",
              icon: "🏠",
            },
            {
              title: "员工佣金设置表",
              desc: "添加【员工推广佣金兑换】前缀，自动计算佣金价",
              icon: "💵",
            },
          ].map((item) => (
            <div
              key={item.title}
              className="flex items-start gap-3 p-3 rounded-lg bg-surface-soft"
            >
              <span className="text-lg flex-shrink-0">{item.icon}</span>
              <div>
                <p className="text-sm font-medium text-text">{item.title}</p>
                <p className="text-xs text-text-muted mt-0.5">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
