import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { getDemoDb, saveDemoDb } from "@/lib/db/demo-store";
import { generateId } from "@/lib/utils";

export async function POST(request: Request) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { primaryCustomerId, duplicateCustomerId } = (await request.json()) as {
      primaryCustomerId?: string;
      duplicateCustomerId?: string;
    };

    if (
      !primaryCustomerId ||
      !duplicateCustomerId ||
      primaryCustomerId === duplicateCustomerId
    ) {
      return NextResponse.json(
        { error: "Select two distinct customers to merge" },
        { status: 400 }
      );
    }

    const db = getDemoDb();
    const primary = db.customers.find((c) => c.id === primaryCustomerId);
    const dup = db.customers.find((c) => c.id === duplicateCustomerId);

    if (!primary || !dup) {
      return NextResponse.json({ error: "Customer not found" }, { status: 404 });
    }

    // Reassign purchases, messages, tasks, consents
    for (const p of db.purchases) {
      if (p.customerId === dup.id) p.customerId = primary.id;
    }
    for (const m of db.messages) {
      if (m.customerId === dup.id) m.customerId = primary.id;
    }
    for (const t of db.tasks) {
      if (t.customerId === dup.id) {
        t.customerId = primary.id;
        t.customerName = primary.fullName;
      }
    }

    primary.totalPurchases += dup.totalPurchases;
    primary.totalSpending += dup.totalSpending;
    primary.tags = Array.from(new Set([...primary.tags, ...dup.tags]));
    if (!primary.email && dup.email) primary.email = dup.email;
    if (!primary.dateOfBirth && dup.dateOfBirth) {
      primary.dateOfBirth = dup.dateOfBirth;
    }
    primary.updatedAt = new Date().toISOString();

    dup.status = "archived";
    dup.staffNotes = `${dup.staffNotes} [Merged into ${primary.customerCode}]`.trim();

    db.auditLogs.unshift({
      id: generateId("aud"),
      storeId: db.store.id,
      actorStaffId: session.id,
      actorName: session.fullName,
      action: "customer.merged",
      entityType: "customer",
      entityId: primary.id,
      details: `Merged ${dup.customerCode} (${dup.fullName}) into ${primary.customerCode} (${primary.fullName})`,
      createdAt: new Date().toISOString(),
    });

    saveDemoDb(db);
    return NextResponse.json({ primary });
  } catch {
    return NextResponse.json({ error: "Merge failed" }, { status: 500 });
  }
}
