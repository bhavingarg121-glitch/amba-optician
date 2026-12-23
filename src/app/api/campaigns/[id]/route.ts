import { NextResponse } from "next/server";
import { getCurrentSession, PERMISSIONS } from "@/lib/auth/session";
import { getDemoDb, saveDemoDb } from "@/lib/db/demo-store";
import { evaluateSegment } from "@/lib/segmentation/engine";
import { getWhatsAppProvider, renderTemplateBody } from "@/lib/whatsapp/provider";
import { generateId } from "@/lib/utils";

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
  const campaign = db.campaigns.find((c) => c.id === id);
  if (!campaign) {
    return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
  }

  const evalResult = evaluateSegment({
    customers: db.customers,
    purchases: db.purchases,
    preferences: db.preferences,
    suppressionList: db.suppressionList,
    segmentId: campaign.segmentId,
    requireMarketingConsent: true,
  });

  return NextResponse.json({
    campaign,
    eligibleCustomers: evalResult.eligibleForMarketing,
    excludedReasons: evalResult.excludedReasons,
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const { action } = (await request.json()) as {
    action?: "approve" | "reject" | "send" | "duplicate";
  };

  const db = getDemoDb();
  const campaign = db.campaigns.find((c) => c.id === id);
  if (!campaign) {
    return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
  }

  const now = new Date().toISOString();

  if (action === "approve") {
    if (!PERMISSIONS.approveCampaigns(session.role)) {
      return NextResponse.json(
        { error: "Only Store Owner can approve campaigns" },
        { status: 403 }
      );
    }
    campaign.status = "approved";
    campaign.approvedByStaffId = session.id;
    campaign.approvedAt = now;
    campaign.updatedAt = now;
  } else if (action === "reject") {
    if (!PERMISSIONS.approveCampaigns(session.role)) {
      return NextResponse.json(
        { error: "Only Store Owner can reject campaigns" },
        { status: 403 }
      );
    }
    campaign.status = "rejected";
    campaign.updatedAt = now;
  } else if (action === "duplicate") {
    const copy = {
      ...campaign,
      id: generateId("camp"),
      name: `${campaign.name} (Copy)`,
      status: "draft" as const,
      approvedByStaffId: null,
      approvedAt: null,
      metrics: {
        ...campaign.metrics,
        queued: 0,
        sent: 0,
        delivered: 0,
        read: 0,
        failed: 0,
        replies: 0,
        optOuts: 0,
      },
      createdByStaffId: session.id,
      createdAt: now,
      updatedAt: now,
    };
    db.campaigns.unshift(copy);
    saveDemoDb(db);
    return NextResponse.json({ campaign: copy });
  } else if (action === "send") {
    if (campaign.requiresApproval && campaign.status !== "approved") {
      return NextResponse.json(
        { error: "Campaign must be approved by Store Owner before sending" },
        { status: 400 }
      );
    }

    const evalResult = evaluateSegment({
      customers: db.customers,
      purchases: db.purchases,
      preferences: db.preferences,
      suppressionList: db.suppressionList,
      segmentId: campaign.segmentId,
      requireMarketingConsent: true,
    });

    const provider = getWhatsAppProvider(db.store.whatsappConfig.testMode);
    const template = db.templates.find((t) => t.name === campaign.templateName);

    let sent = 0;
    let failed = 0;

    for (const customer of evalResult.eligibleForMarketing) {
      const varValues = (template?.variables ?? []).map((v) =>
        v === "customer_name"
          ? customer.fullName
          : campaign.templateVariables[v] ?? ""
      );
      const bodyText = template
        ? renderTemplateBody(template.bodyText, varValues)
        : `Amba Optician: ${campaign.name}`;

      const res = await provider.sendTemplate({
        to: customer.whatsappPhone,
        templateName: campaign.templateName,
        languageCode: template?.language ?? "en",
        variables: varValues,
        renderedBody: bodyText,
      });

      if (res.success) {
        sent++;
        let conv = db.conversations.find((c) => c.customerId === customer.id);
        if (!conv) {
          conv = {
            id: generateId("conv"),
            storeId: db.store.id,
            customerId: customer.id,
            customerName: customer.fullName,
            customerPhone: customer.whatsappPhone,
            assignedStaffId: null,
            assignedStaffName: null,
            unreadCount: 0,
            lastMessageAt: now,
            lastMessagePreview: `${res.simulated ? "[Simulated] " : ""}${bodyText.slice(0, 72)}`,
            customerServiceWindowExpiresAt: null,
            internalNotes: "",
            status: "open",
          };
          db.conversations.unshift(conv);
        }
        db.messages.push({
          id: generateId("msg"),
          storeId: db.store.id,
          conversationId: conv.id,
          customerId: customer.id,
          direction: "outbound",
          messageType: "template",
          templateName: campaign.templateName,
          body: `${res.simulated ? "[Simulated] " : ""}${bodyText}`,
          status: "sent",
          providerMessageId: res.providerMessageId,
          simulated: res.simulated,
          sentAt: now,
        });
      } else {
        failed++;
      }
    }

    campaign.status = "completed";
    campaign.simulated = provider.simulated;
    campaign.metrics = {
      ...campaign.metrics,
      totalTargeted: evalResult.totalMatched,
      eligibleRecipients: evalResult.eligibleForMarketing.length,
      excludedRecipients: evalResult.excludedCount,
      sent,
      delivered: provider.simulated ? sent : 0,
      failed,
    };
    campaign.updatedAt = now;
  }

  db.auditLogs.unshift({
    id: generateId("aud"),
    storeId: db.store.id,
    actorStaffId: session.id,
    actorName: session.fullName,
    action: `campaign.${action}`,
    entityType: "campaign",
    entityId: campaign.id,
    details: `Campaign "${campaign.name}" action=${action}`,
    createdAt: now,
  });

  saveDemoDb(db);
  return NextResponse.json({ campaign });
}
