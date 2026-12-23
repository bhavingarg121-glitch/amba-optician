import { NextResponse } from "next/server";
import { loginSchema } from "@/lib/validation/schemas";
import { setSessionCookie } from "@/lib/auth/session";
import { getDemoDb, saveDemoDb } from "@/lib/db/demo-store";
import { isProductionEnv, isSupabaseConfigured } from "@/lib/env";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { UserRole } from "@/types/domain";

const DEMO_PASSWORDS: Record<string, string> = {
  "owner@ambaoptician.in": "AmbaOwner@2026",
  "manager@ambaoptician.in": "AmbaManager@2026",
  "staff@ambaoptician.in": "AmbaStaff@2026",
};

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const rl = checkRateLimit(`login:${ip}`, 10, 5 * 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many login attempts. Please try again later." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
      );
    }

    const body = await request.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid credentials" },
        { status: 400 }
      );
    }

    const email = parsed.data.email.trim().toLowerCase();
    const password = parsed.data.password;

    if (isSupabaseConfigured()) {
      const supabase = await createSupabaseServerClient();
      const admin = createSupabaseAdminClient();
      if (!supabase || !admin) {
        return NextResponse.json(
          { error: "Authentication service is not configured" },
          { status: 503 }
        );
      }

      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 401 });
      }

      const { data: staff, error: staffErr } = await admin
        .from("staff_members")
        .select("id, store_id, email, full_name, role, can_view_prescriptions, is_active")
        .eq("email", email)
        .eq("is_active", true)
        .maybeSingle();

      if (staffErr || !staff) {
        return NextResponse.json(
          { error: "No active staff profile found for this account" },
          { status: 403 }
        );
      }

      await admin
        .from("staff_members")
        .update({ last_login_at: new Date().toISOString() })
        .eq("id", staff.id);

      await setSessionCookie({
        id: staff.id,
        storeId: staff.store_id,
        email: staff.email,
        fullName: staff.full_name,
        role: staff.role as UserRole,
        canViewPrescriptions: Boolean(staff.can_view_prescriptions),
      });

      return NextResponse.json({
        user: {
          id: staff.id,
          email: staff.email,
          fullName: staff.full_name,
          role: staff.role,
        },
      });
    }

    if (isProductionEnv()) {
      return NextResponse.json(
        { error: "Database authentication is not configured for production" },
        { status: 503 }
      );
    }

    const db = getDemoDb();
    const staff = db.staff.find(
      (s) => s.email.toLowerCase() === email && s.isActive
    );

    if (!staff) {
      return NextResponse.json(
        { error: "Invalid email or password" },
        { status: 401 }
      );
    }

    // In local/demo mode, verify against demo passwords (or allow any 6+ char if not in demo map? No, enforce demo passwords for security!)
    if (!isSupabaseConfigured()) {
      const expected = DEMO_PASSWORDS[email];
      if (!expected || password !== expected) {
        return NextResponse.json(
          { error: "Invalid email or password" },
          { status: 401 }
        );
      }
    }

    staff.lastLoginAt = new Date().toISOString();
    saveDemoDb(db);

    await setSessionCookie({
      id: staff.id,
      storeId: staff.storeId,
      email: staff.email,
      fullName: staff.fullName,
      role: staff.role,
      canViewPrescriptions: staff.canViewPrescriptions,
    });

    return NextResponse.json({
      user: {
        id: staff.id,
        email: staff.email,
        fullName: staff.fullName,
        role: staff.role,
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to process login" },
      { status: 500 }
    );
  }
}
