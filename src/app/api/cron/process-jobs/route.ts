import { NextResponse } from "next/server";
import { getServerEnv, isProductionEnv, isSupabaseConfigured } from "@/lib/env";
import { processDueJobsInDb } from "@/lib/db/supabase-ops";
import { processDueScheduledJobs } from "@/lib/automation/engine";

export async function POST(request: Request) {
  const env = getServerEnv();
  if (!env.cronSecret) {
    return NextResponse.json(
      { error: "CRON_SECRET is not configured" },
      { status: 503 }
    );
  }
  const authHeader = request.headers.get("authorization");
  if (authHeader !== `Bearer ${env.cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized cron call" }, { status: 401 });
  }

  if (isSupabaseConfigured()) {
    const result = await processDueJobsInDb();
    return NextResponse.json({ ok: true, ...result });
  }

  if (isProductionEnv()) {
    return NextResponse.json(
      { error: "Database is not configured for production" },
      { status: 503 }
    );
  }

  const result = await processDueScheduledJobs();
  return NextResponse.json({ ok: true, ...result });
}
