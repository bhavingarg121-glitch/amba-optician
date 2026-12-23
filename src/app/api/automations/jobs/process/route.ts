import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { processDueScheduledJobs } from "@/lib/automation/engine";

export async function POST(request: Request) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    jobId?: string;
    ignoreQuietHours?: boolean;
  };

  const result = await processDueScheduledJobs({
    specificJobId: body.jobId,
    ignoreQuietHours: body.ignoreQuietHours ?? true,
  });

  return NextResponse.json(result);
}
