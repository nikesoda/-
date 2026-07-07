/**
 * 本地 JSON 文件数据库 —— 替代 Supabase
 * 用于在本地开发时模拟任务存储
 */
import * as fs from "fs";
import * as path from "path";

const DB_PATH = path.join(process.cwd(), ".local-db");
const TASKS_FILE = path.join(DB_PATH, "tasks.json");

// 确保数据库目录存在
function ensureDir() {
  if (!fs.existsSync(DB_PATH)) {
    fs.mkdirSync(DB_PATH, { recursive: true });
  }
  if (!fs.existsSync(TASKS_FILE)) {
    fs.writeFileSync(TASKS_FILE, "[]", "utf-8");
  }
}

interface TaskRecord {
  id: string;
  title: string;
  mode: string;
  status: string;
  autopilot_stage: string;
  autopilot_phase: string;
  autopilot_message?: string | null;
  product_info?: Record<string, unknown> | null;
  product_summary?: string | null;
  product_docs?: unknown[] | null;
  product_images?: unknown[] | null;
  topics?: unknown[] | null;
  articles?: unknown[] | null;
  completed_articles?: number;
  duration_ms?: number;
  started_at?: string;
  finished_at?: string | null;
  created_at: string;
  updated_at: string;
}

function readTasks(): TaskRecord[] {
  ensureDir();
  try {
    const raw = fs.readFileSync(TASKS_FILE, "utf-8");
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

function writeTasks(tasks: TaskRecord[]) {
  ensureDir();
  fs.writeFileSync(TASKS_FILE, JSON.stringify(tasks, null, 2), "utf-8");
}

function generateId(): string {
  return `task_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export const db = {
  tasks: {
    list(filter?: { status?: string; order?: { by: string; dir: "asc" | "desc" }; limit?: number }): TaskRecord[] {
      let tasks = readTasks();
      if (filter?.status) {
        tasks = tasks.filter((t) => t.status === filter.status);
      }
      // 默认按创建时间降序
      tasks.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      if (filter?.limit) {
        tasks = tasks.slice(0, filter.limit);
      }
      return tasks;
    },

    getById(id: string): TaskRecord | null {
      const tasks = readTasks();
      return tasks.find((t) => t.id === id) || null;
    },

    getActive(): TaskRecord | null {
      const tasks = readTasks();
      return tasks.filter((t) => t.status === "running").sort(
        (a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
      )[0] || null;
    },

    create(data: Partial<TaskRecord>): TaskRecord {
      const tasks = readTasks();
      const now = new Date().toISOString();
      const task: TaskRecord = {
        id: generateId(),
        title: data.title || "自动化任务",
        mode: data.mode || "single_product_20",
        status: data.status || "running",
        autopilot_stage: data.autopilot_stage || "idle",
        autopilot_phase: data.autopilot_phase || "idle",
        created_at: now,
        updated_at: now,
        ...data,
      };
      tasks.push(task);
      writeTasks(tasks);
      return task;
    },

    update(id: string, patch: Partial<TaskRecord>): TaskRecord | null {
      const tasks = readTasks();
      const idx = tasks.findIndex((t) => t.id === id);
      if (idx === -1) return null;
      tasks[idx] = { ...tasks[idx], ...patch, updated_at: new Date().toISOString() };
      writeTasks(tasks);
      return tasks[idx];
    },

    delete(id: string): boolean {
      const tasks = readTasks();
      const filtered = tasks.filter((t) => t.id !== id);
      if (filtered.length === tasks.length) return false;
      writeTasks(filtered);
      return true;
    },
  },
};
