"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Sidebar } from "@/components/sidebar";
import { ProductStep } from "@/components/steps/product-step";
import { TopicsStep } from "@/components/steps/topics-step";
import { ArticleStep } from "@/components/steps/article-step";
import { ImagesStep } from "@/components/steps/images-step";
import { PolishStep } from "@/components/steps/polish-step";
import { Dashboard } from "@/components/views/dashboard";
import { MyDrafts } from "@/components/views/my-drafts";
import { WeeklyView } from "@/components/views/weekly-view";
import { B2cView } from "@/components/views/b2c-view";
import { B2cChatView } from "@/components/views/b2c-chat-view";
import { ProductConfigView } from "@/components/views/product-config-view";
import { HomePage } from "@/components/views/home-page";
import {
  ArticleDraft,
  ArticleTopic,
  AutopilotStage,
  B2cStepKey,
  B2cChatStepKey,
  ProductImage,
  ProductInfo,
  ProductProfile,
  StepKey,
  TaskMode,
  UploadedDoc,
  WeeklyStepKey,
} from "@/lib/types";
import { toast } from "sonner";
import { Bell, LayoutGrid, NotebookPen } from "lucide-react";
import {
  createTask,
  getTask,
  patchTask,
  setActiveTaskId,
} from "@/lib/task-store";

export function Workspace() {
  const [mode, setMode] = useState<TaskMode>("weekly_8");
  const [step, setStep] = useState<StepKey>("product");
  const [weeklyStep, setWeeklyStep] = useState<WeeklyStepKey>("product");
  const [b2cStep, setB2cStep] = useState<B2cStepKey>("product");
  const [b2cChatStep, setB2cChatStep] = useState<B2cChatStepKey>("product");
  const [topNav, setTopNav] = useState<"home" | "studio" | "operations" | "dashboard">(
    "home",
  );
  const [studioView, setStudioView] = useState<"mode" | "drafts">("mode");
  const [opsView, setOpsView] = useState<"product_config">("product_config");
  const [profile, setProfile] = useState<ProductProfile | null>(null);
  const [drafts, setDrafts] = useState<ArticleDraft[]>([]);
  const [activeArticleId, setActiveArticleId] = useState<string | null>(null);

  // 自动化进度
  const [stage, setStage] = useState<AutopilotStage>("idle");
  const [stageMessage, setStageMessage] = useState<string>("");

  // 任务持久化
  const [taskId, setTaskId] = useState<string | null>(null);
  const [activeTaskMode, setActiveTaskMode] =
    useState<TaskMode>("single_product_20");
  const abortRef = useRef<AbortController | null>(null);

  // ============ 页面刷新后恢复任务（拿 taskId 后由 polling 自动接管） ============
  const [restoring, setRestoring] = useState(true);
  useEffect(() => {
    // 每次刷新页面回到干净的工作台状态，不自动恢复历史任务。
    // 历史任务仍保存在「我的稿件」中，可主动打开查看。
    setActiveTaskId(null);
    setRestoring(false);
  }, []);

  // ============ 服务端任务轮询：把后台 runner 的进度水合到 UI ============
  useEffect(() => {
    if (!taskId) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const hydrate = (t: NonNullable<Awaited<ReturnType<typeof getTask>>>) => {
      if (cancelled) return;
      // mode 同步
      const m: TaskMode =
        t.mode === "weekly_8"
          ? "weekly_8"
          : t.mode === "b2c_marketing_5"
            ? "b2c_marketing_5"
            : t.mode === "b2c_chat_6"
              ? "b2c_chat_6"
              : "single_product_20";
      setActiveTaskMode(m);
      // Profile
      if (t.product_info) {
        setProfile({
          info: t.product_info,
          summary: t.product_summary || "",
          images: (t.product_images as ProductImage[]) || [],
          sourceDocs: (t.product_docs as UploadedDoc[]) || [],
        });
      } else if ((t.product_docs?.length || 0) > 0) {
        // weekly_8 模式下，product_info 可能还没识别出来，但已经有上传的文档
        setProfile((prev) =>
          prev || {
            info: {
              name: "",
              features: "",
              sellingPoints: "",
              audience: "",
              priceRange: "",
              extra: "",
            },
            summary: "",
            images: (t.product_images as ProductImage[]) || [],
            sourceDocs: (t.product_docs as UploadedDoc[]) || [],
          },
        );
      }
      // Drafts (优先全量 articles，没有时退化为 topics 占位)
      if (Array.isArray(t.articles) && t.articles.length > 0) {
        const next = t.articles as unknown as ArticleDraft[];
        setDrafts(next);
        setActiveArticleId((cur) =>
          cur && next.some((d) => d.id === cur) ? cur : next[0]?.id || null,
        );
      } else if (Array.isArray(t.topics) && t.topics.length > 0) {
        const tops = t.topics as ArticleTopic[];
        const initial: ArticleDraft[] = tops.map((tp) => ({
          id: tp.id,
          topic: tp,
          status: "pending",
          content: "",
          assets: { inline: [] },
        }));
        setDrafts(initial);
        setActiveArticleId((cur) => cur || initial[0]?.id || null);
      } else {
        setDrafts([]);
      }
      // Stage / message
      if (t.autopilot_stage) {
        const s = t.autopilot_stage as AutopilotStage;
        setStage(
          t.status === "completed"
            ? "done"
            : t.status === "failed"
              ? "failed"
              : s,
        );
        setStageMessage(t.autopilot_message || "");
      }
      // 自动跟随服务端阶段切换 step（用户手动切过的不打扰，仅在 product 时跟随）
      if (m === "single_product_20") {
        setStep((cur) => {
          if (cur && cur !== "product") return cur;
          if (t.status === "completed") return "polish";
          const st = t.autopilot_stage;
          if (st === "topicing") return "topics";
          if (st === "writing") return "article";
          if (st === "imaging") return "images";
          if (st === "done") return "polish";
          return cur;
        });
      } else if (m === "weekly_8") {
        setWeeklyStep((cur) => {
          if (cur && cur !== "product") return cur;
          if (t.status === "completed") return "polish";
          const st = t.autopilot_stage;
          if (st === "topicing") return "topics";
          if (st === "writing" || st === "imaging") return "article";
          if (st === "done") return "polish";
          return cur;
        });
      } else if (m === "b2c_marketing_5") {
        // b2c_marketing_5
        setB2cStep((cur) => {
          if (cur && cur !== "product") return cur;
          if (t.status === "completed") return "polish";
          const st = t.autopilot_stage;
          if (st === "topicing") return "knowledge";
          if (st === "writing") return "courseware";
          if (st === "imaging") return "polish";
          if (st === "done") return "polish";
          return cur;
        });
      } else if (m === "b2c_chat_6") {
        // b2c_chat_6
        setB2cChatStep((cur) => {
          if (cur && cur !== "product") return cur;
          if (t.status === "completed") return "polish";
          const st = t.autopilot_stage;
          if (st === "topicing") return "knowledge";
          if (st === "writing") return "chat";
          if (st === "imaging") return "polish";
          if (st === "done") return "polish";
          return cur;
        });
      }
    };

    const poll = async () => {
      if (cancelled) return;
      try {
        const t = await getTask(taskId);
        if (t) {
          hydrate(t);
          if (t.status === "running") {
            timer = setTimeout(poll, 2000);
          }
        }
      } catch (err) {
        console.error("[poll]", err);
        if (!cancelled) timer = setTimeout(poll, 5000);
      }
    };
    poll();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [taskId]);

  // ============ 切换 mode 时，如果当前激活任务 mode 不一致，清空展示 ============
  useEffect(() => {
    if (mode !== activeTaskMode) {
      // 当前激活任务和用户选择的 mode 不一致，清空展示，让用户上传开启新任务
      setProfile(null);
      setDrafts([]);
      setActiveArticleId(null);
      setStage("idle");
      setStageMessage("");
    }
  }, [mode, activeTaskMode]);

  // ============ 上传 → 创建后台任务（服务端 runner 自动跑） ============
  const extractFromUploads = useCallback(
    async (docs: UploadedDoc[], images: ProductImage[]) => {
      try {
        setStage("extracting");
        setStageMessage(
          "正在创建后台任务并启动 AI 主编，刷新页面也会继续运行…",
        );
        const task = await createTask({
          title: `单品 20 条·${new Date().toLocaleString("zh-CN", { hour12: false })}`,
          mode: "single_product_20",
          docs,
          images,
        });
        setTaskId(task.id);
        setActiveTaskId(task.id);
        setActiveTaskMode("single_product_20");
        setMode("single_product_20");
        // 立刻把上传内容回显，避免轮询前的空白
        setProfile({
          info: {
            name: "",
            features: "",
            sellingPoints: "",
            audience: "",
            priceRange: "",
            extra: "",
          },
          summary: "",
          images,
          sourceDocs: docs,
        });
        toast.success("任务已托管到后台，刷新页面也会继续跑");
      } catch (err) {
        const msg = err instanceof Error ? err.message : "启动任务失败";
        setStage("failed");
        setStageMessage(msg);
        toast.error(msg);
      }
    },
    [],
  );

  // ============ 单周 8 条：上传 → 创建 weekly_8 任务 ============
  const launchWeekly = useCallback(
    async (docs: UploadedDoc[]) => {
      try {
        setStage("extracting");
        setStageMessage(
          `正在创建后台任务并启动 AI 主编（${docs.length} 个产品 · 每篇 ≥1500 字）…`,
        );
        const task = await createTask({
          title: `单周 8 条·${new Date().toLocaleString("zh-CN", { hour12: false })}`,
          mode: "weekly_8",
          docs,
          images: [],
        });
        setTaskId(task.id);
        setActiveTaskId(task.id);
        setActiveTaskMode("weekly_8");
        setMode("weekly_8");
        setProfile({
          info: {
            name: "",
            features: "",
            sellingPoints: "",
            audience: "",
            priceRange: "",
            extra: "",
          },
          summary: "",
          images: [],
          sourceDocs: docs,
        });
        toast.success("单周 8 条流水线已启动，可继续刷新查看进度");
      } catch (err) {
        const msg = err instanceof Error ? err.message : "启动任务失败";
        setStage("failed");
        setStageMessage(msg);
        toast.error(msg);
      }
    },
    [],
  );

  // ============ B2c 营销课件：上传 → 创建 b2c_marketing_5 任务 ============
  const launchB2c = useCallback(async (docs: UploadedDoc[]) => {
    try {
      setStage("extracting");
      setStageMessage(
        `正在创建后台任务并启动 AI 主编（B2c 营销课件 · 5 篇 ≥2000 字）…`,
      );
      const task = await createTask({
        title: `B2c 营销课件·${new Date().toLocaleString("zh-CN", { hour12: false })}`,
        mode: "b2c_marketing_5",
        docs,
        images: [],
      });
      setTaskId(task.id);
      setActiveTaskId(task.id);
      setActiveTaskMode("b2c_marketing_5");
      setMode("b2c_marketing_5");
      setProfile({
        info: {
          name: "",
          features: "",
          sellingPoints: "",
          audience: "",
          priceRange: "",
          extra: "",
        },
        summary: "",
        images: [],
        sourceDocs: docs,
      });
      toast.success("B2c 营销课件任务已托管到后台");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "启动任务失败";
      setStage("failed");
      setStageMessage(msg);
      toast.error(msg);
    }
  }, []);

  // ============ B2c 私聊话术：上传 → 创建 b2c_chat_6 任务 ============
  const launchB2cChat = useCallback(async (docs: UploadedDoc[]) => {
    try {
      setStage("extracting");
      setStageMessage(
        `正在创建后台任务并启动 AI 主编（B2c 私聊话术 · 6 条话术）…`,
      );
      const task = await createTask({
        title: `B2c 私聊话术·${new Date().toLocaleString("zh-CN", { hour12: false })}`,
        mode: "b2c_chat_6",
        docs,
        images: [],
      });
      setTaskId(task.id);
      setActiveTaskId(task.id);
      setActiveTaskMode("b2c_chat_6");
      setMode("b2c_chat_6");
      setProfile({
        info: {
          name: "",
          features: "",
          sellingPoints: "",
          audience: "",
          priceRange: "",
          extra: "",
        },
        summary: "",
        images: [],
        sourceDocs: docs,
      });
      toast.success("B2c 私聊话术任务已托管到后台");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "启动任务失败";
      setStage("failed");
      setStageMessage(msg);
      toast.error(msg);
    }
  }, []);

  // ============ 用户手动「更新资料」 → 取消旧任务，启动新任务 ============
  const updateProfile = useCallback(async (next: ProductProfile) => {
    try {
      setStage("extracting");
      setStageMessage(
        "已暂停旧任务，按修改后的资料重新启动后台任务…",
      );
      const task = await createTask({
        title:
          next.info.name ||
          `任务 ${new Date().toLocaleString("zh-CN", { hour12: false })}`,
        mode: "single_product_20",
        docs: next.sourceDocs,
        images: next.images,
        overrides: next.info,
      });
      setTaskId(task.id);
      setActiveTaskId(task.id);
      setActiveTaskMode("single_product_20");
      setMode("single_product_20");
      setProfile(next);
      setDrafts([]);
      setActiveArticleId(null);
      toast.success("已重启后台任务并继续后台跑");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "重启任务失败";
      setStage("failed");
      setStageMessage(msg);
      toast.error(msg);
    }
  }, []);

  // ============ 步骤完成度 ============
  const completedSingle = useMemo(() => {
    const set = new Set<StepKey>();
    if (mode === "single_product_20" && activeTaskMode === "single_product_20") {
      if (profile) set.add("product");
      if (drafts.length > 0) set.add("topics");
      if (drafts.some((d) => d.status === "done")) set.add("article");
      if (drafts.some((d) => d.assets.cover)) set.add("images");
      if (drafts.some((d) => d.finalContent)) set.add("polish");
    }
    return set;
  }, [mode, activeTaskMode, profile, drafts]);

  const completedWeekly = useMemo(() => {
    const set = new Set<WeeklyStepKey>();
    if (mode === "weekly_8" && activeTaskMode === "weekly_8") {
      if (profile) set.add("product");
      if (drafts.some((d) => d.topic.angle)) set.add("topics");
      if (drafts.some((d) => d.status === "done")) set.add("article");
      if (stage === "done") set.add("polish");
    }
    return set;
  }, [mode, activeTaskMode, profile, drafts, stage]);

  const completedB2c = useMemo(() => {
    const set = new Set<B2cStepKey>();
    if (mode === "b2c_marketing_5" && activeTaskMode === "b2c_marketing_5") {
      if (profile && profile.sourceDocs.length > 0) set.add("product");
      if (profile?.summary) set.add("knowledge");
      if (drafts.some((d) => d.status === "done")) set.add("courseware");
      if (drafts.some((d) => d.finalContent) || stage === "done")
        set.add("polish");
    }
    return set;
  }, [mode, activeTaskMode, profile, drafts, stage]);

  const completedB2cChat = useMemo(() => {
    const set = new Set<B2cChatStepKey>();
    if (mode === "b2c_chat_6" && activeTaskMode === "b2c_chat_6") {
      if (profile && profile.sourceDocs.length > 0) set.add("product");
      if (profile?.summary) set.add("knowledge");
      if (drafts.some((d) => d.status === "done")) set.add("chat");
      if (drafts.some((d) => d.finalContent) || stage === "done")
        set.add("polish");
    }
    return set;
  }, [mode, activeTaskMode, profile, drafts, stage]);


  const updateAssets = useCallback(
    (articleId: string, assets: ArticleDraft["assets"]) => {
      setDrafts((prev) =>
        prev.map((d) => (d.id === articleId ? { ...d, assets } : d)),
      );
    },
    [],
  );

  const updateFinal = useCallback(
    (articleId: string, finalContent: string) => {
      setDrafts((prev) =>
        prev.map((d) => (d.id === articleId ? { ...d, finalContent } : d)),
      );
    },
    [],
  );

  // ============ 持久化重要状态变更（轻量 patch · 仅在用户视图与后台任务同 mode 时） ============
  const patchDebounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!taskId) return;
    if (mode !== activeTaskMode) return; // 避免误覆盖
    if (patchDebounce.current) clearTimeout(patchDebounce.current);
    patchDebounce.current = setTimeout(async () => {
      try {
        await patchTask(taskId, {
          autopilot_stage: stage,
          autopilot_message: stageMessage || undefined,
          articles: drafts,
          completed_articles: drafts.filter((d) => d.status === "done").length,
          status:
            stage === "done"
              ? "completed"
              : stage === "failed"
                ? "failed"
                : "running",
          ...(stage === "done"
            ? { finished_at: new Date().toISOString() }
            : {}),
        });
      } catch {
        /* best-effort */
      }
    }, 800);
  }, [taskId, mode, activeTaskMode, stage, stageMessage, drafts]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  // 仅在 mode === activeTaskMode 时才展示 drafts
  const viewDrafts = mode === activeTaskMode ? drafts : [];
  const viewProfile = mode === activeTaskMode ? profile : null;

  const articleTopics = viewDrafts
    .map((d) => d.topic)
    .filter((t) => t.style === "article");
  const reviewTopics = viewDrafts
    .map((d) => d.topic)
    .filter((t) => t.style === "review");

  void restoring;

  return (
    <div className="min-h-screen flex flex-col bg-bg">
      {/* 顶栏 */}
      <header className="sticky top-0 z-30 border-b border-border bg-surface/95 backdrop-blur">
        <div className="px-6 h-16 flex items-center justify-between gap-6">
          {/* 宽版 Logo */}
          <div className="flex items-center gap-3 min-w-[260px]">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-brand to-violet flex items-center justify-center shadow-md">
              <NotebookPen className="w-5 h-5 text-white" strokeWidth={2.2} />
            </div>
            <div className="leading-tight">
              <div className="flex items-baseline gap-2">
                <span className="text-[20px] font-bold text-text tracking-tight">
                  伊匠
                </span>
                <span className="text-[12px] text-text-muted tracking-[0.18em] uppercase">
                  IZONE Studio
                </span>
              </div>
              <p className="text-[12px] text-text-soft">
                部门 AI 自动化工作台
              </p>
            </div>
          </div>

          {/* 顶部 Tab 风格导航 */}
          <nav className="hidden md:flex items-center gap-1">
            {[
              { id: "home" as const, label: "首页" },
              { id: "studio" as const, label: "内容小组工作台" },
              { id: "operations" as const, label: "运营小组工作台" },
              { id: "dashboard" as const, label: "数据看板" },
            ].map((t) => {
              const active = topNav === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTopNav(t.id)}
                  className={
                    active
                      ? "relative px-4 h-10 text-sm font-semibold text-brand"
                      : "px-4 h-10 text-sm text-text-muted hover:text-text-soft transition"
                  }
                >
                  {t.label}
                  {active && (
                    <span className="absolute left-3 right-3 -bottom-[1px] h-[2px] bg-brand rounded-full" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* 右侧用户 */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="relative w-9 h-9 rounded-lg hover:bg-surface-soft flex items-center justify-center text-text-soft transition"
              aria-label="通知"
            >
              <Bell className="w-[18px] h-[18px]" />
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-rose" />
            </button>
            <div className="flex items-center gap-2 pl-3 border-l border-border">
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-amber to-rose flex items-center justify-center text-white text-xs font-semibold">
                YZ
              </div>
              <div className="hidden md:block leading-tight">
                <div className="text-[13px] font-medium text-text">
                  伊匠管理员
                </div>
                <div className="text-[11px] text-text-muted">
                  Administrator
                </div>
              </div>
            </div>
          </div>
        </div>
      </header>

      <div className="flex-1 flex">
        {topNav !== "home" && topNav !== "dashboard" && (
          <Sidebar
            mode={mode}
            step={step}
            weeklyStep={weeklyStep}
            b2cStep={b2cStep}
            b2cChatStep={b2cChatStep}
            view={studioView}
            topNav={topNav}
            onSelectMode={(m) => {
              setMode(m);
              setStudioView("mode");
            }}
            onSelectStep={(s) => {
              setStep(s);
              setStudioView("mode");
            }}
            onSelectWeeklyStep={(s) => {
              setWeeklyStep(s);
              setStudioView("mode");
            }}
            onSelectB2cStep={(s) => {
              setB2cStep(s);
              setStudioView("mode");
            }}
            onSelectB2cChatStep={(s) => {
              setB2cChatStep(s);
              setStudioView("mode");
            }}
            onSelectDrafts={() => setStudioView("drafts")}
            onSelectProductConfig={() => setOpsView("product_config")}
            completedSingle={completedSingle}
            completedWeekly={completedWeekly}
            completedB2c={completedB2c}
            completedB2cChat={completedB2cChat}
          />
        )}

        <main className="flex-1 min-w-0">
          {topNav === "home" ? (
            <HomePage />
          ) : (
          <div className="max-w-[1280px] mx-auto px-6 py-6 lg:py-8">
            {topNav === "dashboard" && <Dashboard />}
            {topNav === "operations" && opsView === "product_config" && <ProductConfigView />}
            {topNav === "studio" && studioView === "drafts" && <MyDrafts />}

            {topNav === "studio" && studioView === "mode" && (
              <>
                {/* 面包屑 / 标题区 */}
                <div className="flex items-center gap-2 text-xs text-text-muted mb-4">
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span>
                    {mode === "b2c_marketing_5"
                      ? "B2c 产品私域营销"
                      : "公众号种草软文 AI 自动化"}
                  </span>
                  <span>/</span>
                  <span>
                    {mode === "single_product_20"
                      ? "单品 20 条软文"
                      : mode === "weekly_8"
                        ? "单周 8 条软文"
                        : "B2c 营销课件"}
                  </span>
                  <span>/</span>
                  <span className="text-text-soft">
                    {mode === "single_product_20"
                      ? step === "product"
                        ? "产品资料"
                        : step === "topics"
                          ? "选题构思"
                          : step === "article"
                            ? "软文撰写"
                            : step === "images"
                              ? "配图制作"
                              : "终稿润色"
                      : mode === "weekly_8"
                        ? weeklyStep === "product"
                          ? "产品资料"
                          : weeklyStep === "topics"
                            ? "选题构思"
                            : weeklyStep === "article"
                              ? "软文撰写"
                              : "排版润色"
                        : b2cStep === "product"
                          ? "产品资料"
                          : b2cStep === "knowledge"
                            ? "知识库提取"
                            : b2cStep === "courseware"
                              ? "群分享课件"
                              : "合规润色"}
                  </span>
                </div>

                {mode === "single_product_20" ? (
                  <>
                    {step === "product" && (
                      <ProductStep
                        profile={viewProfile}
                        isExtracting={stage === "extracting"}
                        onExtractFromUploads={extractFromUploads}
                        onUpdateProfile={updateProfile}
                      />
                    )}
                    {step === "topics" && (
                      <TopicsStep
                        articleTopics={articleTopics}
                        reviewTopics={reviewTopics}
                        generating={stage === "topicing"}
                      />
                    )}
                    {step === "article" && (
                      <ArticleStep
                        drafts={viewDrafts}
                        activeId={activeArticleId}
                        onSelect={setActiveArticleId}
                      />
                    )}
                    {step === "images" && (
                      <ImagesStep
                        drafts={viewDrafts}
                        productName={viewProfile?.info.name || ""}
                        activeId={activeArticleId}
                        onSelect={setActiveArticleId}
                        onUpdateAssets={updateAssets}
                      />
                    )}
                    {step === "polish" && (
                      <PolishStep
                        drafts={viewDrafts}
                        productImages={viewProfile?.images || []}
                        activeId={activeArticleId}
                        onSelect={setActiveArticleId}
                        onUpdateFinal={updateFinal}
                      />
                    )}
                  </>
                ) : mode === "weekly_8" ? (
                  <WeeklyView
                    step={weeklyStep}
                    drafts={viewDrafts}
                    uploadedDocs={viewProfile?.sourceDocs || []}
                    stage={stage}
                    isLoadingTask={false}
                    onLaunch={launchWeekly}
                  />
                ) : mode === "b2c_marketing_5" ? (
                  <B2cView
                    step={b2cStep}
                    drafts={viewDrafts}
                    uploadedDocs={viewProfile?.sourceDocs || []}
                    knowledgeMarkdown={viewProfile?.summary || ""}
                    productName={viewProfile?.info.name || ""}
                    stage={stage}
                    stageMessage={stageMessage}
                    onLaunch={launchB2c}
                  />
                ) : (
                  <B2cChatView
                    step={b2cChatStep}
                    drafts={viewDrafts}
                    uploadedDocs={viewProfile?.sourceDocs || []}
                    knowledgeMarkdown={viewProfile?.summary || ""}
                    productName={viewProfile?.info.name || ""}
                    stage={stage}
                    stageMessage={stageMessage}
                    onLaunch={launchB2cChat}
                  />
                )}
              </>
            )}
          </div>
          )}
        </main>
      </div>

    </div>
  );
}

export type { ProductInfo };
