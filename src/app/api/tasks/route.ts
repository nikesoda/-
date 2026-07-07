import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/local-db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const LIST_FIELDS = [
  'id', 'title', 'mode', 'status', 'autopilot_stage',
  'autopilot_phase', 'completed_articles', 'duration_ms',
  'started_at', 'finished_at', 'created_at', 'updated_at',
];

// GET /api/tasks
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const scope = url.searchParams.get('scope');
  const status = url.searchParams.get('status');

  if (scope === 'active') {
    const task = db.tasks.getActive();
    return NextResponse.json({ success: true, task: task || null });
  }

  if (scope === 'dashboard') {
    const all = db.tasks.list({ limit: 500 });

    let total_articles = 0;
    let total_duration_ms = 0;
    let completed_tasks = 0;
    let running_tasks = 0;
    const by_mode: Record<string, { tasks: number; articles: number; duration_ms: number }> = {
      single_product_20: { tasks: 0, articles: 0, duration_ms: 0 },
      weekly_8: { tasks: 0, articles: 0, duration_ms: 0 },
      b2c_marketing_5: { tasks: 0, articles: 0, duration_ms: 0 },
      b2c_chat_6: { tasks: 0, articles: 0, duration_ms: 0 },
    };
    for (const t of all) {
      const articles = Number(t.completed_articles || 0);
      const dur = Number(t.duration_ms || 0);
      const mode = (t.mode as string) || 'single_product_20';
      if (t.status === 'completed') {
        completed_tasks += 1;
        total_articles += articles;
        total_duration_ms += dur;
        if (by_mode[mode]) {
          by_mode[mode].tasks += 1;
          by_mode[mode].articles += articles;
          by_mode[mode].duration_ms += dur;
        }
      } else if (t.status === 'running') {
        running_tasks += 1;
      }
    }
    const total_duration_hours = Number((total_duration_ms / 1000 / 3600).toFixed(2));
    const saved_work_hours = Number((total_articles * 0.5).toFixed(2));

    return NextResponse.json({
      success: true,
      stats: {
        total_tasks: all.length,
        completed_tasks,
        running_tasks,
        total_articles,
        total_duration_ms,
        total_duration_hours,
        saved_work_hours,
        by_mode,
      },
      recent: all.slice(0, 12).map((t) => {
        const picked: Record<string, unknown> = {};
        for (const f of LIST_FIELDS) {
          if (f in t) picked[f] = (t as unknown as Record<string, unknown>)[f];
        }
        return picked;
      }),
    });
  }

  // List
  let tasks = db.tasks.list({ limit: 100 });
  if (status === 'running') {
    tasks = tasks.filter((t) => t.status === 'running');
  } else if (status === 'completed') {
    tasks = tasks.filter((t) => t.status === 'completed');
  }

  return NextResponse.json({ success: true, tasks });
}

// POST /api/tasks
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const now = new Date().toISOString();

  // Cancel existing running tasks
  const running = db.tasks.list({ status: 'running' });
  for (const t of running) {
    db.tasks.update(t.id, { status: 'cancelled', updated_at: now });
  }

  const mode =
    body.mode === 'weekly_8'
      ? 'weekly_8'
      : body.mode === 'b2c_marketing_5'
        ? 'b2c_marketing_5'
        : body.mode === 'b2c_chat_6'
          ? 'b2c_chat_6'
          : 'single_product_20';
  
  const insertPayload: Record<string, unknown> = {
    title: typeof body.title === 'string' ? body.title : '自动化任务',
    mode,
    status: 'running',
    autopilot_stage: 'extracting',
    autopilot_phase: 'idle',
    started_at: now,
    created_at: now,
    updated_at: now,
  };
  for (const k of [
    'product_info',
    'product_summary',
    'product_docs',
    'product_images',
    'topics',
    'articles',
  ]) {
    if (k in body) insertPayload[k] = body[k];
  }
  if (
    body.product_info_overrides &&
    typeof body.product_info_overrides === 'object' &&
    !Array.isArray(body.product_info_overrides)
  ) {
    insertPayload.product_info = {
      ...(insertPayload.product_info as Record<string, unknown> || {}),
      ...(body.product_info_overrides as Record<string, unknown>),
    };
  }

  const task = db.tasks.create(insertPayload);
  return NextResponse.json({ success: true, task });
}
