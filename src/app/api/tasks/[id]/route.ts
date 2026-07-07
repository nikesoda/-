import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/local-db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// GET /api/tasks/[id]
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const task = db.tasks.getById(id);
  if (!task) {
    return NextResponse.json({ success: false, error: 'Task not found' }, { status: 404 });
  }
  return NextResponse.json({ success: true, task });
}

// PATCH /api/tasks/[id]
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const task = db.tasks.update(id, body);
  if (!task) {
    return NextResponse.json({ success: false, error: 'Task not found' }, { status: 404 });
  }
  return NextResponse.json({ success: true, task });
}

// DELETE /api/tasks/[id]
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const ok = db.tasks.delete(id);
  if (!ok) {
    return NextResponse.json({ success: false, error: 'Task not found' }, { status: 404 });
  }
  return NextResponse.json({ success: true });
}
