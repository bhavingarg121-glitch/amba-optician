import { NextResponse } from "next/server";
import { getCurrentSession, PERMISSIONS } from "@/lib/auth/session";
import { getDemoDb, saveDemoDb } from "@/lib/db/demo-store";
import {
  createCampaignInDb,
  listCampaignsFromDb,
} from "@/lib/db/supabase-ops-extra";
import { isProductionEnv, isSupabaseConfigured } from "@/lib/env";
import { campaignCreateSchema } from "@/lib/validation/schemas";
import { evaluateSegment } from "@/lib/segmentation/engine";
import { generateId } from "@/lib/utils";
import type { Campaign } from "@/types/domain";

export async function GET() {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (isSupabaseConfigured()) {
    return NextResponse.json({ campaigns: await listCampaignsFromDb(session.storeId) });
  }
  if (isProductionEnv()) {
    return NextResponse.json({ error: "Database is not configured for production" }, { status: 503 });
  }

  const db = getDemoDb();
  return NextResponse.json({ campaigns: db.campaigns });
}

export async function POST(request: Request) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!PERMISSIONS.createCampaigns(session.role)) {
    return NextResponse.json(
      { error: "Only Owner or Manager can create campaigns" },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const parsed = campaignCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid campaign data" },
        { status: 400 }
      );
    }

    if (isSupabaseConfigured()) {
      const campaign = await createCampaignInDb(session.storeId, session.id, parsed.data);
      return NextResponse.json({ campaign }, { status: 201 });
    }
    if (isProductionEnv()) {
      return NextResponse.json({ error: "Database is not configured for production" }, { status: 503 });
    }

    const db = getDemoDb();
    const evalResult = evaluateSegment({
      customers: db.customers,
      purchases: db.purchases,
      preferences: db.preferences,
      suppressionList: db.suppressionList,
      segmentId: parsed.data.segmentId,
      requireMarketingConsent: true,
    });

    const now = new Date().toISOString();
    const eligibleCount = evalResult.eligibleForMarketing.length;
    const costPerMsg = db.store.whatsappConfig.estimatedCostPerMessageInr;

    const campaign: Campaign = {
      id: generateId("camp"),
      storeId: db.store.id,
      name: parsed.data.name,
      type: parsed.data.type,
      segmentId: parsed.data.segmentId,
      segmentName: parsed.data.segmentName,
      templateName: parsed.data.templateName,
      templateVariables: parsed.data.templateVariables,
      status: parsed.data.submitForApproval ? "pending_approval" : "draft",
      requiresApproval: true,
      approvedByStaffId: null,
      approvedAt: null,
      scheduledFor: parsed.data.scheduledFor ?? null,
      metrics: {
        totalTargeted: evalResult.totalMatched,
        eligibleRecipients: eligibleCount,
        excludedRecipients: evalResult.excludedCount,
        queued: 0,
        sent: 0,
        delivered: 0,
        read: 0,
        failed: 0,
        replies: 0,
        optOuts: 0,
      },
      estimatedCostInr: Number((eligibleCount * costPerMsg).toFixed(2)),
      simulated: db.store.whatsappConfig.testMode,
      createdByStaffId: session.id,
      createdAt: now,
      updatedAt: now,
    };

    db.campaigns.unshift(campaign);

    if (campaign.status === "pending_approval") {
      db.notifications.unshift({
        id: generateId("notif"),
        storeId: db.store.id,
        title: "Campaign Approval Required",
        message: `${session.fullName} submitted "${campaign.name}" (${eligibleCount} eligible customers).`,
        severity: "warning",
        isRead: false,
        link: `/campaigns/${campaign.id}`,
        createdAt: now,
      });
    }

    db.auditLogs.unshift({
      id: generateId("aud"),
      storeId: db.store.id,
      actorStaffId: session.id,
      actorName: session.fullName,
      action: "campaign.created",
      entityType: "campaign",
      entityId: campaign.id,
      details: `Created campaign "${campaign.name}" (${campaign.status})`,
      createdAt: now,
    });

    saveDemoDb(db);
    return NextResponse.json({ campaign }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Failed to create campaign" },
      { status: 500 }
    );
  }
}
