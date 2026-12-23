import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { getDemoDb } from "@/lib/db/demo-store";
import { evaluateSegmentInDb } from "@/lib/db/supabase-ops-extra";
import { isProductionEnv, isSupabaseConfigured } from "@/lib/env";
import { evaluateSegment, PREDEFINED_SEGMENTS } from "@/lib/segmentation/engine";
import type { CustomSegmentDefinition } from "@/types/domain";

export async function GET() {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json({ segments: PREDEFINED_SEGMENTS });
}

export async function POST(request: Request) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json()) as {
    segmentId?: string;
    customSegment?: CustomSegmentDefinition | null;
    requireMarketingConsent?: boolean;
  };

  if (isSupabaseConfigured()) {
    return NextResponse.json(
      await evaluateSegmentInDb(
        session.storeId,
        body.segmentId ?? "all_opted_in",
        body.customSegment ?? null,
        body.requireMarketingConsent ?? true
      )
    );
  }
  if (isProductionEnv()) {
    return NextResponse.json({ error: "Database is not configured for production" }, { status: 503 });
  }

  const db = getDemoDb();
  const result = evaluateSegment({
    customers: db.customers,
    purchases: db.purchases,
    preferences: db.preferences,
    suppressionList: db.suppressionList,
    segmentId: body.segmentId ?? "all_opted_in",
    customSegment: body.customSegment ?? null,
    requireMarketingConsent: body.requireMarketingConsent ?? true,
  });

  return NextResponse.json(result);
}
