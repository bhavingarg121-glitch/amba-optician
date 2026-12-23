import { NextResponse } from "next/server";
import { getCurrentSession, PERMISSIONS } from "@/lib/auth/session";
import { getDemoDb, saveDemoDb } from "@/lib/db/demo-store";
import {
  getCustomerDetailFromDb,
  updateCustomerInDb,
} from "@/lib/db/supabase-repo";
import { isProductionEnv, isSupabaseConfigured } from "@/lib/env";
import { generateId, normalizePhone } from "@/lib/utils";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const canSeeRx = PERMISSIONS.viewPrescriptions(session);

  if (isSupabaseConfigured()) {
    try {
      const detail = await getCustomerDetailFromDb(session.storeId, id, canSeeRx);
      if (!detail) {
        return NextResponse.json({ error: "Customer not found" }, { status: 404 });
      }
      return NextResponse.json(detail);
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
  const customer = db.customers.find((c) => c.id === id);
  if (!customer) {
    return NextResponse.json({ error: "Customer not found" }, { status: 404 });
  }
  const purchases = db.purchases
    .filter((p) => p.customerId === id)
    .map((p) => ({
      ...p,
      prescription: canSeeRx ? p.prescription : null,
      prescriptionRestricted: !canSeeRx && Boolean(p.prescription),
    }));

  const consents = db.consents.filter((c) => c.customerId === id);
  const preference = db.preferences.find((p) => p.customerId === id) ?? null;
  const messages = db.messages.filter((m) => m.customerId === id);
  const tasks = db.tasks.filter((t) => t.customerId === id);
  const executions = db.executions.filter((e) => e.customerId === id);

  return NextResponse.json({
    customer,
    purchases,
    consents,
    preference,
    messages,
    tasks,
    executions,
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
  const body = await request.json();

  if (isSupabaseConfigured()) {
    try {
      const updated = await updateCustomerInDb(
        session.storeId,
        session.id,
        id,
        body as Record<string, unknown>
      );
      if (!updated) {
        return NextResponse.json({ error: "Customer not found" }, { status: 404 });
      }
      return NextResponse.json({ customer: updated });
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Database update failed" },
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
  const customer = db.customers.find((c) => c.id === id);
  if (!customer) {
    return NextResponse.json({ error: "Customer not found" }, { status: 404 });
  }

  const now = new Date().toISOString();

  if (typeof body.fullName === "string") customer.fullName = body.fullName.trim();
  if (typeof body.whatsappPhone === "string") {
    customer.whatsappPhone = normalizePhone(body.whatsappPhone);
  }
  if (body.email !== undefined) customer.email = body.email || null;
  if (body.dateOfBirth !== undefined) customer.dateOfBirth = body.dateOfBirth || null;
  if (body.gender !== undefined) customer.gender = body.gender || null;
  if (typeof body.preferredLanguage === "string") {
    customer.preferredLanguage = body.preferredLanguage;
  }
  if (body.address !== undefined) customer.address = body.address || null;
  if (typeof body.status === "string") customer.status = body.status;
  if (Array.isArray(body.tags)) customer.tags = body.tags;
  if (typeof body.staffNotes === "string") customer.staffNotes = body.staffNotes;
  if (body.nextLensReminderDate !== undefined) {
    customer.nextLensReminderDate = body.nextLensReminderDate || null;
  }

  if (
    typeof body.marketingConsent === "boolean" &&
    body.marketingConsent !== customer.marketingConsent
  ) {
    customer.marketingConsent = body.marketingConsent;
    if (body.marketingConsent) {
      customer.consentTimestamp = now;
      customer.consentSource = body.consentSource ?? "profile_update";
      // Remove from suppression list if explicitly re-opted in by staff
      db.suppressionList = db.suppressionList.filter(
        (s) => s.phone !== customer.whatsappPhone
      );
    }
    db.consents.unshift({
      id: generateId("consent"),
      storeId: db.store.id,
      customerId: customer.id,
      status: body.marketingConsent ? "opted_in" : "opted_out",
      consentTimestamp: body.marketingConsent ? now : customer.consentTimestamp,
      consentSource: body.consentSource ?? "profile_update",
      consentWordingVersion: db.store.consentWordingVersion,
      consentWordingText: db.store.consentWordingText,
      revokedAt: body.marketingConsent ? null : now,
      recordedByStaffId: session.id,
      createdAt: now,
    });
  }

  customer.updatedAt = now;
  db.auditLogs.unshift({
    id: generateId("aud"),
    storeId: db.store.id,
    actorStaffId: session.id,
    actorName: session.fullName,
    action: "customer.updated",
    entityType: "customer",
    entityId: customer.id,
    details: `Updated profile for ${customer.fullName}`,
    createdAt: now,
  });

  saveDemoDb(db);
  return NextResponse.json({ customer });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!PERMISSIONS.deleteOrExportData(session.role)) {
    return NextResponse.json(
      { error: "Only store Owner can permanently delete customer data" },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const db = getDemoDb();
  const idx = db.customers.findIndex((c) => c.id === id);
  if (idx === -1) {
    return NextResponse.json({ error: "Customer not found" }, { status: 404 });
  }

  const removed = db.customers[idx];
  db.customers.splice(idx, 1);
  db.auditLogs.unshift({
    id: generateId("aud"),
    storeId: db.store.id,
    actorStaffId: session.id,
    actorName: session.fullName,
    action: "customer.deleted",
    entityType: "customer",
    entityId: id,
    details: `DPDP data deletion completed for ${removed.fullName}`,
    createdAt: new Date().toISOString(),
  });
  saveDemoDb(db);
  return NextResponse.json({ ok: true });
}
