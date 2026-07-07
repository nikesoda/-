/**
 * 任务持久化客户端：与 /api/tasks 通信
 */
import type {
  ProductInfo,
  UploadedDoc,
  ProductImage,
  ArticleTopic,
  ArticleDraft,
  TaskMode,
} from "./types";

export type { TaskMode };

/** DB 存储用的任务记录 */
export interface TaskRecord {
  id: string;
  title: string;
  mode: TaskMode;
  status: "running" | "completed" | "failed" | "cancelled";
  autopilot_stage: string;
  autopilot_phase: string;
  autopilot_message?: string | null;
  product_info?: ProductInfo | null;
  product_summary?: string | null;
  product_docs?: UploadedDoc[] | null;
  product_images?: ProductImage[] | null;
  topics?: ArticleTopic[] | null;
  articles?: ArticleDraft[] | null;
  completed_articles: number;
  duration_ms: number;
  started_at: string;
  finished_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface DashboardStats {
  total_tasks: number;
  completed_tasks: number;
  running_tasks: number;
  total_articles: number;
  total_duration_ms: number;
  total_duration_hours: number;
  saved_work_hours: number;
  by_mode?: Record<TaskMode, { tasks: number; articles: number; duration_ms: number }>;
}

export interface DashboardData {
  stats: DashboardStats;
  recent: Pick<
    TaskRecord,
    | "id"
    | "title"
    | "mode"
    | "status"
    | "completed_articles"
    | "duration_ms"
    | "started_at"
    | "finished_at"
    | "created_at"
  >[];
}

const ACTIVE_TASK_KEY = "yz_active_task_id";

export function getActiveTaskId(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(ACTIVE_TASK_KEY);
}

export function setActiveTaskId(id: string | null) {
  if (typeof window === "undefined") return;
  if (id) window.localStorage.setItem(ACTIVE_TASK_KEY, id);
  else window.localStorage.removeItem(ACTIVE_TASK_KEY);
}

export interface LaunchTaskPayload {
  title: string;
  mode?: TaskMode;
  docs?: import("./types").UploadedDoc[];
  images?: import("./types").ProductImage[];
  overrides?: Partial<import("./types").ProductInfo>;
}

export async function createTask(payload: LaunchTaskPayload): Promise<TaskRecord> {
  // 提交给 /api/tasks，后端会保存初始 docs/images，并触发后台 runner
  const body: Record<string, unknown> = { title: payload.title };
  if (payload.mode) body.mode = payload.mode;
  if (payload.docs?.length) body.product_docs = payload.docs;
  if (payload.images?.length) body.product_images = payload.images;
  if (payload.overrides && Object.keys(payload.overrides).length) {
    body.product_info_overrides = payload.overrides;
  }
  const r = await fetch("/api/tasks", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const d = await r.json();
  if (!d.success) throw new Error(d.error || "创建任务失败");
  return d.task as TaskRecord;
}

export async function patchTask(id: string, payload: Partial<TaskRecord>): Promise<TaskRecord> {
  const r = await fetch(`/api/tasks/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const d = await r.json();
  if (!d.success) throw new Error(d.error || "更新任务失败");
  return d.task as TaskRecord;
}

export async function getTask(id: string): Promise<TaskRecord | null> {
  const r = await fetch(`/api/tasks/${id}`, { cache: "no-store" });
  if (r.status === 404) return null;
  const d = await r.json();
  if (!d.success) return null;
  return d.task as TaskRecord;
}

export async function getActiveTask(): Promise<TaskRecord | null> {
  const r = await fetch(`/api/tasks?scope=active`, { cache: "no-store" });
  const d = await r.json();
  if (!d.success) return null;
  return (d.task as TaskRecord) || null;
}

export async function listTasks(status?: string): Promise<TaskRecord[]> {
  const url = status ? `/api/tasks?status=${encodeURIComponent(status)}` : `/api/tasks`;
  const r = await fetch(url, { cache: "no-store" });
  const d = await r.json();
  if (!d.success) return [];
  return (d.tasks || []) as TaskRecord[];
}

export async function getDashboard(): Promise<DashboardData | null> {
  const r = await fetch(`/api/tasks?scope=dashboard`, { cache: "no-store" });
  const d = await r.json();
  if (!d.success) return null;
  return { stats: d.stats, recent: d.recent };
}

export async function deleteTask(id: string): Promise<void> {
  await fetch(`/api/tasks/${id}`, { method: "DELETE" });
}

export function formatHours(ms: number): string {
  return `${(ms / 1000 / 3600).toFixed(2)}h`;
}

/**
 * 防抖节流：避免 patch 风暴。每个 task id 维护一个 pending payload，间隔 timeMs 内合并提交。
 */
export function createTaskPersister(taskId: string, intervalMs = 1500) {
  let pending: Partial<TaskRecord> | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let inflight = false;

  async function flush() {
    if (!pending) return;
    if (inflight) {
      timer = setTimeout(flush, 200);
      return;
    }
    const payload = pending;
    pending = null;
    inflight = true;
    try {
      await patchTask(taskId, payload);
    } catch {
      // 忽略偶发失败，下一次 flush 会重试
    } finally {
      inflight = false;
    }
  }

  return {
    queue(payload: Partial<TaskRecord>) {
      pending = { ...(pending || {}), ...payload };
      if (timer) clearTimeout(timer);
      timer = setTimeout(flush, intervalMs);
    },
    async flushNow(payload?: Partial<TaskRecord>) {
      if (payload) pending = { ...(pending || {}), ...payload };
      if (timer) clearTimeout(timer);
      timer = null;
      await flush();
    },
  };
}
