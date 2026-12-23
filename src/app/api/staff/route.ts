import { NextResponse } from "next/server";
import { getCurrentSession, PERMISSIONS } from "@/lib/auth/session";
import { getDemoDb, saveDemoDb } from "@/lib/db/demo-store";
import {
  createStaffInDb,
  listStaffFromDb,
} from "@/lib/db/supabase-ops-extra";
import { isProductionEnv, isSupabaseConfigured } from "@/lib/env";
import { staffCreateSchema } from "@/lib/validation/schemas";
import { generateId, normalizePhone } from "@/lib/utils";

export async function GET() {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (isSupabaseConfigured()) {
    return NextResponse.json({ staff: await listStaffFromDb(session.storeId) });
  }
  if (isProductionEnv()) {
    return NextResponse.json({ error: "Database is not configured for production" }, { status: 503 });
  }
  const db = getDemoDb();
  return NextResponse.json({ staff: db.staff });
}

export async function POST(request: Request) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!PERMISSIONS.manageStaff(session.role)) {
    return NextResponse.json(
      { error: "Only Store Owner can manage staff members" },
      { status: 403 }
    );
  }

  const body = await request.json();
  const parsed = staffCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid staff details" },
      { status: 400 }
    );
  }

  if (isSupabaseConfigured()) {
    const res = await createStaffInDb(session.storeId, session.id, parsed.data);
    if ("error" in res) {
      return NextResponse.json({ error: res.error }, { status: res.status });
    }
    return NextResponse.json({ member: res.member }, { status: 201 });
  }
  if (isProductionEnv()) {
    return NextResponse.json({ error: "Database is not configured for production" }, { status: 503 });
  }

  const db = getDemoDb();
  const exists = db.staff.some(
    (s) => s.email.toLowerCase() === parsed.data.email.toLowerCase()
  );
  if (exists) {
    return NextResponse.json(
      { error: "Staff member with this email already exists" },
      { status: 409 }
    );
  }

  const member = {
    id: generateId("staff"),
    storeId: db.store.id,
    email: parsed.data.email.toLowerCase(),
    fullName: parsed.data.fullName,
    role: parsed.data.role,
    phone: normalizePhone(parsed.data.phone),
    isActive: true,
    canViewPrescriptions:
      parsed.data.role === "owner" ? true : parsed.data.canViewPrescriptions,
    lastLoginAt: null,
    createdAt: new Date().toISOString(),
  };

  db.staff.push(member);
  db.auditLogs.unshift({
    id: generateId("aud"),
    storeId: db.store.id,
    actorStaffId: session.id,
    actorName: session.fullName,
    action: "staff.added",
    entityType: "staff",
    entityId: member.id,
    details: `Added ${member.fullName} (${member.role})`,
    createdAt: new Date().toISOString(),
  });

  saveDemoDb(db);
  return NextResponse.json({ member }, { status: 201 });
}

export async function PATCH(request: Request) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!PERMISSIONS.manageStaff(session.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = (await request.json()) as {
    id?: string;
    isActive?: boolean;
    canViewPrescriptions?: boolean;
    role?: "owner" | "manager" | "staff";
  };

  const db = getDemoDb();
  const member = db.staff.find((s) => s.id === body.id);
  if (!member) {
    return NextResponse.json({ error: "Staff not found" }, { status: 404 });
  }

  if (typeof body.isActive === "boolean") member.isActive = body.isActive;
  if (typeof body.canViewPrescriptions === "boolean") {
    member.canViewPrescriptions = body.canViewPrescriptions;
  }
  if (body.role) member.role = body.role;

  saveDemoDb(db);
  return NextResponse.json({ member });
}
