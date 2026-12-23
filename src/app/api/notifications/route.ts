import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { getDemoDb, saveDemoDb } from "@/lib/db/demo-store";

export async function GET() {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = getDemoDb();
  return NextResponse.json({
    notifications: db.notifications,
    unreadCount: db.notifications.filter((n) => !n.isRead).length,
  });
}

export async function PATCH(request: Request) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json()) as { id?: string; markAll?: boolean };
  const db = getDemoDb();

  if (body.markAll) {
    db.notifications.forEach((n) => {
      n.isRead = true;
    });
  } else if (body.id) {
    const item = db.notifications.find((n) => n.id === body.id);
    if (item) item.isRead = true;
  }

  saveDemoDb(db);
  return NextResponse.json({
    unreadCount: db.notifications.filter((n) => !n.isRead).length,
  });
}
