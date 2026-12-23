import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDateIST(isoDate: string | null | undefined): string {
  if (!isoDate) return "—";
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(d);
}

export function formatDateTimeIST(isoDate: string | null | undefined): string {
  if (!isoDate) return "—";
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

/**
 * Normalize Indian / international WhatsApp phone numbers to E.164-like +91XXXXXXXXXX
 */
export function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith("91")) return `+${digits}`;
  if (raw.startsWith("+")) return `+${digits}`;
  return digits ? `+${digits}` : "";
}

/**
 * CSV Formula-Injection Protection:
 * Prefix dangerous leading characters (=, +, -, @, tab, CR) with a single quote.
 */
export function sanitizeCsvCell(value: unknown): string {
  const str = String(value ?? "");
  const escaped = str.replace(/"/g, '""');
  const needsPrefix = /^[=+\-@\t\r]/.test(escaped);
  const safe = needsPrefix ? `'${escaped}` : escaped;
  return `"${safe}"`;
}

export function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function daysBetween(fromIso: string, toDate = new Date()): number {
  const from = new Date(fromIso);
  if (Number.isNaN(from.getTime())) return 0;
  return Math.floor((toDate.getTime() - from.getTime()) / (1000 * 60 * 60 * 24));
}

export function isWithinQuietHours(
  quietStart: string,
  quietEnd: string,
  now = new Date()
): boolean {
  const istTime = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(now);
  if (quietStart <= quietEnd) {
    return istTime >= quietStart && istTime <= quietEnd;
  }
  // Overnight quiet hours e.g. 21:00 -> 09:00
  return istTime >= quietStart || istTime <= quietEnd;
}
