import crypto from "crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getServerEnv, isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { UserRole } from "@/types/domain";

export interface SessionUser {
  id: string;
  storeId: string;
  email: string;
  fullName: string;
  role: UserRole;
  canViewPrescriptions: boolean;
}

const SESSION_COOKIE_NAME = "amba_session";

function signPayload(payloadB64: string, secret: string): string {
  return crypto
    .createHmac("sha256", secret)
    .update(payloadB64)
    .digest("base64url");
}

export function encodeSessionToken(user: SessionUser): string {
  const env = getServerEnv();
  const payload = {
    ...user,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7, // 7 days
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const sig = signPayload(payloadB64, env.sessionSecret);
  return `${payloadB64}.${sig}`;
}

export function decodeSessionToken(token: string): SessionUser | null {
  const env = getServerEnv();
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, sig] = parts;
  const expectedSig = signPayload(payloadB64, env.sessionSecret);
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (
    sigBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expectedBuf)
  ) {
    return null;
  }
  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8")
    ) as SessionUser & { exp: number };
    if (Date.now() > parsed.exp) return null;
    return {
      id: parsed.id,
      storeId: parsed.storeId,
      email: parsed.email,
      fullName: parsed.fullName,
      role: parsed.role,
      canViewPrescriptions: parsed.canViewPrescriptions,
    };
  } catch {
    return null;
  }
}

export async function getCurrentSession(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const rawCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (rawCookie) {
    const decoded = decodeSessionToken(rawCookie);
    if (decoded) return decoded;
  }

  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    if (supabase) {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        const { data: staff } = await supabase
          .from("staff_members")
          .select("id, store_id, email, full_name, role, can_view_prescriptions")
          .eq("email", user.email)
          .single();
        if (staff) {
          return {
            id: staff.id,
            storeId: staff.store_id,
            email: staff.email,
            fullName: staff.full_name,
            role: staff.role as UserRole,
            canViewPrescriptions: Boolean(staff.can_view_prescriptions),
          };
        }
      }
    }
  }

  return null;
}

export async function setSessionCookie(user: SessionUser) {
  const cookieStore = await cookies();
  const token = encodeSessionToken(user);
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function requireSession(): Promise<SessionUser> {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login");
  }
  return session;
}

export function hasRole(user: SessionUser, allowed: UserRole[]): boolean {
  return allowed.includes(user.role);
}

export const PERMISSIONS = {
  manageWhatsApp: (role: UserRole) => role === "owner",
  approveCampaigns: (role: UserRole) => role === "owner",
  configureAutomations: (role: UserRole) =>
    role === "owner" || role === "manager",
  manageStaff: (role: UserRole) => role === "owner",
  viewAnalytics: (role: UserRole) => role === "owner" || role === "manager",
  createCampaigns: (role: UserRole) => role === "owner" || role === "manager",
  deleteOrExportData: (role: UserRole) => role === "owner",
  viewPrescriptions: (user: SessionUser) =>
    user.role === "owner" || user.canViewPrescriptions,
} as const;
