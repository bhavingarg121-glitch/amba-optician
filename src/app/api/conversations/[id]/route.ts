import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { getDemoDb, saveDemoDb } from "@/lib/db/demo-store";
import { getWhatsAppProvider } from "@/lib/whatsapp/provider";
import { handleInboundWhatsAppMessage } from "@/lib/automation/engine";
import { emitRealtimeEvent } from "@/lib/realtime/events";
import { generateId } from "@/lib/utils";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const db = getDemoDb();
  const conversation = db.conversations.find((c) => c.id === id);
  if (!conversation) {
    return NextResponse.json(
      { error: "Conversation not found" },
      { status: 404 }
    );
  }

  // Mark as read when opened
  if (conversation.unreadCount > 0) {
    conversation.unreadCount = 0;
    saveDemoDb(db);
  }

  const customer =
    db.customers.find((c) => c.id === conversation.customerId) ?? null;
  const messages = db.messages
    .filter((m) => m.conversationId === id)
    .sort(
      (a, b) => new Date(a.sentAt).getTime() - new Date(b.sentAt).getTime()
    );

  return NextResponse.json({
    conversation,
    customer,
    messages,
    staff: db.staff,
    testMode: db.store.whatsappConfig.testMode,
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const body = (await request.json()) as {
    mode?: "reply" | "simulate_inbound" | "note" | "assign" | "resolve";
    text?: string;
    assignedStaffId?: string;
    status?: "open" | "resolved";
  };

  const db = getDemoDb();
  const conversation = db.conversations.find((c) => c.id === id);
  if (!conversation) {
    return NextResponse.json(
      { error: "Conversation not found" },
      { status: 404 }
    );
  }

  const now = new Date().toISOString();

  if (body.mode === "simulate_inbound") {
    const res = handleInboundWhatsAppMessage({
      fromPhone: conversation.customerPhone,
      body: body.text ?? "",
      simulated: true,
    });
    return NextResponse.json(res);
  }

  if (body.mode === "note") {
    conversation.internalNotes = body.text ?? "";
    saveDemoDb(db);
    return NextResponse.json({ conversation });
  }

  if (body.mode === "assign") {
    const member = db.staff.find((s) => s.id === body.assignedStaffId);
    conversation.assignedStaffId = member?.id ?? null;
    conversation.assignedStaffName = member?.fullName ?? null;
    saveDemoDb(db);
    return NextResponse.json({ conversation });
  }

  if (body.mode === "resolve") {
    conversation.status = body.status ?? "resolved";
    saveDemoDb(db);
    return NextResponse.json({ conversation });
  }

  // Default: send outbound staff reply
  const text = (body.text ?? "").trim();
  if (!text) {
    return NextResponse.json(
      { error: "Message text is required" },
      { status: 400 }
    );
  }

  // Respect 24-hour customer service window
  const windowOpen =
    conversation.customerServiceWindowExpiresAt &&
    new Date(conversation.customerServiceWindowExpiresAt).getTime() >
      Date.now();

  if (!windowOpen && !db.store.whatsappConfig.testMode) {
    return NextResponse.json(
      {
        error:
          "24-hour WhatsApp customer-service window has expired. Send an approved template message instead.",
      },
      { status: 400 }
    );
  }

  const provider = getWhatsAppProvider(db.store.whatsappConfig.testMode);
  const sendRes = await provider.sendText({
    to: conversation.customerPhone,
    body: text,
  });

  const msg = {
    id: generateId("msg"),
    storeId: db.store.id,
    conversationId: conversation.id,
    customerId: conversation.customerId,
    direction: "outbound" as const,
    messageType: "text" as const,
    body: `${sendRes.simulated ? "[Simulated] " : ""}${text}`,
    status: sendRes.success ? ("sent" as const) : ("failed" as const),
    failureReason: sendRes.errorReason ?? null,
    providerMessageId: sendRes.providerMessageId,
    simulated: sendRes.simulated,
    sentAt: now,
  };

  db.messages.push(msg);
  conversation.lastMessageAt = now;
  conversation.lastMessagePreview = msg.body.slice(0, 80);
  saveDemoDb(db);

  emitRealtimeEvent("message:new", db.store.id, {
    conversationId: conversation.id,
    message: msg,
  });
  emitRealtimeEvent("conversation:updated", db.store.id, {
    conversationId: conversation.id,
  });
  emitRealtimeEvent("dashboard:refresh", db.store.id, {});

  return NextResponse.json({ message: msg, windowOpen });
}
