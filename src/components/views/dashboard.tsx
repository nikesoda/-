"use client";

import { useEffect, useState } from "react";
import { getDashboard, type DashboardData, formatHours } from "@/lib/task-store";
import {
  Activity,
  Clock,
  FileText,
  Loader2,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { toast } from "sonner";

export function Dashboard() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    getDashboard()
      .then((d) => alive && setData(d))
      .catch((e) => toast.error(e?.message || "加载统计失败"))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  const stats = data?.stats;
  const recent = data?.recent || [];

  // 近 14 天产出
  const dailyMap = new Map<string, number>();
  const today = new Date();
  for (let i = 13; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    dailyMap.set(key, 0);
  }
  for (const r of recent) {
    if (r.status !== "completed") continue;
    const ref = r.finished_at || r.created_at;
    if (!ref) continue;
    const d = new Date(ref);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    if (dailyMap.has(key)) {
      dailyMap.set(key, (dailyMap.get(key) || 0) + (r.completed_articles || 0));
    }
  }
  const daily = Array.from(dailyMap.entries()).map(([date, count]) => ({
    date,
    count,
  }));
  const maxDaily = Math.max(1, ...daily.map((d) => d.count));

  const perTaskAvgHours = stats && stats.completed_tasks > 0
    ? Number((stats.total_duration_hours / stats.completed_tasks).toFixed(2))
    : 0;

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-text mb-1">数据看板</h1>
        <p className="text-sm text-text-soft">
          全平台累计自动化生产数据。每次任务完成后自动入库，刷新页面即可同步更新。
        </p>
      </div>

      {loading ? (
        <div className="py-20 flex flex-col items-center text-text-muted">
          <Loader2 className="w-6 h-6 animate-spin mb-2" />
          加载统计数据…
        </div>
      ) : (
        <>
          {/* KPI 三大指标 */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
            <KPICard
              icon={<FileText className="w-5 h-5" />}
              label="软文生成总量"
              value={String(stats?.total_articles ?? 0)}
              suffix="篇"
              hint={`累计完成 ${stats?.completed_tasks ?? 0} 次任务`}
              tone="brand"
            />
            <KPICard
              icon={<Clock className="w-5 h-5" />}
              label="生成累计耗时"
              value={(stats?.total_duration_hours ?? 0).toFixed(2)}
              suffix="h"
              hint={`平均每次 ${perTaskAvgHours.toFixed(2)} 小时`}
              tone="amber"
            />
            <KPICard
              icon={<Sparkles className="w-5 h-5" />}
              label="节省工作时间"
              value={(stats?.saved_work_hours ?? 0).toFixed(2)}
              suffix="h"
              hint={`按每篇 30 分钟人工换算（${stats?.total_articles ?? 0} × 0.5h）`}
              tone="success"
            />
          </div>

          {/* 按类目分类 */}
          {stats?.by_mode && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
              <CategoryCard
                label="单品 20 条软文"
                tone="brand"
                tasks={stats.by_mode.single_product_20?.tasks ?? 0}
                articles={stats.by_mode.single_product_20?.articles ?? 0}
                durationMs={stats.by_mode.single_product_20?.duration_ms ?? 0}
              />
              <CategoryCard
                label="单周 8 条软文"
                tone="violet"
                tasks={stats.by_mode.weekly_8?.tasks ?? 0}
                articles={stats.by_mode.weekly_8?.articles ?? 0}
                durationMs={stats.by_mode.weekly_8?.duration_ms ?? 0}
              />
              <CategoryCard
                label="B2c 营销课件"
                tone="rose"
                tasks={stats.by_mode.b2c_marketing_5?.tasks ?? 0}
                articles={stats.by_mode.b2c_marketing_5?.articles ?? 0}
                durationMs={stats.by_mode.b2c_marketing_5?.duration_ms ?? 0}
              />
              <CategoryCard
                label="B2c 私聊话术"
                tone="violet"
                tasks={stats.by_mode.b2c_chat_6?.tasks ?? 0}
                articles={stats.by_mode.b2c_chat_6?.articles ?? 0}
                durationMs={stats.by_mode.b2c_chat_6?.duration_ms ?? 0}
              />
            </div>
          )}

          {/* 公式 + 趋势 */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="yz-card p-6 lg:col-span-2">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-semibold text-text flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-brand" />
                  近 14 天文章产出趋势
                </h2>
                <span className="text-[11px] text-text-muted">
                  按完成时间归档
                </span>
              </div>
              {daily.some((d) => d.count > 0) ? (
                <div className="flex items-end gap-1.5 h-44 pt-4 border-b border-border-soft">
                  {daily.map((d) => {
                    const h = Math.max(4, (d.count / maxDaily) * 168);
                    return (
                      <div
                        key={d.date}
                        className="flex-1 flex flex-col items-center gap-1.5 group"
                      >
                        <div className="text-[10px] text-text-muted opacity-0 group-hover:opacity-100 transition">
                          {d.count}
                        </div>
                        <div
                          style={{ height: `${h}px` }}
                          className={
                            d.count > 0
                              ? "w-full rounded-t-md bg-gradient-to-t from-brand/60 to-brand transition group-hover:from-brand/80 group-hover:to-brand-strong"
                              : "w-full rounded-t-md bg-border-soft"
                          }
                        />
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="h-44 flex items-center justify-center text-text-muted text-sm">
                  暂无数据，跑一次自动化任务后这里就会有数据。
                </div>
              )}
              <div className="flex justify-between mt-2 text-[10px] text-text-muted">
                {daily.map((d, i) =>
                  i % 3 === 0 ? (
                    <span key={d.date}>{d.date.slice(5)}</span>
                  ) : (
                    <span key={d.date} />
                  ),
                )}
              </div>
            </div>

            <div className="yz-card p-6">
              <h2 className="text-base font-semibold text-text mb-4 flex items-center gap-2">
                <Activity className="w-4 h-4 text-violet" />
                指标计算说明
              </h2>
              <ul className="space-y-3 text-[13px]">
                <li className="flex items-start gap-2">
                  <span className="mt-1 w-1.5 h-1.5 rounded-full bg-brand" />
                  <div>
                    <div className="font-semibold text-text mb-0.5">
                      软文生成总量
                    </div>
                    <div className="text-text-soft leading-relaxed">
                      累计所有任务中已成功生成的有效文章数。
                    </div>
                  </div>
                </li>
                <li className="flex items-start gap-2">
                  <span className="mt-1 w-1.5 h-1.5 rounded-full bg-amber" />
                  <div>
                    <div className="font-semibold text-text mb-0.5">
                      生成耗时
                    </div>
                    <div className="text-text-soft leading-relaxed">
                      点击「生成」开始计时 → 当次任务全部成功结束停表，按小时取
                      2 位小数（如 0.11h / 0.35h / 1.52h）。
                    </div>
                  </div>
                </li>
                <li className="flex items-start gap-2">
                  <span className="mt-1 w-1.5 h-1.5 rounded-full bg-success" />
                  <div>
                    <div className="font-semibold text-text mb-0.5">
                      节省工作时间
                    </div>
                    <div className="text-text-soft leading-relaxed">
                      按每篇 30 分钟人工写作换算：
                      <span className="text-text font-semibold ml-1">
                        节省 = 文章总数 × 0.5h
                      </span>
                    </div>
                  </div>
                </li>
              </ul>
              {(stats?.running_tasks ?? 0) > 0 && (
                <div className="mt-4 pt-4 border-t border-border-soft text-xs text-text-soft">
                  当前还有
                  <span className="text-brand font-semibold mx-1">
                    {stats?.running_tasks}
                  </span>
                  个任务在跑，结束后会自动计入。
                </div>
              )}
            </div>
          </div>

          {recent.length > 0 && (
            <div className="yz-card p-6 mt-6">
              <h2 className="text-base font-semibold text-text mb-4">
                最近完成的任务
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-text-muted text-xs border-b border-border-soft">
                      <th className="py-2 px-3 font-medium">任务标题</th>
                      <th className="py-2 px-3 font-medium">类目</th>
                      <th className="py-2 px-3 font-medium">状态</th>
                      <th className="py-2 px-3 font-medium">文章数</th>
                      <th className="py-2 px-3 font-medium">耗时</th>
                      <th className="py-2 px-3 font-medium">完成时间</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recent.slice(0, 8).map((r) => (
                      <tr
                        key={r.id}
                        className="border-b border-border-soft hover:bg-surface-soft transition"
                      >
                        <td className="py-2.5 px-3 text-text font-medium truncate max-w-[280px]">
                          {r.title}
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={
                              r.mode === "weekly_8"
                                ? "yz-badge yz-badge-violet"
                                : r.mode === "b2c_marketing_5"
                                  ? "yz-badge yz-badge-rose"
                                  : r.mode === "b2c_chat_6"
                                    ? "yz-badge yz-badge-amber"
                                    : "yz-badge yz-badge-brand"
                            }
                          >
                            {r.mode === "weekly_8"
                              ? "单周 8 条"
                              : r.mode === "b2c_marketing_5"
                                ? "B2c 课件"
                                : r.mode === "b2c_chat_6"
                                  ? "B2c 话术"
                                  : "单品 20 条"}
                          </span>
                        </td>
                        <td className="py-2.5 px-3">
                          {r.status === "completed" ? (
                            <span className="yz-badge yz-badge-success">
                              已完成
                            </span>
                          ) : r.status === "running" ? (
                            <span className="yz-badge yz-badge-brand">
                              运行中
                            </span>
                          ) : (
                            <span className="yz-badge">{r.status}</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-text-soft">
                          {r.completed_articles} 篇
                        </td>
                        <td className="py-2.5 px-3 text-text-soft">
                          {formatHours(r.duration_ms || 0)}
                        </td>
                        <td className="py-2.5 px-3 text-text-muted">
                          {r.finished_at
                            ? new Date(r.finished_at).toLocaleString("zh-CN")
                            : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function CategoryCard({
  label,
  tone,
  tasks,
  articles,
  durationMs,
}: {
  label: string;
  tone: "brand" | "violet" | "rose";
  tasks: number;
  articles: number;
  durationMs: number;
}) {
  const headBg =
    tone === "brand"
      ? "bg-brand-soft text-brand"
      : tone === "violet"
        ? "bg-violet-soft text-violet"
        : "bg-rose-soft text-rose";
  return (
    <div className="yz-card p-5">
      <div className="flex items-center justify-between mb-4">
        <div className={`inline-flex items-center gap-1.5 px-2.5 h-7 rounded-md text-[12px] font-semibold ${headBg}`}>
          {label}
        </div>
        <span className="text-[11px] text-text-muted">类目统计</span>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <div>
          <div className="text-[11px] text-text-muted">完成任务</div>
          <div className="text-xl font-bold text-text mt-1">{tasks}</div>
        </div>
        <div>
          <div className="text-[11px] text-text-muted">软文产出</div>
          <div className="text-xl font-bold text-text mt-1">{articles}<span className="text-xs text-text-soft ml-0.5">篇</span></div>
        </div>
        <div>
          <div className="text-[11px] text-text-muted">累计耗时</div>
          <div className="text-xl font-bold text-text mt-1">{formatHours(durationMs)}</div>
        </div>
      </div>
    </div>
  );
}

function KPICard({
  icon,
  label,
  value,
  suffix,
  hint,
  tone,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  suffix?: string;
  hint?: string;
  tone: "brand" | "amber" | "success";
}) {
  const iconBg =
    tone === "brand"
      ? "bg-brand-soft text-brand"
      : tone === "amber"
      ? "bg-amber-soft text-amber"
      : "bg-success-soft text-success";
  return (
    <div className="yz-card p-5">
      <div className="flex items-start gap-3">
        <div
          className={`w-10 h-10 rounded-xl flex items-center justify-center ${iconBg}`}
        >
          {icon}
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[12px] text-text-soft">{label}</div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-[28px] font-bold text-text leading-none">
              {value}
            </span>
            {suffix && <span className="text-sm text-text-soft">{suffix}</span>}
          </div>
          {hint && (
            <div className="text-[11px] text-text-muted mt-2">{hint}</div>
          )}
        </div>
      </div>
    </div>
  );
}
