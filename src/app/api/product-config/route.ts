import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";

/* ───── Types ───── */
interface RawRow {
  "OA 产品名称": string;
  绑定数量: number;
  会员价: number;
  活动价: number;
  结算方案: string;
}

type SettlementPlan = "伊匠普通结算" | "不参与任何结算" | "B2C 结算" | "B2C-Pro 结算";
const VALID_PLANS: SettlementPlan[] = ["伊匠普通结算", "不参与任何结算", "B2C 结算", "B2C-Pro 结算"];

const REQUIRED_COLS = ["OA 产品名称", "绑定数量", "会员价", "活动价", "结算方案"];

/* ───── Helpers ───── */

/** Remove prefix code like "DF6266 " from product name */
function removePrefix(name: string): string {
  // Match alphanumeric prefix at the start followed by a space
  return name.replace(/^[A-Za-z]+\d+\s+/, "");
}

/** Extract common name by removing flavor/color/size/spec differences */
function extractCommonName(cleanName: string): string {
  // Remove common spec patterns: taste/口味, color/颜色, capacity/容量, size/规格
  // Strategy: remove trailing spec descriptors in parentheses or after certain keywords
  let common = cleanName;

  // Remove taste patterns: 草莓味, 蜜桃味, 葡萄味, 柠檬味, etc.
  common = common.replace(
    /(草莓|蜜桃|葡萄|柠檬|橙子|蓝莓|芒果|西瓜|苹果|香蕉|椰子|巧克力|香草|抹茶|薄荷|玫瑰|薰衣草|绿茶|白茶|红茶|茉莉|桂花|蜂蜜|牛奶|燕麦|红豆|绿豆|黑豆|芝麻|核桃|杏仁|栗子)味/g,
    ""
  );

  // Remove color patterns: 红色, 蓝色, etc. or 红, 蓝, etc. before spec
  common = common.replace(
    /(粉色|红色|蓝色|绿色|黄色|紫色|白色|黑色|灰色|橙色|棕色|金色|银色|浅蓝|深蓝|浅绿|深绿|浅粉|深粉|薰衣草紫|樱花粉|天空蓝|薄荷绿|蜜桃粉)/g,
    ""
  );

  // Remove capacity/size patterns: 45g/盒, 100ml, 200ml/瓶, etc.
  common = common.replace(/\s*\d+(\.\d+)?\s*(ml|mL|ML|g|G|kg|KG|L|片|粒|颗|支|瓶|盒|包|袋|只|条|套|件|次|张|罐|桶|杯|枚|贴|锭|泵|泵头|喷|滴|管|泵式)\S*/g, "");

  // Remove spec patterns like 45g/盒, 100ml/瓶, etc.
  common = common.replace(/\/\S+/g, "");

  // Clean up extra spaces
  common = common.replace(/\s+/g, "").replace(/ +$/, "");

  return common || "无";
}

/** Compute longest common prefix of an array of strings */
function longestCommonPrefix(strings: string[]): string {
  if (strings.length === 0) return "";
  if (strings.length === 1) return strings[0];
  let prefix = strings[0];
  for (let i = 1; i < strings.length; i++) {
    while (!strings[i].startsWith(prefix)) {
      prefix = prefix.slice(0, -1);
      if (prefix === "") return "";
    }
  }
  return prefix;
}

/** Compute common names for all rows (group by shared core name OR shared prefix code) */
function computeCommonNames(oaNames: string[], cleanNames: string[]): string[] {
  const n = cleanNames.length;

  // Extract prefix codes from OA names (e.g. "DF6279" from "DF6279 朴西 ...")
  const prefixCodes = oaNames.map((name) => {
    const match = name.match(/^([A-Za-z]+\d+)\s+/);
    return match ? match[1] : null;
  });

  // Compute core names via extractCommonName (removes taste/color/size patterns)
  const coreNames = cleanNames.map(extractCommonName);

  // Union-Find to merge groups
  const parent = Array.from({ length: n }, (_, i) => i);
  function find(x: number): number {
    if (parent[x] !== x) parent[x] = find(parent[x]);
    return parent[x];
  }
  function union(a: number, b: number) {
    parent[find(a)] = find(b);
  }

  // Merge items with same core name
  const coreGroupMap = new Map<string, number[]>();
  coreNames.forEach((core, i) => {
    const list = coreGroupMap.get(core) || [];
    list.push(i);
    coreGroupMap.set(core, list);
  });
  for (const indices of coreGroupMap.values()) {
    if (indices.length > 1) {
      for (let i = 1; i < indices.length; i++) union(indices[0], indices[i]);
    }
  }

  // Merge items with same prefix code
  const prefixGroupMap = new Map<string, number[]>();
  prefixCodes.forEach((code, i) => {
    if (code) {
      const list = prefixGroupMap.get(code) || [];
      list.push(i);
      prefixGroupMap.set(code, list);
    }
  });
  for (const indices of prefixGroupMap.values()) {
    if (indices.length > 1) {
      for (let i = 1; i < indices.length; i++) union(indices[0], indices[i]);
    }
  }

  // Build final groups
  const finalGroups = new Map<number, number[]>();
  for (let i = 0; i < n; i++) {
    const root = find(i);
    const list = finalGroups.get(root) || [];
    list.push(i);
    finalGroups.set(root, list);
  }

  // Determine common name for each group using longest common prefix
  const result: string[] = Array(n).fill("无");
  for (const indices of finalGroups.values()) {
    if (indices.length > 1) {
      const groupCleanNames = indices.map((i) => cleanNames[i]);
      const commonName = longestCommonPrefix(groupCleanNames).trim();
      for (const i of indices) {
        result[i] = commonName || "无";
      }
    }
  }

  return result;
}

/** Round to 2 decimal places */
function r2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Round UP to 1 decimal place (e.g. 3.83 → 3.9) */
function ceil1(n: number): number {
  return Math.ceil(n * 10) / 10;
}

/**
 * 尾数规整：向上取1位小数后，小数位仅保留 0 或 5
 * - 小数位 < 5 → 修正为 5  (32.2 → 32.5)
 * - 小数位 = 5 → 不变       (32.5 → 32.5)
 * - 小数位 > 5 → 进位归零   (35.7 → 36.0)
 */
function tailRound(n: number): number {
  const intPart = Math.floor(n);
  const dec = Math.round((n - intPart) * 10); // 0~9
  if (dec < 5) return intPart + 0.5;
  if (dec === 5) return n;
  return intPart + 1;
}

/* ───── POST handler ───── */
export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json({ error: "请上传文件" }, { status: 400 });
    }

    // Validate file extension
    const ext = file.name.split(".").pop()?.toLowerCase();
    if (ext !== "xlsx" && ext !== "xls") {
      return NextResponse.json(
        { error: "请上传 .xlsx/.xls 格式的 Excel 文件" },
        { status: 400 }
      );
    }

    // Read file buffer
    const buffer = Buffer.from(await file.arrayBuffer());
    const workbook = XLSX.read(buffer, { type: "buffer" });
    const sheetName = workbook.SheetNames[0];
    if (!sheetName) {
      return NextResponse.json(
        { error: "上传文件无有效数据，请检查后重新上传" },
        { status: 400 }
      );
    }

    const sheet = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
      defval: "",
    });

    if (rows.length === 0) {
      return NextResponse.json(
        { error: "上传文件无有效数据，请检查后重新上传" },
        { status: 400 }
      );
    }

    // Validate required columns
    const headers = Object.keys(rows[0]);
    const missingCols = REQUIRED_COLS.filter((c) => !headers.includes(c));
    if (missingCols.length > 0) {
      return NextResponse.json(
        {
          error: `上传表格缺少必填列：${missingCols.join("、")}，请调整后重新上传`,
        },
        { status: 400 }
      );
    }

    // Validate and parse rows
    const parsedRows: RawRow[] = [];
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowNum = i + 2; // 1-indexed + header

      const oaName = String(row["OA 产品名称"] ?? "").trim();
      if (!oaName) continue; // skip empty rows

      const bindCount = Number(row["绑定数量"]);
      if (!Number.isFinite(bindCount) || bindCount < 0 || !Number.isInteger(bindCount)) {
        return NextResponse.json(
          { error: `第 ${rowNum} 行「绑定数量」格式错误，请填写有效正整数` },
          { status: 400 }
        );
      }

      const memberPrice = Number(row["会员价"]);
      if (!Number.isFinite(memberPrice)) {
        return NextResponse.json(
          { error: `第 ${rowNum} 行「会员价」格式错误，请填写有效数字` },
          { status: 400 }
        );
      }

      const activityPrice = Number(row["活动价"]);
      if (!Number.isFinite(activityPrice)) {
        return NextResponse.json(
          { error: `第 ${rowNum} 行「活动价」格式错误，请填写有效数字` },
          { status: 400 }
        );
      }

      const settlement = String(row["结算方案"] ?? "").trim();
      if (!VALID_PLANS.includes(settlement as SettlementPlan)) {
        return NextResponse.json(
          {
            error: `第 ${rowNum} 行「结算方案」值不合法，可选值为：${VALID_PLANS.join("、")}`,
          },
          { status: 400 }
        );
      }

      parsedRows.push({
        "OA 产品名称": oaName,
        绑定数量: bindCount,
        会员价: r2(memberPrice),
        活动价: r2(activityPrice),
        结算方案: settlement as SettlementPlan,
      });
    }

    if (parsedRows.length === 0) {
      return NextResponse.json(
        { error: "上传文件无有效数据，请检查后重新上传" },
        { status: 400 }
      );
    }

    if (parsedRows.length > 500) {
      return NextResponse.json(
        { error: "单次最多支持 500 行数据处理" },
        { status: 400 }
      );
    }

    // ── Step 1: Remove prefix codes ──
    const cleanNames = parsedRows.map((r) => removePrefix(r["OA 产品名称"]));

    // ── Step 2: Compute common names ──
    const commonNames = computeCommonNames(
      parsedRows.map((r) => r["OA 产品名称"]),
      cleanNames
    );

    // ── Step 3: Generate 4 sheets ──

    // Sheet 1: 常规链接设置表
    const sheet1Data = parsedRows.map((row, i) => {
      const prefix =
        row.结算方案 === "伊匠普通结算" || row.结算方案 === "不参与任何结算"
          ? "【品质精选】"
          : "【1.0引流品】";
      return {
        "OA 产品名称": row["OA 产品名称"],
        绑定数量: row.绑定数量,
        商品名称: `${prefix}${cleanNames[i]}`,
        共用名: commonNames[i] === "无" ? "无" : `【品质精选】 ${commonNames[i]}`,
        会员价: row.会员价,
        结算模式: row.结算方案,
      };
    });

    // Sheet 2: 省钱日链接设置表
    const sheet2Data = parsedRows.map((row, i) => {
      const discount = r2(row.会员价 - row.活动价);
      const discountSuffix = discount > 0 ? ` 优惠${Number.isInteger(discount) ? discount : discount.toFixed(1)}元` : "";
      return {
        "OA 产品名称": row["OA 产品名称"],
        绑定数量: row.绑定数量,
        商品名称: `【周三省钱日】${cleanNames[i]}${discountSuffix}`,
        共用名: commonNames[i] === "无" ? "无" : `【周三省钱日】 ${commonNames[i]}`,
        会员价: row.会员价,
        活动价: row.活动价,
        结算模式: row.结算方案,
      };
    });

    // Sheet 3: 员工内购链接设置表
    const sheet3Data = parsedRows.map((row, i) => {
      let innerPrice: number;
      if (row.结算方案 === "伊匠普通结算") {
        innerPrice = tailRound(ceil1(row.活动价 * 0.95));
      } else if (
        row.结算方案 === "B2C 结算" ||
        row.结算方案 === "B2C-Pro 结算"
      ) {
        innerPrice = tailRound(ceil1(row.活动价 * 0.65));
      } else {
        // 不参与任何结算
        innerPrice = tailRound(ceil1(row.活动价));
      }
      if (innerPrice < 0) innerPrice = 0;

      return {
        "OA 产品名称": row["OA 产品名称"],
        绑定数量: row.绑定数量,
        商品名称: `【员工购买】${cleanNames[i]}`,
        共用名: commonNames[i] === "无" ? "无" : `【员工购买】 ${commonNames[i]}`,
        内购价: innerPrice,
        结算模式: "不参与任何结算",
      };
    });

    // Sheet 4: 员工佣金设置表
    const sheet4Data = parsedRows.map((row, i) => {
      let commissionRaw: number;
      if (row.结算方案 === "伊匠普通结算") {
        commissionRaw = row.活动价 * 0.95 - 1;
      } else if (
        row.结算方案 === "B2C 结算" ||
        row.结算方案 === "B2C-Pro 结算"
      ) {
        commissionRaw = row.活动价 * 0.65 - 1;
      } else {
        // 不参与任何结算
        commissionRaw = row.活动价 - 1;
      }
      const commissionPrice = Math.max(0, tailRound(ceil1(commissionRaw)));
      return {
        "OA 产品名称": row["OA 产品名称"],
        绑定数量: row.绑定数量,
        商品名称: `【员工推广佣金兑换】${cleanNames[i]}`,
        共用名: commonNames[i] === "无" ? "无" : `【员工推广佣金兑换】 ${commonNames[i]}`,
        "佣金价（现金）": 1,
        "佣金价（佣金）": commissionPrice,
        结算模式: "不参与任何结算",
      };
    });

    // ── Step 4: Create output workbook ──
    const outWorkbook = XLSX.utils.book_new();

    const ws1 = XLSX.utils.json_to_sheet(sheet1Data);
    XLSX.utils.book_append_sheet(outWorkbook, ws1, "常规链接设置表");

    const ws2 = XLSX.utils.json_to_sheet(sheet2Data);
    XLSX.utils.book_append_sheet(outWorkbook, ws2, "省钱日链接设置表");

    const ws3 = XLSX.utils.json_to_sheet(sheet3Data);
    XLSX.utils.book_append_sheet(outWorkbook, ws3, "员工内购链接设置表");

    const ws4 = XLSX.utils.json_to_sheet(sheet4Data);
    XLSX.utils.book_append_sheet(outWorkbook, ws4, "员工佣金设置表");

    // Auto-fit column widths for all sheets
    const MAX_COL_WIDTH = 50;
    for (const ws of [ws1, ws2, ws3, ws4]) {
      const colWidths: { wch: number }[] = [];
      const range = XLSX.utils.decode_range(ws["!ref"] || "A1");
      for (let c = range.s.c; c <= range.e.c; c++) {
        let maxLen = 8; // minimum width
        for (let r = range.s.r; r <= range.e.r; r++) {
          const addr = XLSX.utils.encode_cell({ r, c });
          const cell = ws[addr];
          if (cell && cell.v != null) {
            const len = String(cell.v).length;
            // CJK characters count as ~2 width units
            const cjkLen = (String(cell.v).match(/[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]/g) || []).length;
            const adjustedLen = len + cjkLen;
            if (adjustedLen > maxLen) maxLen = adjustedLen;
          }
        }
        colWidths.push({ wch: Math.min(maxLen + 2, MAX_COL_WIDTH) });
      }
      ws["!cols"] = colWidths;
    }

    // Generate output buffer
    const outBuffer = XLSX.write(outWorkbook, { type: "buffer", bookType: "xlsx" });

    // Use original filename (replace extension with .xlsx)
    const originalBaseName = file.name.replace(/\.(xlsx|xls)$/i, "");
    const filename = `【AI生成】${originalBaseName}.xlsx`;

    return new NextResponse(outBuffer, {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${encodeURIComponent(filename)}"`,
      },
    });
  } catch (err) {
    console.error("[product-config] Error:", err);
    return NextResponse.json(
      { error: "处理文件时发生错误，请重试" },
      { status: 500 }
    );
  }
}
