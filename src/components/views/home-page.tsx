"use client";

import { useEffect, useState } from "react";
import {
  NotebookPen,
  Megaphone,
  Table2,
  BarChart3,
  Zap,
  Users,
  Bot,
} from "lucide-react";

export function HomePage() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const features = [
    {
      icon: Megaphone,
      title: "公众号种草软文",
      desc: "AI 驱动选题、撰写、配图、润色全链路自动化，单产品 20 篇爆款软文一键生成",
      color: "brand",
      group: "内容小组",
    },
    {
      icon: Bot,
      title: "B2c 私域营销",
      desc: "6 条深度私聊话术 + 5 篇营销课件，从知识库提取到合规润色全自动",
      color: "violet",
      group: "内容小组",
    },
    {
      icon: Table2,
      title: "产品设置表自动生成",
      desc: "上传 Excel 一键生成 4 张标准化配置表，规则精准、计算零误差",
      color: "amber",
      group: "运营小组",
    },
    {
      icon: BarChart3,
      title: "数据看板",
      desc: "任务进度、产量统计、效率指标一览无余，团队运营透明可控",
      color: "cyan",
      group: "运营小组",
    },
  ];

  const iconColorMap: Record<string, { iconBg: string; iconText: string }> = {
    brand: { iconBg: "bg-brand", iconText: "text-white" },
    violet: { iconBg: "bg-violet", iconText: "text-white" },
    amber: { iconBg: "bg-amber", iconText: "text-white" },
    cyan: { iconBg: "bg-cyan", iconText: "text-white" },
  };

  return (
    <div className="relative min-h-[calc(100vh-64px)] flex flex-col items-center justify-center overflow-hidden bg-bg">
      {/* Subtle geometric background */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        {/* Grid pattern */}
        <svg className="absolute inset-0 w-full h-full opacity-[0.03]" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <pattern id="grid" width="60" height="60" patternUnits="userSpaceOnUse">
              <path d="M 60 0 L 0 0 0 60" fill="none" stroke="currentColor" strokeWidth="0.5" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#grid)" className="text-slate-400" />
        </svg>
        {/* Decorative circles */}
        <div className="absolute -top-40 -right-40 w-[600px] h-[600px] rounded-full border border-brand/5" />
        <div className="absolute -top-20 -right-20 w-[400px] h-[400px] rounded-full border border-brand/[0.07]" />
        <div className="absolute -bottom-32 -left-32 w-[500px] h-[500px] rounded-full border border-brand/5" />
        <div className="absolute -bottom-16 -left-16 w-[320px] h-[320px] rounded-full border border-brand/[0.07]" />
        {/* Soft gradient */}
        <div className="absolute bottom-0 left-0 right-0 h-1/3 bg-gradient-to-t from-brand/[0.02] to-transparent" />
      </div>

      {/* Main content */}
      <div
        className={`relative z-10 flex flex-col items-center text-center px-6 transition-all duration-700 ease-out ${
          mounted ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"
        }`}
      >
        {/* Brand Logo — 与顶栏保持一致 */}
        <div className="mb-10 flex flex-col items-center">
          <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-brand to-violet flex items-center justify-center shadow-xl shadow-brand/20 relative">
            <NotebookPen className="w-10 h-10 text-white" strokeWidth={2.2} />
            <div className="absolute inset-0 rounded-2xl bg-gradient-to-br from-white/20 via-transparent to-transparent" />
          </div>
          <div className="mt-4 text-center leading-tight">
            <div className="flex items-baseline justify-center gap-2">
              <span className="text-2xl font-bold text-text tracking-tight">伊匠</span>
              <span className="text-xs text-text-muted tracking-[0.18em] uppercase">IZONE Studio</span>
            </div>
          </div>
        </div>

        {/* Heading */}
        <h1 className="text-4xl md:text-5xl font-bold text-text tracking-tight leading-tight">
          伊匠部门AI自动化工作台
        </h1>
        <p className="mt-4 text-lg md:text-xl text-text-soft max-w-xl leading-relaxed">
          智能化提升工作效率
        </p>

        {/* Tags */}
        <div className="mt-5 flex items-center gap-3">
          {["协同", "高效", "自动化"].map((tag, i) => (
            <span
              key={tag}
              className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-sm font-medium bg-brand-soft text-brand border border-brand/10 ${
                mounted ? "animate-fade-in" : "opacity-0"
              }`}
              style={{ animationDelay: `${300 + i * 120}ms` }}
            >
              {i === 0 && <Users className="w-3.5 h-3.5" />}
              {i === 1 && <Zap className="w-3.5 h-3.5" />}
              {i === 2 && <Bot className="w-3.5 h-3.5" />}
              {tag}
            </span>
          ))}
        </div>

        {/* Feature cards */}
        <div
          className={`mt-16 w-full max-w-4xl grid grid-cols-1 md:grid-cols-2 gap-4 transition-all duration-700 delay-300 ${
            mounted ? "opacity-100 translate-y-0" : "opacity-0 translate-y-6"
          }`}
        >
          {features.map((f) => {
            const c = iconColorMap[f.color];
            const Icon = f.icon;
            return (
              <div
                key={f.title}
                className="group relative flex items-start gap-4 p-5 rounded-2xl bg-surface border border-border hover:border-brand/20 hover:shadow-md hover:shadow-brand/5 transition-all duration-200 cursor-default"
              >
                <div className={`w-10 h-10 rounded-xl ${c.iconBg} ${c.iconText} flex items-center justify-center shrink-0 shadow-sm`}>
                  <Icon className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0 text-left">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-text">{f.title}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-surface-soft text-text-muted border border-border-soft">
                      {f.group}
                    </span>
                  </div>
                  <p className="text-xs text-text-soft mt-1 leading-relaxed">{f.desc}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
