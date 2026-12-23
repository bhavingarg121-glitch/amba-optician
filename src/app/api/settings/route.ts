import { NextResponse } from "next/server";
import { getCurrentSession, PERMISSIONS } from "@/lib/auth/session";
import { getDemoDb, saveDemoDb } from "@/lib/db/demo-store";
import {
  getSettingsFromDb,
  updateSettingsInDb,
} from "@/lib/db/supabase-ops-extra";
import { isProductionEnv, isSupabaseConfigured } from "@/lib/env";
import { getWhatsAppProvider } from "@/lib/whatsapp/provider";
import { generateId } from "@/lib/utils";

export async function GET() {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (isSupabaseConfigured()) {
    return NextResponse.json(await getSettingsFromDb(session.storeId));
  }
  if (isProductionEnv()) {
    return NextResponse.json({ error: "Database is not configured for production" }, { status: 503 });
  }

  const db = getDemoDb();
  return NextResponse.json({
    store: db.store,
    auditLogs: db.auditLogs.slice(0, 50),
    suppressionList: db.suppressionList,
  });
}

export async function PATCH(request: Request) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!PERMISSIONS.manageWhatsApp(session.role)) {
    return NextResponse.json(
      { error: "Only Store Owner can modify store and WhatsApp settings" },
      { status: 403 }
    );
  }

  const body = await request.json();
  if (isSupabaseConfigured()) {
    return NextResponse.json(
      await updateSettingsInDb(session.storeId, session.id, body as Record<string, unknown>)
    );
  }
  if (isProductionEnv()) {
    return NextResponse.json({ error: "Database is not configured for production" }, { status: 503 });
  }
  const db = getDemoDb();
  const now = new Date().toISOString();

  if (body.action === "test_whatsapp_connection") {
    const provider = getWhatsAppProvider(db.store.whatsappConfig.testMode);
    const result = await provider.testConnection();
    db.store.whatsappConfig.lastHealthCheckAt = now;
    saveDemoDb(db);
    return NextResponse.json({ result });
  }

  if (body.store) {
    const s = body.store;
    if (typeof s.name === "string") db.store.name = s.name;
    if (typeof s.address === "string") db.store.address = s.address;
    if (typeof s.phone === "string") db.store.phone = s.phone;
    if (typeof s.email === "string") db.store.email = s.email;
    if (typeof s.openingHours === "string") db.store.openingHours = s.openingHours;
    if (typeof s.defaultLanguage === "string") {
      db.store.defaultLanguage = s.defaultLanguage;
    }
    if (typeof s.quietHoursStart === "string") {
      db.store.quietHoursStart = s.quietHoursStart;
    }
    if (typeof s.quietHoursEnd === "string") {
      db.store.quietHoursEnd = s.quietHoursEnd;
    }
    if (typeof s.maxMessagesPerCustomerPerWeek === "number") {
      db.store.maxMessagesPerCustomerPerWeek = s.maxMessagesPerCustomerPerWeek;
    }
    if (typeof s.defaultLensReplacementDays === "number") {
      db.store.defaultLensReplacementDays = s.defaultLensReplacementDays;
    }
    if (typeof s.consentWordingVersion === "string") {
      db.store.consentWordingVersion = s.consentWordingVersion;
    }
    if (typeof s.consentWordingText === "string") {
      db.store.consentWordingText = s.consentWordingText;
    }
  }

  if (body.whatsappConfig) {
    db.store.whatsappConfig = {
      ...db.store.whatsappConfig,
      ...body.whatsappConfig,
    };
  }

  db.store.updatedAt = now;
  db.auditLogs.unshift({
    id: generateId("aud"),
    storeId: db.store.id,
    actorStaffId: session.id,
    actorName: session.fullName,
    action: "settings.updated",
    entityType: "store",
    entityId: db.store.id,
    details: "Updated store / WhatsApp / consent settings",
    createdAt: now,
  });

  saveDemoDb(db);
  return NextResponse.json({ store: db.store });
}
