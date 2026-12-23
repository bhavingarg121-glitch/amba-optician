import { NextResponse } from "next/server";
import { getServerEnv, isProductionEnv, isSupabaseConfigured } from "@/lib/env";
import { verifyMetaWebhookSignature } from "@/lib/whatsapp/provider";
import { handleSupabaseWebhookPayload } from "@/lib/db/supabase-ops";
import { handleInboundWhatsAppMessage } from "@/lib/automation/engine";
import { getDemoDb, saveDemoDb } from "@/lib/db/demo-store";
import { emitRealtimeEvent } from "@/lib/realtime/events";
import { retrieveRagContext } from "@/lib/ai/rag";
import { generateRagWhatsAppReply } from "@/lib/ai/llm";
import { getWhatsAppProvider } from "@/lib/whatsapp/provider";
import { generateId } from "@/lib/utils";

/**
 * Meta WhatsApp Cloud API Webhook Verification (GET)
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");
  const env = getServerEnv();

  if (
    mode === "subscribe" &&
    token &&
    env.whatsappWebhookVerifyToken &&
    token === env.whatsappWebhookVerifyToken
  ) {
    return new NextResponse(challenge ?? "", { status: 200 });
  }

  return NextResponse.json({ error: "Verification failed" }, { status: 403 });
}

/**
 * Meta WhatsApp Cloud API Webhook Receiver (POST)
 * Handles incoming customer replies, STOP opt-out, and delivery/read status updates.
 */
export async function POST(request: Request) {
  const env = getServerEnv();
  const rawBody = await request.text();
  const signature = request.headers.get("x-hub-signature-256");

  if (isProductionEnv() && !env.whatsappAppSecret) {
    return NextResponse.json(
      { error: "WHATSAPP_APP_SECRET is not configured" },
      { status: 503 }
    );
  }

  if (env.whatsappAppSecret) {
    const valid = verifyMetaWebhookSignature(
      rawBody,
      signature,
      env.whatsappAppSecret
    );
    if (!valid) {
      return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
    }
  }

  try {
    const payload = JSON.parse(rawBody) as {
      entry?: Array<{
        changes?: Array<{
          value?: {
            messages?: Array<{
              id: string;
              from: string;
              type: string;
              text?: { body: string };
            }>;
            statuses?: Array<{
              id: string;
              status: "sent" | "delivered" | "read" | "failed";
              errors?: Array<{ message: string }>;
            }>;
          };
        }>;
      }>;
    };

    if (isSupabaseConfigured()) {
      const result = await handleSupabaseWebhookPayload(payload);
      return NextResponse.json(result);
    }

    if (isProductionEnv()) {
      return NextResponse.json(
        { error: "Database is not configured for production" },
        { status: 503 }
      );
    }

    const db = getDemoDb();

    for (const entry of payload.entry ?? []) {
      for (const change of entry.changes ?? []) {
        const val = change.value;
        if (!val) continue;

        for (const msg of val.messages ?? []) {
          const textBody = msg.text?.body ?? `[${msg.type}]`;
          const inboundRes = handleInboundWhatsAppMessage({
            fromPhone: msg.from,
            body: textBody,
            providerMessageId: msg.id,
            simulated: false,
          });

          // Optional RAG + LLM Auto-Reply when enabled
          if (
            env.whatsappAiAutoReply &&
            inboundRes.matched &&
            !inboundRes.optOutTriggered &&
            inboundRes.conversationId
          ) {
            const conv = db.conversations.find(
              (c) => c.id === inboundRes.conversationId
            );
            const customer = conv
              ? db.customers.find((c) => c.id === conv.customerId)
              : null;
            if (conv && customer) {
              const chunks = retrieveRagContext(db, textBody, customer.id, 4);
              const aiRes = await generateRagWhatsAppReply({
                storeName: db.store.name,
                customerName: customer.fullName,
                preferredLanguage: customer.preferredLanguage,
                customerMessage: textBody,
                chunks,
              });
              const provider = getWhatsAppProvider(
                db.store.whatsappConfig.testMode
              );
              const sendRes = await provider.sendText({
                to: customer.whatsappPhone,
                body: aiRes.reply,
              });
              const autoMsg = {
                id: generateId("msg"),
                storeId: db.store.id,
                conversationId: conv.id,
                customerId: customer.id,
                direction: "outbound" as const,
                messageType: "text" as const,
                body: `${sendRes.simulated ? "[Simulated AI] " : ""}${aiRes.reply}`,
                status: sendRes.success ? ("sent" as const) : ("failed" as const),
                providerMessageId: sendRes.providerMessageId,
                simulated: sendRes.simulated,
                sentAt: new Date().toISOString(),
              };
              db.messages.push(autoMsg);
              conv.lastMessageAt = autoMsg.sentAt;
              conv.lastMessagePreview = autoMsg.body.slice(0, 80);
              emitRealtimeEvent("message:new", db.store.id, {
                conversationId: conv.id,
                message: autoMsg,
              });
            }
          }
        }

        for (const st of val.statuses ?? []) {
          const existing = db.messages.find(
            (m) => m.providerMessageId === st.id
          );
          if (existing) {
            existing.status = st.status;
            if (st.status === "failed") {
              existing.failureReason =
                st.errors?.[0]?.message ?? "Delivery failed";
            }
            emitRealtimeEvent("message:status", db.store.id, {
              messageId: existing.id,
              status: st.status,
            });
          }
        }
      }
    }

    saveDemoDb(db);
    return NextResponse.json({ received: true });
  } catch {
    return NextResponse.json({ error: "Invalid webhook payload" }, { status: 400 });
  }
}
