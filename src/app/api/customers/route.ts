import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { getDemoDb, saveDemoDb } from "@/lib/db/demo-store";
import {
  createCustomerInDb,
  listCustomersFromDb,
} from "@/lib/db/supabase-repo";
import { isProductionEnv, isSupabaseConfigured } from "@/lib/env";
import { customerCreateSchema } from "@/lib/validation/schemas";
import { generateId, normalizePhone } from "@/lib/utils";
import { enqueueAutomationJobsForEvent } from "@/lib/automation/engine";
import type { Customer } from "@/types/domain";

export async function GET(request: Request) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const query = (searchParams.get("q") ?? "").trim().toLowerCase();
  const status = searchParams.get("status") ?? "";
  const consent = searchParams.get("consent") ?? "";

  if (isSupabaseConfigured()) {
    try {
      const customers = await listCustomersFromDb(session.storeId, {
        q: query,
        status,
        consent,
      });
      return NextResponse.json({ customers });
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
  let list = [...db.customers];

  if (query) {
    list = list.filter(
      (c) =>
        c.fullName.toLowerCase().includes(query) ||
        c.whatsappPhone.toLowerCase().includes(query) ||
        c.customerCode.toLowerCase().includes(query) ||
        (c.email ?? "").toLowerCase().includes(query)
    );
  }
  if (status && status !== "all") {
    list = list.filter((c) => c.status === status);
  }
  if (consent === "opted_in") {
    list = list.filter((c) => c.marketingConsent);
  } else if (consent === "not_opted_in") {
    list = list.filter((c) => !c.marketingConsent);
  }

  list.sort(
    (a, b) =>
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  return NextResponse.json({ customers: list });
}

export async function POST(request: Request) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = customerCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid customer data" },
        { status: 400 }
      );
    }

    if (isSupabaseConfigured()) {
      const result = await createCustomerInDb(session.storeId, session.id, {
        ...parsed.data,
        serviceConsent: Boolean(body.serviceConsent),
      });
      if ("error" in result) {
        return NextResponse.json(
          { error: result.error, existingCustomerId: result.existingCustomerId },
          { status: result.status }
        );
      }
      return NextResponse.json({ customer: result.customer }, { status: 201 });
    }

    if (isProductionEnv()) {
      return NextResponse.json(
        { error: "Database is not configured for production" },
        { status: 503 }
      );
    }

    const db = getDemoDb();
    const normalizedPhone = normalizePhone(parsed.data.whatsappPhone);
    if (!normalizedPhone || normalizedPhone.length < 10) {
      return NextResponse.json(
        { error: "Enter a valid 10-digit or E.164 WhatsApp phone number" },
        { status: 400 }
      );
    }

    const duplicate = db.customers.find(
      (c) => normalizePhone(c.whatsappPhone) === normalizedPhone
    );
    if (duplicate) {
      return NextResponse.json(
        {
          error: `A customer (${duplicate.fullName}, ${duplicate.customerCode}) already exists with this WhatsApp number.`,
        },
        { status: 409 }
      );
    }

    const now = new Date().toISOString();
    const nextNum = 1001 + db.customers.length;
    const customerId = generateId("cust");

    const customer: Customer = {
      id: customerId,
      storeId: db.store.id,
      customerCode: `AMB-${nextNum}`,
      fullName: parsed.data.fullName.trim(),
      whatsappPhone: normalizedPhone,
      email: parsed.data.email || null,
      dateOfBirth: parsed.data.dateOfBirth || null,
      gender: parsed.data.gender || null,
      preferredLanguage: parsed.data.preferredLanguage,
      address: parsed.data.address || null,
      registrationDate: now,
      status: parsed.data.status,
      tags: parsed.data.tags,
      marketingConsent: parsed.data.marketingConsent,
      consentTimestamp: parsed.data.marketingConsent ? now : null,
      consentSource: parsed.data.marketingConsent
        ? parsed.data.consentSource
        : "not_asked",
      consentWordingVersion: db.store.consentWordingVersion,
      totalPurchases: 0,
      totalSpending: 0,
      lastPurchaseDate: null,
      nextLensReminderDate: null,
      staffNotes: parsed.data.staffNotes ?? "",
      isDemoData: false,
      createdAt: now,
      updatedAt: now,
    };

    db.customers.unshift(customer);

    db.consents.unshift({
      id: generateId("consent"),
      storeId: db.store.id,
      customerId,
      status: parsed.data.marketingConsent ? "opted_in" : "not_asked",
      consentTimestamp: parsed.data.marketingConsent ? now : null,
      consentSource: customer.consentSource,
      consentWordingVersion: db.store.consentWordingVersion,
      consentWordingText: db.store.consentWordingText,
      revokedAt: null,
      recordedByStaffId: session.id,
      createdAt: now,
    });

    db.preferences.unshift({
      id: generateId("pref"),
      storeId: db.store.id,
      customerId,
      preferredLanguage: customer.preferredLanguage,
      preferredChannel: customer.marketingConsent ? "whatsapp" : "none",
      lensReplacementDaysOverride: null,
      interestedInNewArrivals: customer.marketingConsent,
      allowBirthdayOffers: customer.marketingConsent,
      allowFestivalOffers: customer.marketingConsent,
      updatedAt: now,
    });

    db.auditLogs.unshift({
      id: generateId("aud"),
      storeId: db.store.id,
      actorStaffId: session.id,
      actorName: session.fullName,
      action: "customer.created",
      entityType: "customer",
      entityId: customerId,
      details: `Registered ${customer.fullName} (${customer.whatsappPhone}), marketingConsent=${customer.marketingConsent}`,
      createdAt: now,
    });

    saveDemoDb(db);

    // Trigger Welcome automation
    await enqueueAutomationJobsForEvent({
      trigger: "customer_registered",
      customerId,
      eventKey: customerId,
      variables: {
        customer_name: customer.fullName,
        customer_code: customer.customerCode,
      },
    });

    return NextResponse.json({ customer }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Failed to register customer" },
      { status: 500 }
    );
  }
}
