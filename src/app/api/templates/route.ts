import { NextResponse } from "next/server";
import { getCurrentSession, PERMISSIONS } from "@/lib/auth/session";
import { getDemoDb, saveDemoDb } from "@/lib/db/demo-store";
import {
  createTemplateInDb,
  listTemplatesFromDb,
} from "@/lib/db/supabase-ops-extra";
import { isProductionEnv, isSupabaseConfigured } from "@/lib/env";
import { generateId } from "@/lib/utils";

export async function GET() {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (isSupabaseConfigured()) {
    return NextResponse.json({ templates: await listTemplatesFromDb(session.storeId) });
  }
  if (isProductionEnv()) {
    return NextResponse.json({ error: "Database is not configured for production" }, { status: 503 });
  }
  const db = getDemoDb();
  return NextResponse.json({ templates: db.templates });
}

export async function POST(request: Request) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!PERMISSIONS.configureAutomations(session.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = (await request.json()) as {
    name?: string;
    category?: "UTILITY" | "MARKETING" | "AUTHENTICATION";
    language?: string;
    bodyText?: string;
    headerText?: string;
    footerText?: string;
    variables?: string[];
  };

  if (!body.name || !body.bodyText) {
    return NextResponse.json(
      { error: "Template name and body text are required" },
      { status: 400 }
    );
  }

  if (isSupabaseConfigured()) {
    const template = await createTemplateInDb(session.storeId, {
      ...body,
      name: body.name,
      bodyText: body.bodyText,
    });
    return NextResponse.json({ template }, { status: 201 });
  }
  if (isProductionEnv()) {
    return NextResponse.json({ error: "Database is not configured for production" }, { status: 503 });
  }

  const db = getDemoDb();
  const template = {
    id: generateId("tpl"),
    storeId: db.store.id,
    name: body.name.toLowerCase().replace(/[^a-z0-9_]/g, "_"),
    category: body.category ?? "UTILITY",
    language: body.language ?? "en",
    status: "APPROVED" as const,
    headerText: body.headerText,
    bodyText: body.bodyText,
    footerText: body.footerText,
    variables: body.variables ?? [],
    createdAt: new Date().toISOString(),
  };

  db.templates.unshift(template);
  saveDemoDb(db);
  return NextResponse.json({ template }, { status: 201 });
}
