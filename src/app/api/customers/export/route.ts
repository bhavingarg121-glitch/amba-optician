import { NextResponse } from "next/server";
import { getCurrentSession, PERMISSIONS } from "@/lib/auth/session";
import { getDemoDb } from "@/lib/db/demo-store";
import { sanitizeCsvCell } from "@/lib/utils";

export async function GET() {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!PERMISSIONS.deleteOrExportData(session.role) && session.role !== "manager") {
    return NextResponse.json(
      { error: "Insufficient permissions to export customer data" },
      { status: 403 }
    );
  }

  const db = getDemoDb();
  const headers = [
    "Customer Code",
    "Full Name",
    "WhatsApp Phone",
    "Email",
    "Preferred Language",
    "Status",
    "Marketing Consent",
    "Consent Timestamp",
    "Total Purchases",
    "Total Spending (INR)",
    "Last Purchase Date",
  ];

  const rows = db.customers.map((c) =>
    [
      sanitizeCsvCell(c.customerCode),
      sanitizeCsvCell(c.fullName),
      sanitizeCsvCell(c.whatsappPhone),
      sanitizeCsvCell(c.email ?? ""),
      sanitizeCsvCell(c.preferredLanguage),
      sanitizeCsvCell(c.status),
      sanitizeCsvCell(c.marketingConsent ? "Yes" : "No"),
      sanitizeCsvCell(c.consentTimestamp ?? ""),
      sanitizeCsvCell(c.totalPurchases),
      sanitizeCsvCell(c.totalSpending),
      sanitizeCsvCell(c.lastPurchaseDate ?? ""),
    ].join(",")
  );

  const csv = [headers.map(sanitizeCsvCell).join(","), ...rows].join("\r\n");

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="amba-optician-customers.csv"',
    },
  });
}
