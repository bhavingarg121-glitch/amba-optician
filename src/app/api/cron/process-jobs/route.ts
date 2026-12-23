import { NextResponse } from "next/server";
import { getServerEnv } from "@/lib/env";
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

  const result = await processDueScheduledJobs();
  return NextResponse.json({ ok: true, ...result });
}
