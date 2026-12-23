import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { getDemoDb, saveDemoDb } from "@/lib/db/demo-store";
import { generateId, normalizePhone } from "@/lib/utils";
import type { Customer } from "@/types/domain";

export async function POST(request: Request) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { csvText } = (await request.json()) as { csvText?: string };
    if (!csvText || !csvText.trim()) {
      return NextResponse.json({ error: "CSV content is empty" }, { status: 400 });
    }

    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length < 2) {
      return NextResponse.json(
        { error: "CSV must include a header row and at least one customer row" },
        { status: 400 }
      );
    }

    const headers = lines[0].split(",").map((h) => h.trim().toLowerCase());
    const nameIdx = headers.findIndex((h) => h.includes("name"));
    const phoneIdx = headers.findIndex(
      (h) => h.includes("phone") || h.includes("whatsapp") || h.includes("mobile")
    );
    const emailIdx = headers.findIndex((h) => h.includes("email"));
    const langIdx = headers.findIndex((h) => h.includes("language"));
    const consentIdx = headers.findIndex((h) => h.includes("consent"));

    if (nameIdx === -1 || phoneIdx === -1) {
      return NextResponse.json(
        { error: "CSV must include 'name' and 'phone' columns" },
        { status: 400 }
      );
    }

    const db = getDemoDb();
    let imported = 0;
    let skipped = 0;
    const errors: string[] = [];
    const now = new Date().toISOString();

    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(",").map((c) => c.replace(/^"|"$/g, "").trim());
      const fullName = cols[nameIdx] ?? "";
      const phone = normalizePhone(cols[phoneIdx] ?? "");
      if (!fullName || phone.length < 10) {
        errors.push(`Row ${i + 1}: Invalid name or phone`);
        skipped++;
        continue;
      }

      const exists = db.customers.some(
        (c) => normalizePhone(c.whatsappPhone) === phone
      );
      if (exists) {
        skipped++;
        continue;
      }

      // Never assume consent from phone number alone!
      const rawConsent =
        consentIdx !== -1 ? (cols[consentIdx] ?? "").toLowerCase() : "";
      const hasConsent = rawConsent === "true" || rawConsent === "yes" || rawConsent === "opted_in";

      const customerId = generateId("cust");
      const customer: Customer = {
        id: customerId,
        storeId: db.store.id,
        customerCode: `AMB-${1001 + db.customers.length}`,
        fullName,
        whatsappPhone: phone,
        email: emailIdx !== -1 ? cols[emailIdx] || null : null,
        dateOfBirth: null,
        gender: null,
        preferredLanguage: langIdx !== -1 && cols[langIdx] ? cols[langIdx] : "English",
        address: null,
        registrationDate: now,
        status: "new",
        tags: ["CSV Import"],
        marketingConsent: hasConsent,
        consentTimestamp: hasConsent ? now : null,
        consentSource: hasConsent ? "csv_import_verified" : "not_asked",
        consentWordingVersion: db.store.consentWordingVersion,
        totalPurchases: 0,
        totalSpending: 0,
        lastPurchaseDate: null,
        nextLensReminderDate: null,
        staffNotes: "Imported via CSV",
        createdAt: now,
        updatedAt: now,
      };

      db.customers.unshift(customer);
      imported++;
    }

    db.auditLogs.unshift({
      id: generateId("aud"),
      storeId: db.store.id,
      actorStaffId: session.id,
      actorName: session.fullName,
      action: "customers.csv_imported",
      entityType: "customer",
      entityId: "bulk",
      details: `Imported ${imported} customers, skipped ${skipped}`,
      createdAt: now,
    });

    saveDemoDb(db);
    return NextResponse.json({ imported, skipped, errors });
  } catch {
    return NextResponse.json({ error: "Failed to import CSV" }, { status: 500 });
  }
}
