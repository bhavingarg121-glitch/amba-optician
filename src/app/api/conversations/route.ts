import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { getDemoDb } from "@/lib/db/demo-store";
import { listConversationsFromDb } from "@/lib/db/supabase-ops";
import { isProductionEnv, isSupabaseConfigured } from "@/lib/env";

export async function GET() {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (isSupabaseConfigured()) {
    try {
      return NextResponse.json(await listConversationsFromDb(session.storeId));
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Database query failed" },
        { status: 500 }
      );
    }
  }

  if (isProductionEnv()) {
    return NextResponse.json(
      { error: "Database is not configured for production" },
      { status: 503 }
    );
  }

  const db = getDemoDb();
  const conversations = [...db.conversations].sort(
    (a, b) =>
      new Date(b.lastMessageAt).getTime() -
      new Date(a.lastMessageAt).getTime()
  );

  return NextResponse.json({
    conversations,
    staff: db.staff,
    testMode: db.store.whatsappConfig.testMode,
  });
}
