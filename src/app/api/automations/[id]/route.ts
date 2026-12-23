import { NextResponse } from "next/server";
import { getCurrentSession, PERMISSIONS } from "@/lib/auth/session";
import { getDemoDb, saveDemoDb } from "@/lib/db/demo-store";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const db = getDemoDb();
  const rule = db.automationRules.find((r) => r.id === id);
  if (!rule) {
    return NextResponse.json({ error: "Automation not found" }, { status: 404 });
  }

  const executions = db.executions.filter((e) => e.ruleId === id);
  const jobs = db.scheduledJobs.filter((j) => j.ruleId === id);

  return NextResponse.json({ rule, executions, jobs });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!PERMISSIONS.configureAutomations(session.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await context.params;
  const body = await request.json();
  const db = getDemoDb();
  const rule = db.automationRules.find((r) => r.id === id);
  if (!rule) {
    return NextResponse.json({ error: "Automation not found" }, { status: 404 });
  }

  if (typeof body.isActive === "boolean") rule.isActive = body.isActive;
  if (typeof body.requiresApproval === "boolean") {
    rule.requiresApproval = body.requiresApproval;
  }
  if (typeof body.delayHours === "number") rule.delayHours = body.delayHours;
  if (typeof body.name === "string") rule.name = body.name;
  if (typeof body.description === "string") rule.description = body.description;
  rule.updatedAt = new Date().toISOString();

  saveDemoDb(db);
  return NextResponse.json({ rule });
}
