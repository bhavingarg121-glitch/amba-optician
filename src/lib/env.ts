export function isProductionEnv(): boolean {
  return process.env.NODE_ENV === "production";
}

export function getServerEnv() {
  const isProd = isProductionEnv();
  return {
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
    supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
    sessionSecret:
      process.env.SESSION_SECRET ??
      (isProd ? "" : "amba-optician-local-dev-secret-2026"),
    cronSecret:
      process.env.CRON_SECRET ??
      (isProd ? "" : "amba-optician-cron-secret-2026"),
    whatsappApiVersion: process.env.WHATSAPP_API_VERSION ?? "v21.0",
    whatsappBusinessAccountId:
      process.env.WHATSAPP_BUSINESS_ACCOUNT_ID ?? "",
    whatsappPhoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID ?? "",
    whatsappAccessToken: process.env.WHATSAPP_ACCESS_TOKEN ?? "",
    whatsappWebhookVerifyToken:
      process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN ?? "",
    whatsappAppSecret: process.env.WHATSAPP_APP_SECRET ?? "",
    whatsappTestMode: process.env.WHATSAPP_TEST_MODE !== "false",
    whatsappAiAutoReply: process.env.WHATSAPP_AI_AUTOREPLY === "true",
    geminiApiKey: process.env.GEMINI_API_KEY ?? "",
    groqApiKey: process.env.GROQ_API_KEY ?? "",
    openaiApiKey: process.env.OPENAI_API_KEY ?? "",
    openaiBaseUrl: process.env.OPENAI_BASE_URL ?? "",
    openaiModel: process.env.OPENAI_MODEL ?? "",
    defaultTimezone: process.env.NEXT_PUBLIC_DEFAULT_TIMEZONE ?? "Asia/Kolkata",
  };
}

export function isSupabaseConfigured(): boolean {
  const env = getServerEnv();
  return Boolean(env.supabaseUrl && env.supabaseAnonKey);
}

export function isWhatsAppConfigured(): boolean {
  const env = getServerEnv();
  return Boolean(
    env.whatsappPhoneNumberId &&
      env.whatsappAccessToken &&
      !env.whatsappTestMode
  );
}

export function getActiveLlmProviderName(): string {
  const env = getServerEnv();
  if (env.geminiApiKey) return "Google Gemini (gemini-2.5-flash)";
  if (env.groqApiKey) return "Groq (llama-3.3-70b-versatile)";
  if (env.openaiApiKey || env.openaiBaseUrl) {
    return `OpenAI-Compatible (${env.openaiModel || "gpt-4o-mini"})`;
  }
  return "Local TF-IDF RAG Fallback (Add GEMINI_API_KEY or GROQ_API_KEY for LLM)";
}
