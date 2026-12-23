import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { getDemoDb } from "@/lib/db/demo-store";
import { retrieveRagContext } from "@/lib/ai/rag";
import { generateRagWhatsAppReply } from "@/lib/ai/llm";
import { getActiveLlmProviderName, getServerEnv, isProductionEnv, isSupabaseConfigured } from "@/lib/env";
import { checkRateLimit } from "@/lib/security/rate-limit";

export async function GET() {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const env = getServerEnv();
  return NextResponse.json({
    activeProvider: getActiveLlmProviderName(),
    autoReplyEnabled: env.whatsappAiAutoReply,
    hasGemini: Boolean(env.geminiApiKey),
    hasGroq: Boolean(env.groqApiKey),
    hasOpenAI: Boolean(env.openaiApiKey || env.openaiBaseUrl),
  });
}

export async function POST(request: Request) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = checkRateLimit(`ai:${session.id}`, 30, 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "AI rate limit exceeded. Please wait a moment." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  if (isProductionEnv() && !isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Database is not configured for production" },
      { status: 503 }
    );
  }

  try {
    const body = (await request.json()) as {
      customerId?: string;
      conversationId?: string;
      message?: string;
    };

    const db = getDemoDb();
    let customerId = body.customerId ?? null;
    let promptText = (body.message ?? "").trim();

    if (body.conversationId) {
      const conv = db.conversations.find((c) => c.id === body.conversationId);
      if (conv) {
        customerId = conv.customerId;
        if (!promptText) {
          const lastInbound = [...db.messages]
            .reverse()
            .find(
              (m) =>
                m.conversationId === conv.id && m.direction === "inbound"
            );
          promptText =
            lastInbound?.body ?? "Follow up on customer's recent optical visit";
        }
      }
    }

    if (!promptText) {
      return NextResponse.json(
        { error: "Provide a customer message or question" },
        { status: 400 }
      );
    }

    const customer = customerId
      ? db.customers.find((c) => c.id === customerId)
      : null;

    const chunks = retrieveRagContext(db, promptText, customerId, 4);
    const result = await generateRagWhatsAppReply({
      storeName: db.store.name,
      customerName: customer?.fullName ?? "Valued Customer",
      preferredLanguage: customer?.preferredLanguage ?? db.store.defaultLanguage,
      customerMessage: promptText,
      chunks,
    });

    return NextResponse.json(result);
  } catch {
    return NextResponse.json(
      { error: "Failed to generate AI reply" },
      { status: 500 }
    );
  }
}
