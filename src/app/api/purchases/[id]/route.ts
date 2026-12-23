import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { getDemoDb, saveDemoDb } from "@/lib/db/demo-store";
import { generateId } from "@/lib/utils";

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
  const db = getDemoDb();
  const purchase = db.purchases.find((p) => p.id === id);
  if (!purchase) {
    return NextResponse.json({ error: "Purchase not found" }, { status: 404 });
  }

  const now = new Date().toISOString();
  const changes: string[] = [];

  if (body.paymentStatus && body.paymentStatus !== purchase.paymentStatus) {
    changes.push(`Payment status: ${purchase.paymentStatus} -> ${body.paymentStatus}`);
    purchase.paymentStatus = body.paymentStatus;
  }
  if (typeof body.warrantyInfo === "string" && body.warrantyInfo !== purchase.warrantyInfo) {
    changes.push("Updated warranty information");
    purchase.warrantyInfo = body.warrantyInfo;
  }
  if (typeof body.notes === "string" && body.notes !== purchase.notes) {
    changes.push("Updated purchase notes");
    purchase.notes = body.notes;
  }

  if (changes.length > 0) {
    purchase.auditHistory.unshift({
      id: generateId("paud"),
      editedAt: now,
      editedByStaffName: session.fullName,
      summary: changes.join("; "),
    });
    purchase.updatedAt = now;
    saveDemoDb(db);
  }

  return NextResponse.json({ purchase });
}
