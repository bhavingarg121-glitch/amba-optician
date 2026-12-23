import { NextResponse } from "next/server";
import { getCurrentSession, PERMISSIONS } from "@/lib/auth/session";
import { getDemoDb, saveDemoDb } from "@/lib/db/demo-store";
import {
  createPurchaseInDb,
  listPurchasesFromDb,
} from "@/lib/db/supabase-repo";
import { isProductionEnv, isSupabaseConfigured } from "@/lib/env";
import { purchaseCreateSchema } from "@/lib/validation/schemas";
import { generateId } from "@/lib/utils";
import { enqueueAutomationJobsForEvent } from "@/lib/automation/engine";
import type { Purchase } from "@/types/domain";

export async function GET() {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const canSeeRx = PERMISSIONS.viewPrescriptions(session);

  if (isSupabaseConfigured()) {
    try {
      const purchases = await listPurchasesFromDb(session.storeId, canSeeRx);
      return NextResponse.json({ purchases });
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

  const purchases = db.purchases
    .map((p) => {
      const cust = db.customers.find((c) => c.id === p.customerId);
      return {
        ...p,
        customerName: cust?.fullName ?? "Unknown",
        customerCode: cust?.customerCode ?? "",
        prescription: canSeeRx ? p.prescription : null,
        prescriptionRestricted: !canSeeRx && Boolean(p.prescription),
      };
    })
    .sort(
      (a, b) =>
        new Date(b.purchaseDate).getTime() - new Date(a.purchaseDate).getTime()
    );

  return NextResponse.json({ purchases });
}

export async function POST(request: Request) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = purchaseCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid purchase data" },
        { status: 400 }
      );
    }

    if (isSupabaseConfigured()) {
      const result = await createPurchaseInDb(
        session.storeId,
        session.id,
        parsed.data
      );
      if ("error" in result) {
        return NextResponse.json(
          { error: result.error },
          { status: result.status }
        );
      }
      return NextResponse.json({ purchase: result.purchase }, { status: 201 });
    }

    if (isProductionEnv()) {
      return NextResponse.json(
        { error: "Database is not configured for production" },
        { status: 503 }
      );
    }

    const db = getDemoDb();
    const customer = db.customers.find((c) => c.id === parsed.data.customerId);
    if (!customer) {
      return NextResponse.json({ error: "Customer not found" }, { status: 404 });
    }

    const purchaseId = generateId("pur");
    const now = new Date().toISOString();

    const items = parsed.data.items.map((item) => {
      const lineTotal = Math.max(0, item.unitPrice * item.quantity - item.discount);
      return {
        id: generateId("pi"),
        purchaseId,
        productId: item.productId ?? null,
        category: item.category,
        productName: item.productName,
        brand: item.brand,
        frameDetails: item.frameDetails,
        lensDetails: item.lensDetails,
        lensType: item.lensType,
        lensCoating: item.lensCoating,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        discount: item.discount,
        lineTotal,
        replacementReminderDays:
          item.replacementReminderDays ?? db.store.defaultLensReplacementDays,
      };
    });

    const subtotal = items.reduce(
      (sum, i) => sum + i.unitPrice * i.quantity,
      0
    );
    const totalDiscount = items.reduce((sum, i) => sum + i.discount, 0);
    const totalAmount = Math.max(0, subtotal - totalDiscount);

    const purchase: Purchase = {
      id: purchaseId,
      storeId: db.store.id,
      customerId: customer.id,
      invoiceNumber: parsed.data.invoiceNumber,
      purchaseDate: parsed.data.purchaseDate,
      items,
      subtotal,
      discount: totalDiscount,
      totalAmount,
      paymentStatus: parsed.data.paymentStatus,
      warrantyInfo: parsed.data.warrantyInfo,
      prescription: parsed.data.prescription ?? null,
      staffId: session.id,
      staffName: session.fullName,
      notes: parsed.data.notes,
      auditHistory: [],
      isDemoData: false,
      createdAt: now,
      updatedAt: now,
    };

    db.purchases.unshift(purchase);

    // Recalculate customer lifetime metrics & next lens replacement reminder
    const custPurchases = db.purchases.filter((p) => p.customerId === customer.id);
    customer.totalPurchases = custPurchases.length;
    customer.totalSpending = custPurchases.reduce(
      (sum, p) => sum + p.totalAmount,
      0
    );
    customer.lastPurchaseDate = parsed.data.purchaseDate;

    const minReminderDays = Math.min(
      ...items.map(
        (i) => i.replacementReminderDays ?? db.store.defaultLensReplacementDays
      )
    );
    const reminderDate = new Date(
      new Date(parsed.data.purchaseDate).getTime() +
        minReminderDays * 86400000
    )
      .toISOString()
      .slice(0, 10);
    customer.nextLensReminderDate = reminderDate;

    if (customer.totalSpending >= 15000 || customer.totalPurchases >= 3) {
      customer.status = "vip";
    } else if (customer.totalPurchases >= 2) {
      customer.status = "regular";
    }
    customer.updatedAt = now;

    db.auditLogs.unshift({
      id: generateId("aud"),
      storeId: db.store.id,
      actorStaffId: session.id,
      actorName: session.fullName,
      action: "purchase.recorded",
      entityType: "purchase",
      entityId: purchaseId,
      details: `Recorded ${purchase.invoiceNumber} (₹${totalAmount}) for ${customer.fullName}`,
      createdAt: now,
    });

    saveDemoDb(db);

    // Trigger Purchase Thank You + 3-Day Comfort Check automations
    await enqueueAutomationJobsForEvent({
      trigger: "purchase_recorded",
      customerId: customer.id,
      eventKey: purchaseId,
      variables: {
        customer_name: customer.fullName,
        product_name: items.map((i) => i.productName).join(", "),
        invoice_number: purchase.invoiceNumber,
      },
    });

    return NextResponse.json({ purchase }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Failed to record purchase" },
      { status: 500 }
    );
  }
}
