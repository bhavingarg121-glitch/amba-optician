import { NextResponse } from "next/server";
import { getCurrentSession, PERMISSIONS } from "@/lib/auth/session";
import { getDemoDb, saveDemoDb } from "@/lib/db/demo-store";
import {
  createAutomationInDb,
  listAutomationsFromDb,
} from "@/lib/db/supabase-ops-extra";
import { isProductionEnv, isSupabaseConfigured } from "@/lib/env";
import { automationRuleCreateSchema } from "@/lib/validation/schemas";
import { generateId } from "@/lib/utils";
import type { AutomationRule } from "@/types/domain";

export async function GET() {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (isSupabaseConfigured()) {
    return NextResponse.json(await listAutomationsFromDb(session.storeId));
  }
  if (isProductionEnv()) {
    return NextResponse.json({ error: "Database is not configured for production" }, { status: 503 });
  }

  const db = getDemoDb();
  return NextResponse.json({
    rules: db.automationRules,
    scheduledJobs: db.scheduledJobs,
    executions: db.executions,
  });
}

export async function POST(request: Request) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!PERMISSIONS.configureAutomations(session.role)) {
    return NextResponse.json(
      { error: "Only Owner or Manager can create automation rules" },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const parsed = automationRuleCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid rule" },
        { status: 400 }
      );
    }

    if (isSupabaseConfigured()) {
      const rule = await createAutomationInDb(session.storeId, session.id, parsed.data);
      return NextResponse.json({ rule }, { status: 201 });
    }
    if (isProductionEnv()) {
      return NextResponse.json({ error: "Database is not configured for production" }, { status: 503 });
    }

    const db = getDemoDb();
    const now = new Date().toISOString();
    const rule: AutomationRule = {
      id: generateId("rule"),
      storeId: db.store.id,
      name: parsed.data.name,
      description: parsed.data.description,
      trigger: parsed.data.trigger,
      conditions: parsed.data.conditions,
      audienceSegment: parsed.data.audienceSegment,
      delayHours: parsed.data.delayHours,
      actions:
        parsed.data.actions.length > 0
          ? parsed.data.actions
          : [
              {
                id: generateId("act"),
                type: "send_whatsapp_template",
                config: { templateName: parsed.data.templateName },
              },
            ],
      templateName: parsed.data.templateName,
      isActive: parsed.data.isActive,
      requiresApproval: parsed.data.requiresApproval,
      executionCount: 0,
      lastExecutedAt: null,
      createdAt: now,
      updatedAt: now,
    };

    db.automationRules.unshift(rule);
    db.auditLogs.unshift({
      id: generateId("aud"),
      storeId: db.store.id,
      actorStaffId: session.id,
      actorName: session.fullName,
      action: "automation.created",
      entityType: "automation_rule",
      entityId: rule.id,
      details: `Created automation rule "${rule.name}"`,
      createdAt: now,
    });
    saveDemoDb(db);

    return NextResponse.json({ rule }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Failed to create automation rule" },
      { status: 500 }
    );
  }
}
