"use client";

import { useState } from "react";
import {
  Check,
  FileText,
  Lightbulb,
  PenLine,
  Image as ImageIcon,
  Sparkles,
  Megaphone,
  ChevronDown,
  ChevronRight,
  Boxes,
  CalendarDays,
  Users,
  Heart,
  BookOpenText,
  BadgeCheck,
  MessageCircle,
  FolderOpen,
  Table2,
} from "lucide-react";
import {
  STEPS,
  WEEKLY_STEPS,
  B2C_STEPS,
  B2C_CHAT_STEPS,
  StepKey,
  WeeklyStepKey,
  B2cStepKey,
  B2cChatStepKey,
  TaskMode,
} from "@/lib/types";
import { cn } from "@/lib/utils";

interface SidebarProps {
  mode: TaskMode;
  step: StepKey;
  weeklyStep: WeeklyStepKey;
  b2cStep: B2cStepKey;
  b2cChatStep: B2cChatStepKey;
  view: "mode" | "drafts" | "product_config";
  topNav: "home" | "dashboard" | "studio" | "operations";
  onSelectMode: (mode: TaskMode) => void;
  onSelectStep: (step: StepKey) => void;
  onSelectWeeklyStep: (step: WeeklyStepKey) => void;
  onSelectB2cStep: (step: B2cStepKey) => void;
  onSelectB2cChatStep: (step: B2cChatStepKey) => void;
  onSelectDrafts: () => void;
  onSelectProductConfig: () => void;
  completedSingle: Set<StepKey>;
  completedWeekly: Set<WeeklyStepKey>;
  completedB2c: Set<B2cStepKey>;
  completedB2cChat: Set<B2cChatStepKey>;
}

const STEP_ICON: Record<
  string,
  { icon: React.ComponentType<{ className?: string }>; tone: string }
> = {
  product: { icon: FileText, tone: "yz-icon-tile-brand" },
  topics: { icon: Lightbulb, tone: "yz-icon-tile-amber" },
  article: { icon: PenLine, tone: "yz-icon-tile-violet" },
  images: { icon: ImageIcon, tone: "yz-icon-tile-cyan" },
  polish: { icon: Sparkles, tone: "yz-icon-tile-rose" },
  knowledge: { icon: BookOpenText, tone: "yz-icon-tile-cyan" },
  courseware: { icon: PenLine, tone: "yz-icon-tile-rose" },
};

const B2C_CHAT_STEP_ICON: Record<
  string,
  { icon: React.ComponentType<{ className?: string }>; tone: string }
> = {
  product: { icon: FileText, tone: "yz-icon-tile-brand" },
  knowledge: { icon: BookOpenText, tone: "yz-icon-tile-cyan" },
  chat_scripts: { icon: MessageCircle, tone: "yz-icon-tile-violet" },
  compliance: { icon: BadgeCheck, tone: "yz-icon-tile-amber" },
};

export function Sidebar({
  mode,
  step,
  weeklyStep,
  b2cStep,
  b2cChatStep,
  view,
  topNav,
  onSelectMode,
  onSelectStep,
  onSelectWeeklyStep,
  onSelectB2cStep,
  onSelectB2cChatStep,
  onSelectDrafts,
  onSelectProductConfig,
  completedSingle,
  completedWeekly,
  completedB2c,
  completedB2cChat,
}: SidebarProps) {
  // 一级菜单展开状态
  const [rootAOpen, setRootAOpen] = useState(true);
  const [rootBOpen, setRootBOpen] = useState(true);
  // 二级菜单展开状态
  const [singleOpen, setSingleOpen] = useState(true);
  const [weeklyOpen, setWeeklyOpen] = useState(true);
  const [b2cCwOpen, setB2cCwOpen] = useState(true);
  const [b2cChatOpen, setB2cChatOpen] = useState(true);

  return (
    <aside className="w-[280px] shrink-0 hidden md:flex flex-col bg-surface border-r border-border">
      <div className="px-3 pt-6 pb-4 overflow-y-auto">
        {/* ====== 运营小组工作台侧边栏 ====== */}
        {topNav === "operations" && (
          <>
            <div className="text-[11px] uppercase tracking-[0.2em] text-text-muted font-semibold mb-3 pl-2">
              OPERATIONS
            </div>
            <button
              type="button"
              onClick={onSelectProductConfig}
              className={cn(
                "w-full flex items-center gap-3 rounded-xl px-3 py-3 transition text-left",
                view === "product_config"
                  ? "bg-brand-soft border border-brand/20"
                  : "hover:bg-surface-soft border border-transparent",
              )}
            >
              <div
                className={cn(
                  "w-9 h-9 rounded-xl flex items-center justify-center shrink-0",
                  view === "product_config" ? "bg-brand text-white" : "yz-icon-tile-amber",
                )}
              >
                <Table2 className="w-[18px] h-[18px]" />
              </div>
              <div className="flex-1 min-w-0">
                <div
                  className={cn(
                    "text-sm font-semibold truncate",
                    view === "product_config" ? "text-brand" : "text-text",
                  )}
                >
                  产品设置表自动生成
                </div>
                <div className="text-[11px] text-text-muted truncate">
                  上传 Excel · 自动生成 4 表
                </div>
              </div>
            </button>
          </>
        )}

        {/* ====== 内容小组工作台侧边栏 ====== */}
        {topNav === "studio" && (
        <>
        <div className="text-[11px] uppercase tracking-[0.2em] text-text-muted font-semibold mb-3 pl-2">
          MAIN WORKFLOW
        </div>

        {/* ====== 一级 A：公众号种草软文 AI 自动化 ====== */}
        <RootCategoryHeader
          title="公众号种草软文 AI 自动化"
          subtitle="爆款软文 · 双节奏"
          icon={Megaphone}
          tone="yz-icon-tile-brand"
          open={rootAOpen}
          onToggle={() => setRootAOpen((v) => !v)}
        />

        {rootAOpen && (
          <IndentLevel2>
            {/* 二级：单周 8 条软文 */}
            <CategoryHeader
              title="单周 8 条软文"
              subtitle="多产品并行 · 每篇 1500+ 字"
              icon={CalendarDays}
              tone="yz-icon-tile-amber"
              active={view === "mode" && mode === "weekly_8"}
              open={weeklyOpen}
              onClickTitle={() => {
                onSelectMode("weekly_8");
                setWeeklyOpen(true);
              }}
              onToggle={() => setWeeklyOpen((v) => !v)}
            />
            {weeklyOpen && (
              <IndentLevel3>
                {WEEKLY_STEPS.map((s) => {
                  const isActive =
                    view === "mode" && mode === "weekly_8" && s.key === weeklyStep;
                  const isDone = completedWeekly.has(s.key);
                  const { icon: Icon, tone } = STEP_ICON[s.key];
                  return (
                    <StepRow
                      key={s.key}
                      active={isActive}
                      done={isDone}
                      icon={Icon}
                      tone={tone}
                      label={s.label}
                      hint={s.hint}
                      onClick={() => {
                        onSelectMode("weekly_8");
                        onSelectWeeklyStep(s.key);
                      }}
                    />
                  );
                })}
              </IndentLevel3>
            )}

            {/* 二级：单品 20 条软文 */}
            <CategoryHeader
              title="单品 20 条软文"
              subtitle="单产品 · 软文+测评各 10"
              icon={Boxes}
              tone="yz-icon-tile-violet"
              active={view === "mode" && mode === "single_product_20"}
              open={singleOpen}
              onClickTitle={() => {
                onSelectMode("single_product_20");
                setSingleOpen(true);
              }}
              onToggle={() => setSingleOpen((v) => !v)}
            />
            {singleOpen && (
              <IndentLevel3>
                {STEPS.map((s) => {
                  const isActive =
                    view === "mode" &&
                    mode === "single_product_20" &&
                    s.key === step;
                  const isDone = completedSingle.has(s.key);
                  const { icon: Icon, tone } = STEP_ICON[s.key];
                  return (
                    <StepRow
                      key={s.key}
                      active={isActive}
                      done={isDone}
                      icon={Icon}
                      tone={tone}
                      label={s.label}
                      hint={s.hint}
                      onClick={() => {
                        onSelectMode("single_product_20");
                        onSelectStep(s.key);
                      }}
                    />
                  );
                })}
              </IndentLevel3>
            )}
          </IndentLevel2>
        )}

        {/* ====== 一级 B：B2c 产品私域营销 ====== */}
        <RootCategoryHeader
          title="B2c 产品私域营销"
          subtitle="私域社群 · 交心式种草"
          icon={Users}
          tone="yz-icon-tile-rose"
          open={rootBOpen}
          onToggle={() => setRootBOpen((v) => !v)}
        />

        {rootBOpen && (
          <IndentLevel2>
            {/* 二级：B2c 营销课件 */}
            <CategoryHeader
              title="B2c 营销课件"
              subtitle="5 篇 ≥2000 字 · 姐妹群分享"
              icon={Heart}
              tone="yz-icon-tile-rose"
              active={view === "mode" && mode === "b2c_marketing_5"}
              open={b2cCwOpen}
              onClickTitle={() => {
                onSelectMode("b2c_marketing_5");
                setB2cCwOpen(true);
              }}
              onToggle={() => setB2cCwOpen((v) => !v)}
            />
            {b2cCwOpen && (
              <IndentLevel3>
                {B2C_STEPS.map((s) => {
                  const isActive =
                    view === "mode" &&
                    mode === "b2c_marketing_5" &&
                    s.key === b2cStep;
                  const isDone = completedB2c.has(s.key);
                  const iconCfg = STEP_ICON[s.key] || {
                    icon: BadgeCheck,
                    tone: "yz-icon-tile-brand",
                  };
                  return (
                    <StepRow
                      key={s.key}
                      active={isActive}
                      done={isDone}
                      icon={iconCfg.icon}
                      tone={iconCfg.tone}
                      label={s.label}
                      hint={s.hint}
                      onClick={() => {
                        onSelectMode("b2c_marketing_5");
                        onSelectB2cStep(s.key);
                      }}
                    />
                  );
                })}
              </IndentLevel3>
            )}

            {/* 二级：B2c 私聊话术 */}
            <CategoryHeader
              title="B2c 私聊话术"
              subtitle="6 条 ≥2000 字 · 无痕种草"
              icon={MessageCircle}
              tone="yz-icon-tile-violet"
              active={view === "mode" && mode === "b2c_chat_6"}
              open={b2cChatOpen}
              onClickTitle={() => {
                onSelectMode("b2c_chat_6");
                setB2cChatOpen(true);
              }}
              onToggle={() => setB2cChatOpen((v) => !v)}
            />
            {b2cChatOpen && (
              <IndentLevel3>
                {B2C_CHAT_STEPS.map((s) => {
                  const isActive =
                    view === "mode" &&
                    mode === "b2c_chat_6" &&
                    s.key === b2cChatStep;
                  const isDone = completedB2cChat.has(s.key as B2cChatStepKey);
                  const iconCfg = B2C_CHAT_STEP_ICON[s.key] || {
                    icon: BadgeCheck,
                    tone: "yz-icon-tile-brand",
                  };
                  return (
                    <StepRow
                      key={s.key}
                      active={isActive}
                      done={isDone}
                      icon={iconCfg.icon}
                      tone={iconCfg.tone}
                      label={s.label}
                      hint={s.hint}
                      onClick={() => {
                        onSelectMode("b2c_chat_6");
                        onSelectB2cChatStep(s.key as B2cChatStepKey);
                      }}
                    />
                  );
                })}
              </IndentLevel3>
            )}
          </IndentLevel2>
        )}

        {/* ====== 一级 C：我的稿件（独立入口，不展开子项） ====== */}
        <button
          type="button"
          onClick={onSelectDrafts}
          className={cn(
            "w-full mt-2 flex items-center gap-3 rounded-xl px-3 py-3 transition text-left",
            view === "drafts"
              ? "bg-brand-soft border border-brand/20"
              : "hover:bg-surface-soft border border-transparent",
          )}
        >
          <div
            className={cn(
              "w-9 h-9 rounded-xl flex items-center justify-center shrink-0",
              view === "drafts" ? "bg-brand text-white" : "yz-icon-tile-cyan",
            )}
          >
            <FolderOpen className="w-[18px] h-[18px]" />
          </div>
          <div className="flex-1 min-w-0">
            <div
              className={cn(
                "text-sm font-semibold truncate",
                view === "drafts" ? "text-brand" : "text-text",
              )}
            >
              我的稿件
            </div>
            <div className="text-[11px] text-text-muted truncate">
              历史任务 · 稿件存档
            </div>
          </div>
        </button>
        </>
        )}
      </div>

      <div className="mt-auto pb-4" />
    </aside>
  );
}

/* ---------- 视觉嵌套容器 ---------- */

function IndentLevel2({ children }: { children: React.ReactNode }) {
  // 二级菜单组：相对一级缩进 16px，并在左侧加垂直分隔线
  return (
    <div className="relative pl-4 ml-2 mb-3 border-l border-border-soft">
      <div className="space-y-1.5 py-1">{children}</div>
    </div>
  );
}

function IndentLevel3({ children }: { children: React.ReactNode }) {
  // 三级菜单组：相对二级再缩进 16px，左侧再加一条更淡的分隔线
  return (
    <div className="relative pl-4 ml-2 my-1.5 border-l border-border-soft/70">
      <ol className="space-y-1">{children}</ol>
    </div>
  );
}

/* ---------- 一级标题 ---------- */

interface RootCategoryHeaderProps {
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: string;
  open: boolean;
  onToggle: () => void;
}

function RootCategoryHeader({
  title,
  subtitle,
  icon: Icon,
  tone,
  open,
  onToggle,
}: RootCategoryHeaderProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="w-full text-left rounded-lg border border-border-soft bg-surface-soft/70 hover:bg-surface-soft px-3 py-2.5 mb-1 mt-4 first:mt-0 flex items-center gap-2 transition-colors"
      aria-expanded={open}
    >
      <span className="shrink-0 w-5 h-5 flex items-center justify-center text-text-soft">
        {open ? (
          <ChevronDown className="w-3.5 h-3.5" />
        ) : (
          <ChevronRight className="w-3.5 h-3.5" />
        )}
      </span>
      <span className={cn("yz-icon-tile w-8 h-8 rounded-lg shrink-0", tone)}>
        <Icon className="w-[16px] h-[16px]" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-[13.5px] font-semibold text-text leading-tight">
          {title}
        </div>
        <div className="text-[11px] text-text-muted leading-tight mt-0.5">
          {subtitle}
        </div>
      </div>
    </button>
  );
}

/* ---------- 二级标题 ---------- */

interface CategoryHeaderProps {
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: string;
  active: boolean;
  open: boolean;
  onClickTitle: () => void;
  onToggle: () => void;
}

function CategoryHeader({
  title,
  subtitle,
  icon: Icon,
  tone,
  active,
  open,
  onClickTitle,
  onToggle,
}: CategoryHeaderProps) {
  return (
    <div
      className={cn(
        "flex items-center gap-1.5 rounded-lg px-2 py-1.5 transition-colors relative",
        active ? "bg-brand-soft/70" : "hover:bg-surface-soft",
      )}
    >
      {active && (
        <span className="absolute -left-[1px] top-2 bottom-2 w-[3px] rounded-r bg-brand" />
      )}
      <button
        type="button"
        onClick={onToggle}
        className="shrink-0 w-5 h-5 flex items-center justify-center text-text-muted hover:text-text-soft"
        aria-label={open ? "折叠" : "展开"}
      >
        {open ? (
          <ChevronDown className="w-3.5 h-3.5" />
        ) : (
          <ChevronRight className="w-3.5 h-3.5" />
        )}
      </button>
      <button
        type="button"
        onClick={onClickTitle}
        className="flex items-center gap-2 flex-1 min-w-0 text-left"
      >
        <span className={cn("yz-icon-tile shrink-0 rounded-lg w-7 h-7", tone)}>
          <Icon className="w-[14px] h-[14px]" />
        </span>
        <div className="min-w-0 flex-1">
          <div
            className={cn(
              "text-[12.5px] font-semibold leading-tight",
              active ? "text-brand" : "text-text",
            )}
          >
            {title}
          </div>
          <div className="text-[10.5px] text-text-muted leading-tight mt-0.5">
            {subtitle}
          </div>
        </div>
      </button>
    </div>
  );
}

/* ---------- 三级步骤行 ---------- */

interface StepRowProps {
  active: boolean;
  done: boolean;
  icon: React.ComponentType<{ className?: string }>;
  tone: string;
  label: string;
  hint: string;
  onClick: () => void;
}

function StepRow({ active, done, icon: Icon, tone, label, hint, onClick }: StepRowProps) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className={cn(
          "w-full text-left rounded-md transition-colors flex items-center gap-2 px-2 py-1.5 relative",
          active
            ? "bg-brand-soft text-brand font-semibold"
            : "text-text-soft hover:bg-surface-soft",
        )}
      >
        {active && (
          <span className="absolute -left-[1px] top-1.5 bottom-1.5 w-[3px] rounded-r bg-brand" />
        )}
        <span
          className={cn(
            "yz-icon-tile shrink-0 rounded-md",
            active ? "yz-icon-tile-brand" : tone,
          )}
          style={{ width: 24, height: 24 }}
        >
          <Icon className="w-[12px] h-[12px]" />
        </span>
        <div className="min-w-0 flex-1">
          <div
            className={cn(
              "text-[12px] leading-tight",
              active ? "text-brand" : "text-text",
            )}
          >
            {label}
          </div>
          <div className="text-[10px] leading-tight mt-0.5 text-text-muted">
            {hint}
          </div>
        </div>
        {done && !active && (
          <span className="yz-badge yz-badge-success !px-1 !py-0">
            <Check className="w-3 h-3" strokeWidth={3} />
          </span>
        )}
      </button>
    </li>
  );
}
