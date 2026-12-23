import { NextResponse } from "next/server";
import { loginSchema } from "@/lib/validation/schemas";
import { setSessionCookie } from "@/lib/auth/session";
import { getDemoDb, saveDemoDb } from "@/lib/db/demo-store";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const DEMO_PASSWORDS: Record<string, string> = {
  "owner@ambaoptician.in": "AmbaOwner@2026",
  "manager@ambaoptician.in": "AmbaManager@2026",
  "staff@ambaoptician.in": "AmbaStaff@2026",
};

export async function POST(request: Request) {
  try {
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
      if (supabase) {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) {
          return NextResponse.json({ error: error.message }, { status: 401 });
        }
      }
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
