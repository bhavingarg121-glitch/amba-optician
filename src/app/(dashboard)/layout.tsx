import React from "react";
import { requireSession } from "@/lib/auth/session";
import { AppShell } from "@/components/layout/app-shell";

export default async function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireSession();
  return <AppShell user={session}>{children}</AppShell>;
}
