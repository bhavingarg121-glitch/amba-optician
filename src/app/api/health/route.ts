import { NextResponse } from "next/server";
import {
  getServerEnv,
  isProductionEnv,
  isSupabaseConfigured,
  isWhatsAppConfigured,
} from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  const env = getServerEnv();
  const supabaseConfigured = isSupabaseConfigured();
  const whatsappConfigured = isWhatsAppConfigured();

  let databaseConnected = false;
  let databaseError: string | null = null;

  if (supabaseConfigured) {
    const admin = createSupabaseAdminClient();
    if (!admin) {
      databaseError = "SUPABASE_SERVICE_ROLE_KEY is missing";
    } else {
      const { error } = await admin.from("stores").select("id").limit(1);
      if (error) {
        databaseError = error.message;
      } else {
        databaseConnected = true;
      }
    }
  } else {
    databaseError = "Supabase URL or Anon Key is not configured";
  }

  return NextResponse.json(
    {
      status: databaseConnected ? "ok" : "degraded",
      environment: isProductionEnv() ? "production" : "development",
      timezone: env.defaultTimezone,
      integrations: {
        database: {
          configured: supabaseConfigured,
          connected: databaseConnected,
          error: databaseError,
        },
        whatsapp: {
          configured: whatsappConfigured,
          testMode: env.whatsappTestMode,
          webhookSecretConfigured: Boolean(env.whatsappAppSecret),
          webhookVerifyTokenConfigured: Boolean(env.whatsappWebhookVerifyToken),
        },
        cron: {
          configured: Boolean(env.cronSecret),
        },
      },
      checkedAt: new Date().toISOString(),
    },
    { status: databaseConnected || !isProductionEnv() ? 200 : 503 }
  );
}
