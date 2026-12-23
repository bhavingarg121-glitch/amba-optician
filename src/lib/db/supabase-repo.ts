import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { normalizePhone } from "@/lib/utils";
import type { Customer, Purchase } from "@/types/domain";

export function getSupabaseAdminOrThrow() {

  const admin = createSupabaseAdminClient();
  if (!admin) {
    throw new Error("Supabase admin client is not configured");
  }
  return admin;
}

export function mapCustomerRow(row: Record<string, unknown>): Customer & {
  serviceConsent?: boolean;
  serviceConsentTimestamp?: string | null;
  serviceConsentSource?: string;
} {
  return {
    id: String(row.id),
    storeId: String(row.store_id),
    customerCode: String(row.customer_code ?? ""),
    fullName: String(row.full_name ?? ""),
    whatsappPhone: String(row.whatsapp_phone ?? ""),
    email: (row.email as string | null) ?? null,
    dateOfBirth: (row.date_of_birth as string | null) ?? null,
    gender: (row.gender as string | null) ?? null,
    preferredLanguage: String(row.preferred_language ?? "en"),
    address: (row.address as string | null) ?? null,
    registrationDate: String(row.registration_date ?? row.created_at),
    status: (row.status as Customer["status"]) ?? "new",
    tags: [],
    marketingConsent: Boolean(row.marketing_consent),
    consentTimestamp: (row.consent_timestamp as string | null) ?? null,
    consentSource: String(row.consent_source ?? "not_asked"),
    consentWordingVersion: String(row.consent_wording_version ?? "v1"),
    serviceConsent: Boolean(row.service_consent),
    serviceConsentTimestamp:
      (row.service_consent_timestamp as string | null) ?? null,
    serviceConsentSource: String(row.service_consent_source ?? "not_asked"),
    totalPurchases: Number(row.total_purchases ?? 0),
    totalSpending: Number(row.total_spending ?? 0),
    lastPurchaseDate: (row.last_purchase_date as string | null) ?? null,
    nextLensReminderDate: (row.next_lens_reminder_date as string | null) ?? null,
    staffNotes: String(row.staff_notes ?? ""),
    isDemoData: Boolean(row.is_demo_data),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export async function listCustomersFromDb(
  storeId: string,
  opts: { q?: string; status?: string; consent?: string }
) {
  const admin = getSupabaseAdminOrThrow();
  let query = admin
    .from("customers")
    .select("*")
    .eq("store_id", storeId)
    .order("created_at", { ascending: false });

  if (opts.status && opts.status !== "all") {
    query = query.eq("status", opts.status);
  }
  if (opts.consent === "opted_in") {
    query = query.eq("marketing_consent", true);
  } else if (opts.consent === "not_opted_in") {
    query = query.eq("marketing_consent", false);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);

  let customers = (data ?? []).map((r) =>
    mapCustomerRow(r as Record<string, unknown>)
  );

  const q = (opts.q ?? "").trim().toLowerCase();
  if (q) {
    customers = customers.filter(
      (c) =>
        c.fullName.toLowerCase().includes(q) ||
        c.whatsappPhone.toLowerCase().includes(q) ||
        c.customerCode.toLowerCase().includes(q) ||
        (c.email ?? "").toLowerCase().includes(q)
    );
  }

  return customers;
}

export async function createCustomerInDb(
  storeId: string,
  staffId: string,
  input: {
    fullName: string;
    whatsappPhone: string;
    email?: string | null;
    dateOfBirth?: string | null;
    gender?: string | null;
    preferredLanguage: string;
    address?: string | null;
    status: Customer["status"];
    marketingConsent: boolean;
    serviceConsent?: boolean;
    consentSource: string;
    staffNotes?: string;
  }
) {
  const admin = getSupabaseAdminOrThrow();
  const normalizedPhone = normalizePhone(input.whatsappPhone);
  if (!normalizedPhone || normalizedPhone.length < 10) {
    return {
      error: "Enter a valid 10-digit or E.164 WhatsApp phone number",
      status: 400 as const,
    };
  }

  const { data: existing, error: dupErr } = await admin
    .from("customers")
    .select("id, full_name, customer_code")
    .eq("store_id", storeId)
    .eq("whatsapp_phone", normalizedPhone)
    .maybeSingle();

  if (dupErr) throw new Error(dupErr.message);
  if (existing) {
    return {
      error: `A customer (${existing.full_name}, ${existing.customer_code}) already exists with this WhatsApp number.`,
      status: 409 as const,
      existingCustomerId: existing.id as string,
    };
  }

  const { count } = await admin
    .from("customers")
    .select("id", { count: "exact", head: true })
    .eq("store_id", storeId);

  const now = new Date().toISOString();
  const customerCode = `AMB-${1001 + (count ?? 0)}`;

  const { data: created, error: insErr } = await admin
    .from("customers")
    .insert({
      store_id: storeId,
      customer_code: customerCode,
      full_name: input.fullName.trim(),
      whatsapp_phone: normalizedPhone,
      email: input.email || null,
      date_of_birth: input.dateOfBirth || null,
      gender: input.gender || null,
      preferred_language: input.preferredLanguage || "en",
      address: input.address || null,
      registration_date: now,
      status: input.status,
      marketing_consent: input.marketingConsent,
      consent_timestamp: input.marketingConsent ? now : null,
      consent_source: input.marketingConsent ? input.consentSource : "not_asked",
      service_consent: Boolean(input.serviceConsent),
      service_consent_timestamp: input.serviceConsent ? now : null,
      service_consent_source: input.serviceConsent
        ? input.consentSource
        : "not_asked",
      staff_notes: input.staffNotes ?? "",
      is_demo_data: false,
    })
    .select("*")
    .single();

  if (insErr || !created) {
    throw new Error(insErr?.message ?? "Failed to create customer");
  }

  await admin.from("customer_consents").insert([
    {
      store_id: storeId,
      customer_id: created.id,
      consent_category: "marketing",
      status: input.marketingConsent ? "opted_in" : "not_asked",
      source: input.marketingConsent ? input.consentSource : "not_asked",
      recorded_by_staff_id: staffId,
    },
    {
      store_id: storeId,
      customer_id: created.id,
      consent_category: "service",
      status: input.serviceConsent ? "opted_in" : "not_asked",
      source: input.serviceConsent ? input.consentSource : "not_asked",
      recorded_by_staff_id: staffId,
    },
  ]);

  await admin.from("audit_logs").insert({
    store_id: storeId,
    actor_staff_id: staffId,
    action: "customer.created",
    entity_type: "customer",
    entity_id: created.id,
    details: { customerCode },
  });

  return { customer: mapCustomerRow(created as Record<string, unknown>) };
}

export async function getCustomerDetailFromDb(
  storeId: string,
  customerId: string,
  canSeeRx: boolean
) {
  const admin = getSupabaseAdminOrThrow();
  const { data: custRow, error } = await admin
    .from("customers")
    .select("*")
    .eq("store_id", storeId)
    .eq("id", customerId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!custRow) return null;

  const [purchasesRes, consentsRes, messagesRes, tasksRes] = await Promise.all([
    admin
      .from("purchases")
      .select("*, purchase_items(*)")
      .eq("store_id", storeId)
      .eq("customer_id", customerId)
      .order("purchase_date", { ascending: false }),
    admin
      .from("customer_consents")
      .select("*")
      .eq("store_id", storeId)
      .eq("customer_id", customerId)
      .order("created_at", { ascending: false }),
    admin
      .from("messages")
      .select("*")
      .eq("store_id", storeId)
      .eq("customer_id", customerId)
      .order("sent_at", { ascending: true }),
    admin
      .from("follow_up_tasks")
      .select("*")
      .eq("store_id", storeId)
      .eq("customer_id", customerId)
      .order("due_date", { ascending: true }),
  ]);

  const purchases = (purchasesRes.data ?? []).map((p) => ({
    ...p,
    prescription: canSeeRx ? p.prescription : null,
    prescriptionRestricted: !canSeeRx && Boolean(p.prescription),
  }));

  return {
    customer: mapCustomerRow(custRow as Record<string, unknown>),
    purchases,
    consents: consentsRes.data ?? [],
    preference: null,
    messages: messagesRes.data ?? [],
    tasks: tasksRes.data ?? [],
    executions: [],
  };
}

export async function updateCustomerInDb(
  storeId: string,
  staffId: string,
  customerId: string,
  body: Record<string, unknown>
) {
  const admin = getSupabaseAdminOrThrow();
  const { data: existing, error: fetchErr } = await admin
    .from("customers")
    .select("*")
    .eq("store_id", storeId)
    .eq("id", customerId)
    .maybeSingle();

  if (fetchErr) throw new Error(fetchErr.message);
  if (!existing) return null;

  const now = new Date().toISOString();
  const updates: Record<string, unknown> = { updated_at: now };

  if (typeof body.fullName === "string") updates.full_name = body.fullName.trim();
  if (typeof body.whatsappPhone === "string") {
    updates.whatsapp_phone = normalizePhone(body.whatsappPhone);
  }
  if (body.email !== undefined) updates.email = body.email || null;
  if (body.dateOfBirth !== undefined)
    updates.date_of_birth = body.dateOfBirth || null;
  if (body.gender !== undefined) updates.gender = body.gender || null;
  if (typeof body.preferredLanguage === "string") {
    updates.preferred_language = body.preferredLanguage;
  }
  if (body.address !== undefined) updates.address = body.address || null;
  if (typeof body.status === "string") updates.status = body.status;
  if (typeof body.staffNotes === "string") updates.staff_notes = body.staffNotes;

  if (typeof body.marketingConsent === "boolean") {
    updates.marketing_consent = body.marketingConsent;
    updates.consent_timestamp = now;
    updates.consent_source =
      typeof body.consentSource === "string"
        ? body.consentSource
        : "staff_update";

    await admin.from("customer_consents").insert({
      store_id: storeId,
      customer_id: customerId,
      consent_category: "marketing",
      status: body.marketingConsent ? "opted_in" : "opted_out",
      source: String(updates.consent_source),
      recorded_by_staff_id: staffId,
    });

    if (!body.marketingConsent) {
      await admin.from("suppression_list").upsert(
        {
          store_id: storeId,
          customer_id: customerId,
          phone: String(updates.whatsapp_phone ?? existing.whatsapp_phone),
          reason: "staff_opt_out",
          suppressed_at: now,
        },
        { onConflict: "store_id,phone" }
      );
      await admin
        .from("message_queue")
        .update({ status: "cancelled" })
        .eq("store_id", storeId)
        .eq("customer_id", customerId)
        .eq("status", "queued");
    } else {
      await admin
        .from("suppression_list")
        .delete()
        .eq("store_id", storeId)
        .eq("customer_id", customerId);
    }
  }

  if (typeof body.serviceConsent === "boolean") {
    updates.service_consent = body.serviceConsent;
    updates.service_consent_timestamp = now;
    updates.service_consent_source =
      typeof body.consentSource === "string"
        ? body.consentSource
        : "staff_update";

    await admin.from("customer_consents").insert({
      store_id: storeId,
      customer_id: customerId,
      consent_category: "service",
      status: body.serviceConsent ? "opted_in" : "opted_out",
      source: String(updates.service_consent_source),
      recorded_by_staff_id: staffId,
    });
  }

  const { data: updated, error: updErr } = await admin
    .from("customers")
    .update(updates)
    .eq("store_id", storeId)
    .eq("id", customerId)
    .select("*")
    .single();

  if (updErr || !updated) {
    throw new Error(updErr?.message ?? "Failed to update customer");
  }

  await admin.from("audit_logs").insert({
    store_id: storeId,
    actor_staff_id: staffId,
    action: "customer.updated",
    entity_type: "customer",
    entity_id: customerId,
    details: { fields: Object.keys(updates) },
  });

  return mapCustomerRow(updated as Record<string, unknown>);
}

export async function listPurchasesFromDb(storeId: string, canSeeRx: boolean) {
  const admin = getSupabaseAdminOrThrow();
  const { data, error } = await admin
    .from("purchases")
    .select("*, customers(full_name, customer_code), purchase_items(*)")
    .eq("store_id", storeId)
    .order("purchase_date", { ascending: false });

  if (error) throw new Error(error.message);

  return (data ?? []).map((row) => {
    const cust = row.customers as
      | { full_name?: string; customer_code?: string }
      | null;
    return {
      id: row.id,
      storeId: row.store_id,
      customerId: row.customer_id,
      customerName: cust?.full_name ?? "Unknown",
      customerCode: cust?.customer_code ?? "",
      invoiceNumber: row.invoice_number,
      purchaseDate: row.purchase_date,
      subtotal: Number(row.subtotal),
      discount: Number(row.discount),
      totalAmount: Number(row.total_amount),
      paymentMethod: row.payment_method,
      paymentStatus: row.payment_status,
      deliveryStatus: row.delivery_status,
      warrantyMonths: row.warranty_months,
      notes: row.notes,
      items: row.purchase_items ?? [],
      prescription: canSeeRx ? row.prescription : null,
      prescriptionRestricted: !canSeeRx && Boolean(row.prescription),
      createdAt: row.created_at,
    };
  });
}

export async function createPurchaseInDb(
  storeId: string,
  staffId: string,
  input: {
    customerId: string;
    invoiceNumber: string;
    purchaseDate: string;
    paymentStatus: Purchase["paymentStatus"];
    warrantyInfo?: string;
    prescription?: unknown;
    notes?: string;
    items: Array<{
      productId?: string | null;
      category: string;
      productName: string;
      brand?: string;
      frameDetails?: string;
      lensDetails?: string;
      lensType?: string;
      lensCoating?: string;
      quantity: number;
      unitPrice: number;
      discount: number;
      replacementReminderDays?: number | null;
    }>;
  }
) {
  const admin = getSupabaseAdminOrThrow();

  const { data: customer, error: custErr } = await admin
    .from("customers")
    .select("id, total_purchases, total_spending")
    .eq("store_id", storeId)
    .eq("id", input.customerId)
    .maybeSingle();

  if (custErr) throw new Error(custErr.message);
  if (!customer) {
    return { error: "Customer not found", status: 404 as const };
  }

  const { data: dupInvoice } = await admin
    .from("purchases")
    .select("id")
    .eq("store_id", storeId)
    .eq("invoice_number", input.invoiceNumber.trim())
    .maybeSingle();

  if (dupInvoice) {
    return {
      error: `Invoice ${input.invoiceNumber} already exists`,
      status: 409 as const,
    };
  }

  const computedItems = input.items.map((item) => ({
    ...item,
    lineTotal: Math.max(0, item.unitPrice * item.quantity - item.discount),
  }));
  const subtotal = computedItems.reduce(
    (s, i) => s + i.unitPrice * i.quantity,
    0
  );
  const totalDiscount = computedItems.reduce((s, i) => s + i.discount, 0);
  const totalAmount = Math.max(0, subtotal - totalDiscount);

  const { data: purchase, error: purErr } = await admin
    .from("purchases")
    .insert({
      store_id: storeId,
      customer_id: input.customerId,
      invoice_number: input.invoiceNumber.trim(),
      purchase_date: input.purchaseDate,
      subtotal,
      discount: totalDiscount,
      total_amount: totalAmount,
      payment_status: input.paymentStatus,
      warranty_info: input.warrantyInfo ?? "",
      prescription: input.prescription ?? null,
      notes: input.notes ?? "",
      staff_id: staffId,
    })
    .select("*")
    .single();

  if (purErr || !purchase) {
    throw new Error(purErr?.message ?? "Failed to create purchase");
  }

  const { error: itemsErr } = await admin.from("purchase_items").insert(
    computedItems.map((i) => ({
      store_id: storeId,
      purchase_id: purchase.id,
      product_id: i.productId ?? null,
      category: i.category,
      product_name: i.productName,
      brand: i.brand ?? "",
      frame_details: i.frameDetails ?? "",
      lens_details: i.lensDetails ?? "",
      lens_type: i.lensType ?? "",
      lens_coating: i.lensCoating ?? "",
      quantity: i.quantity,
      unit_price: i.unitPrice,
      discount: i.discount,
      line_total: i.lineTotal,
      replacement_reminder_days: i.replacementReminderDays ?? 180,
    }))
  );

  if (itemsErr) throw new Error(itemsErr.message);

  await admin
    .from("customers")
    .update({
      total_purchases: Number(customer.total_purchases ?? 0) + 1,
      total_spending: Number(customer.total_spending ?? 0) + totalAmount,
      last_purchase_date: input.purchaseDate,
      updated_at: new Date().toISOString(),
    })
    .eq("store_id", storeId)
    .eq("id", input.customerId);

  await admin.from("audit_logs").insert({
    store_id: storeId,
    actor_staff_id: staffId,
    action: "purchase.created",
    entity_type: "purchase",
    entity_id: purchase.id,
    details: { invoiceNumber: purchase.invoice_number, totalAmount },
  });

  return { purchase };
}
