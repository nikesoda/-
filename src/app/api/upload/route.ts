import { NextRequest, NextResponse } from "next/server";
import { S3Storage } from "coze-coding-dev-sdk";

export const runtime = "nodejs";
export const maxDuration = 60;

const storage = new S3Storage({
  endpointUrl: process.env.COZE_BUCKET_ENDPOINT_URL,
  accessKey: "",
  secretKey: "",
  bucketName: process.env.COZE_BUCKET_NAME,
  region: "cn-beijing",
});

const SAFE_NAME_RE = /[^a-zA-Z0-9._\-/]/g;

function safeFileName(original: string, category: "doc" | "image"): string {
  const dotIdx = original.lastIndexOf(".");
  const rawExt = dotIdx >= 0 ? original.slice(dotIdx + 1) : "";
  const ext = rawExt.replace(SAFE_NAME_RE, "").toLowerCase().slice(0, 8) || (category === "image" ? "png" : "bin");
  // 直接生成短的随机名，避免中文文件名被处理后变空
  const ts = Date.now().toString(36);
  const rnd = Math.random().toString(36).slice(2, 8);
  return `yijiang/${category}/${ts}_${rnd}.${ext}`;
}

export async function POST(request: NextRequest) {
  try {
    const fd = await request.formData();
    const file = fd.get("file");
    const categoryRaw = fd.get("category");
    const category = categoryRaw === "image" ? "image" : "doc";

    if (!file || !(file instanceof Blob)) {
      return NextResponse.json({ success: false, error: "缺少文件" }, { status: 400 });
    }

    const ab = await file.arrayBuffer();
    const buffer = Buffer.from(ab);
    const fileName = safeFileName((file as File).name || `${category}.bin`, category);
    const contentType = (file as File).type || (category === "image" ? "image/png" : "application/octet-stream");

    const key = await storage.uploadFile({
      fileContent: buffer,
      fileName,
      contentType,
    });

    const url = await storage.generatePresignedUrl({ key, expireTime: 60 * 60 * 24 * 7 });
    return NextResponse.json({ success: true, url, key, name: (file as File).name, size: buffer.length });
  } catch (err) {
    const message = err instanceof Error ? err.message : "上传失败";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
