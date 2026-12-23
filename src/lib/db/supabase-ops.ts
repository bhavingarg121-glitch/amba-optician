import { getSupabaseAdminOrThrow, mapCustomerRow } from "@/lib/db/supabase-repo";
import { getWhatsAppProvider, renderTemplateBody } from "@/lib/whatsapp/provider";
import { daysBetween, normalizePhone } from "@/lib/utils";

const STOP_KEYWORDS = new Set(["stop", "unsubscribe", "cancel", "optout", "opt-out"]);

export async function handleSupabaseWebhookPayload(payload: {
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
}) {
  const admin = getSupabaseAdminOrThrow();
  const { data: stores } = await admin.from("stores").select("id, name, inactivity_threshold_days").limit(1);
  const store = stores?.[0];
  if (!store) return { ok: false, reason: "No store configured in database" };

  const storeId = String(store.id);
  const now = new Date().toISOString();

  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const val = change.value;
      if (!val) continue;

      for (const msg of val.messages ?? []) {
        // Deduplicate by provider_event_id
        const { error: dupErr } = await admin.from("webhook_events").insert({
          store_id: storeId,
          provider: "meta_cloud",
          provider_event_id: `msg_${msg.id}`,
          event_type: "message_inbound",
          payload: msg as unknown as Record<string, unknown>,
        });
        if (dupErr && dupErr.code === "23505") {
          continue; // Already processed
        }

        const fromPhone = normalizePhone(msg.from);
        const textBody = msg.text?.body ?? `[${msg.type}]`;
        const isOptOut = STOP_KEYWORDS.has(textBody.trim().toLowerCase());

        const { data: customer } = await admin
          .from("customers")
          .select("*")
          .eq("store_id", storeId)
          .eq("whatsapp_phone", fromPhone)
          .maybeSingle();

        if (!customer) continue;

        const windowExpires = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
        const { data: existingConv } = await admin
          .from("conversations")
          .select("*")
          .eq("store_id", storeId)
          .eq("customer_id", customer.id)
          .maybeSingle();

        let convId: string;
        if (existingConv) {
          convId = String(existingConv.id);
          await admin
            .from("conversations")
            .update({
              status: "open",
              unread_count: Number(existingConv.unread_count ?? 0) + 1,
              last_message_preview: textBody.slice(0, 120),
              last_message_at: now,
              customer_service_window_expires_at: windowExpires,
            })
            .eq("id", convId);
        } else {
          const { data: newConv } = await admin
            .from("conversations")
            .insert({
              store_id: storeId,
              customer_id: customer.id,
              customer_name: customer.full_name,
              customer_phone: fromPhone,
              status: "open",
              unread_count: 1,
              last_message_preview: textBody.slice(0, 120),
              last_message_at: now,
              customer_service_window_expires_at: windowExpires,
            })
            .select("id")
            .single();
          convId = String(newConv?.id);
        }

        await admin.from("messages").insert({
          store_id: storeId,
          conversation_id: convId,
          customer_id: customer.id,
          direction: "inbound",
          body: textBody,
          status: "delivered",
          provider: "meta_cloud",
          provider_message_id: msg.id,
          simulated: false,
          sent_at: now,
        });

        if (isOptOut) {
          await admin
            .from("customers")
            .update({
              marketing_consent: false,
              consent_timestamp: now,
              consent_source: "whatsapp_stop",
              updated_at: now,
            })
            .eq("id", customer.id);

          await admin.from("customer_consents").insert({
            store_id: storeId,
            customer_id: customer.id,
            consent_category: "marketing",
            status: "opted_out",
            source: "whatsapp_stop",
          });

          await admin.from("suppression_list").upsert(
            {
              store_id: storeId,
              customer_id: customer.id,
              phone: fromPhone,
              reason: "whatsapp_stop",
              suppressed_at: now,
            },
            { onConflict: "store_id,phone" }
          );

          await admin
            .from("message_queue")
            .update({ status: "cancelled" })
            .eq("store_id", storeId)
            .eq("customer_id", customer.id)
            .eq("status", "queued");
        }
      }

      for (const st of val.statuses ?? []) {
        const updateFields: Record<string, unknown> = { status: st.status };
        if (st.status === "delivered") updateFields.delivered_at = now;
        if (st.status === "read") updateFields.read_at = now;
        if (st.status === "failed") {
          updateFields.error_reason =
            st.errors?.[0]?.message ?? "Delivery failed";
        }
        await admin
          .from("messages")
          .update(updateFields)
          .eq("store_id", storeId)
          .eq("provider_message_id", st.id);
      }
    }
  }

  return { ok: true };
}

export async function listConversationsFromDb(storeId: string) {
  const admin = getSupabaseAdminOrThrow();
  const [convsRes, staffRes] = await Promise.all([
    admin
      .from("conversations")
      .select("*")
      .eq("store_id", storeId)
      .order("last_message_at", { ascending: false }),
    admin
      .from("staff_members")
      .select("id, store_id, email, full_name, role, can_view_prescriptions, is_active")
      .eq("store_id", storeId)
      .eq("is_active", true),
  ]);

  if (convsRes.error) throw new Error(convsRes.error.message);
  return {
    conversations: convsRes.data ?? [],
    staff: staffRes.data ?? [],
    testMode: false,
  };
}

export async function getConversationDetailFromDb(
  storeId: string,
  conversationId: string
) {
  const admin = getSupabaseAdminOrThrow();
  const { data: conversation, error } = await admin
    .from("conversations")
    .select("*")
    .eq("store_id", storeId)
    .eq("id", conversationId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!conversation) return null;

  if (Number(conversation.unread_count ?? 0) > 0) {
    await admin
      .from("conversations")
      .update({ unread_count: 0 })
      .eq("id", conversationId);
  }

  const [custRes, msgsRes, staffRes] = await Promise.all([
    admin
      .from("customers")
      .select("*")
      .eq("store_id", storeId)
      .eq("id", conversation.customer_id)
      .maybeSingle(),
    admin
      .from("messages")
      .select("*")
      .eq("store_id", storeId)
      .eq("conversation_id", conversationId)
      .order("sent_at", { ascending: true }),
    admin
      .from("staff_members")
      .select("id, store_id, email, full_name, role, can_view_prescriptions, is_active")
      .eq("store_id", storeId)
      .eq("is_active", true),
  ]);

  return {
    conversation,
    customer: custRes.data
      ? mapCustomerRow(custRes.data as Record<string, unknown>)
      : null,
    messages: msgsRes.data ?? [],
    staff: staffRes.data ?? [],
    testMode: false,
  };
}

export async function sendConversationActionInDb(
  storeId: string,
  staffId: string,
  conversationId: string,
  body: {
    mode?: "reply" | "note" | "assign" | "resolve";
    text?: string;
    assignedStaffId?: string;
    status?: "open" | "resolved";
  }
) {
  const admin = getSupabaseAdminOrThrow();
  const { data: conversation, error } = await admin
    .from("conversations")
    .select("*")
    .eq("store_id", storeId)
    .eq("id", conversationId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!conversation) return { error: "Conversation not found", status: 404 as const };

  if (body.mode === "note") {
    const { data: updated } = await admin
      .from("conversations")
      .update({ internal_notes: body.text ?? "" })
      .eq("id", conversationId)
      .select("*")
      .single();
    return { conversation: updated };
  }

  if (body.mode === "assign") {
    const { data: member } = await admin
      .from("staff_members")
      .select("id, full_name")
      .eq("store_id", storeId)
      .eq("id", body.assignedStaffId ?? "")
      .maybeSingle();

    const { data: updated } = await admin
      .from("conversations")
      .update({
        assigned_staff_id: member?.id ?? null,
        assigned_staff_name: member?.full_name ?? null,
      })
      .eq("id", conversationId)
      .select("*")
      .single();
    return { conversation: updated };
  }

  if (body.mode === "resolve") {
    const { data: updated } = await admin
      .from("conversations")
      .update({ status: body.status ?? "resolved" })
      .eq("id", conversationId)
      .select("*")
      .single();
    return { conversation: updated };
  }

  const text = (body.text ?? "").trim();
  if (!text) return { error: "Message text is required", status: 400 as const };

  const expiresAt = conversation.customer_service_window_expires_at as string | null;
  const windowOpen = expiresAt && new Date(expiresAt).getTime() > Date.now();
  if (!windowOpen) {
    return {
      error:
        "24-hour WhatsApp Customer Service Window is closed. Send an approved template message instead.",
      status: 400 as const,
    };
  }

  const provider = getWhatsAppProvider(false);
  const sendRes = await provider.sendText({
    to: String(conversation.customer_phone),
    body: text,
  });

  const now = new Date().toISOString();
  const { data: msg } = await admin
    .from("messages")
    .insert({
      store_id: storeId,
      conversation_id: conversationId,
      customer_id: conversation.customer_id,
      direction: "outbound",
      body: text,
      status: sendRes.status,
      provider: sendRes.provider,
      provider_message_id: sendRes.providerMessageId,
      simulated: sendRes.simulated,
      error_reason: sendRes.errorReason ?? null,
      sent_by_staff_id: staffId,
      sent_at: now,
    })
    .select("*")
    .single();

  await admin
    .from("conversations")
    .update({
      last_message_preview: text.slice(0, 120),
      last_message_at: now,
    })
    .eq("id", conversationId);

  if (!sendRes.success) {
    return {
      error: sendRes.errorReason ?? "WhatsApp send failed",
      status: 502 as const,
      message: msg,
    };
  }

  return { message: msg };
}

export async function processDueJobsInDb() {
  const admin = getSupabaseAdminOrThrow();
  const now = new Date().toISOString();

  const { data: dueJobs, error } = await admin
    .from("scheduled_jobs")
    .select("*")
    .eq("status", "pending")
    .lte("scheduled_for", now)
    .order("scheduled_for", { ascending: true })
    .limit(25);

  if (error) throw new Error(error.message);

  let processed = 0;
  let succeeded = 0;
  let failed = 0;
  let skipped = 0;

  for (const job of dueJobs ?? []) {
    // Atomic lock check
    const { data: locked } = await admin
      .from("scheduled_jobs")
      .update({ status: "locked", locked_at: now })
      .eq("id", job.id)
      .eq("status", "pending")
      .select("*")
      .maybeSingle();

    if (!locked) continue; // Taken by another worker
    processed++;

    const { data: customer } = await admin
      .from("customers")
      .select("*")
      .eq("id", locked.customer_id)
      .maybeSingle();

    const { data: suppressed } = await admin
      .from("suppression_list")
      .select("id")
      .eq("store_id", locked.store_id)
      .eq("customer_id", locked.customer_id)
      .maybeSingle();

    if (!customer || suppressed || customer.status === "archived") {
      await admin
        .from("scheduled_jobs")
        .update({ status: "cancelled", last_error: "Suppressed or inactive customer" })
        .eq("id", locked.id);
      skipped++;
      continue;
    }

    const { data: rule } = await admin
      .from("automation_rules")
      .select("*")
      .eq("id", locked.rule_id)
      .maybeSingle();

    if (!rule || !rule.is_enabled) {
      await admin
        .from("scheduled_jobs")
        .update({ status: "cancelled", last_error: "Rule disabled" })
        .eq("id", locked.id);
      skipped++;
      continue;
    }

    const { data: template } = await admin
      .from("whatsapp_templates")
      .select("*")
      .eq("store_id", locked.store_id)
      .eq("name", rule.template_name)
      .maybeSingle();

    if (template?.category === "MARKETING" && !customer.marketing_consent) {
      await admin
        .from("scheduled_jobs")
        .update({ status: "cancelled", last_error: "No marketing consent" })
        .eq("id", locked.id);
      skipped++;
      continue;
    }

    if (template?.category === "UTILITY" && !customer.service_consent) {
      await admin
        .from("scheduled_jobs")
        .update({ status: "cancelled", last_error: "No service consent" })
        .eq("id", locked.id);
      skipped++;
      continue;
    }

    const provider = getWhatsAppProvider(false);
    const vars = [String(customer.full_name)];
    const rendered = renderTemplateBody(String(template?.body ?? ""), vars);
    const sendRes = await provider.sendTemplate({
      to: String(customer.whatsapp_phone),
      templateName: String(rule.template_name),
      languageCode: String(customer.preferred_language ?? "en"),
      variables: vars,
      renderedBody: rendered,
    });

    if (sendRes.success) {
      await admin
        .from("scheduled_jobs")
        .update({ status: "completed", completed_at: new Date().toISOString() })
        .eq("id", locked.id);
      await admin.from("automation_executions").insert({
        store_id: locked.store_id,
        rule_id: locked.rule_id,
        customer_id: locked.customer_id,
        status: "sent",
        provider_message_id: sendRes.providerMessageId,
      });
      succeeded++;
    } else {
      const attempts = Number(locked.attempts ?? 0) + 1;
      const maxAttempts = Number(locked.max_attempts ?? 3);
      const nextStatus =
        sendRes.isPermanentFailure || attempts >= maxAttempts
          ? "dead_letter"
          : "failed";
      await admin
        .from("scheduled_jobs")
        .update({
          status: nextStatus,
          attempts,
          last_error: sendRes.errorReason ?? "Send failed",
        })
        .eq("id", locked.id);
      failed++;
    }
  }

  return { processed, succeeded, failed, skipped };
}

export async function getDashboardStatsFromDb(storeId: string) {
  const admin = getSupabaseAdminOrThrow();
  const now = new Date();

  const [
    customersRes,
    purchasesRes,
    campaignsRes,
    messagesRes,
    tasksRes,
    jobsRes,
  ] = await Promise.all([
    admin.from("customers").select("*").eq("store_id", storeId),
    admin.from("purchases").select("*").eq("store_id", storeId),
    admin.from("campaigns").select("*").eq("store_id", storeId),
    admin.from("messages").select("*").eq("store_id", storeId),
    admin.from("follow_up_tasks").select("*").eq("store_id", storeId),
    admin.from("scheduled_jobs").select("*").eq("store_id", storeId),
  ]);

  const customers = (customersRes.data ?? []).map((r) =>
    mapCustomerRow(r as Record<string, unknown>)
  );
  const purchases = purchasesRes.data ?? [];
  const campaigns = campaignsRes.data ?? [];
  const messages = messagesRes.data ?? [];
  const tasks = tasksRes.data ?? [];
  const jobs = jobsRes.data ?? [];

  const activeCustomers = customers.filter((c) => c.status !== "archived");
  const newThisMonth = activeCustomers.filter((c) => {
    const d = new Date(c.registrationDate);
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  }).length;
  const repeatCustomers = activeCustomers.filter((c) => c.totalPurchases >= 2).length;

  const upcomingReminders = activeCustomers.filter((c) => {
    if (!c.nextLensReminderDate) return false;
    const diff = (new Date(c.nextLensReminderDate).getTime() - now.getTime()) / 86400000;
    return diff >= -7 && diff <= 30;
  });

  const outbound = messages.filter((m) => m.direction === "outbound");
  const messagesSent = outbound.filter((m) =>
    ["sent", "delivered", "read"].includes(String(m.status))
  ).length;
  const messagesDelivered = outbound.filter((m) =>
    ["delivered", "read"].includes(String(m.status))
  ).length;
  const failedMessages = outbound.filter((m) => m.status === "failed").length;

  const monthBuckets = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1);
    return {
      year: d.getFullYear(),
      monthIdx: d.getMonth(),
      month: d.toLocaleString("en-IN", { month: "short" }),
      endOfMonth: new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999),
    };
  });

  return {
    testMode: false,
    databaseConnected: true,
    lastRefreshedAt: now.toISOString(),
    kpis: {
      totalCustomers: activeCustomers.length,
      activeCustomers: activeCustomers.filter((c) => c.status !== "inactive").length,
      newCustomersThisMonth: newThisMonth,
      repeatCustomers,
      totalPurchases: purchases.length,
      upcomingReminders: upcomingReminders.length,
      pendingCampaigns: campaigns.filter((c) =>
        ["pending_approval", "scheduled"].includes(String(c.status))
      ).length,
      messagesSent,
      messagesDelivered,
      failedMessages,
      customersDueForFollowUp: tasks.filter((t) => t.status === "pending").length,
      inactiveCount: activeCustomers.filter(
        (c) => c.lastPurchaseDate && daysBetween(c.lastPurchaseDate, now) >= 180
      ).length,
    },
    charts: {
      customerGrowth: monthBuckets.map((b) => ({
        month: b.month,
        total: activeCustomers.filter((c) => new Date(c.registrationDate) <= b.endOfMonth).length,
        newCustomers: activeCustomers.filter((c) => {
          const d = new Date(c.registrationDate);
          return d.getFullYear() === b.year && d.getMonth() === b.monthIdx;
        }).length,
      })),
      monthlyPurchases: monthBuckets.map((b) => {
        const inMonth = purchases.filter((p) => {
          const d = new Date(String(p.purchase_date));
          return d.getFullYear() === b.year && d.getMonth() === b.monthIdx;
        });
        return {
          month: b.month,
          purchases: inMonth.length,
          revenue: inMonth.reduce((acc, p) => acc + Number(p.total_amount ?? 0), 0),
        };
      }),
      newVsReturning: [
        { name: "New Customers", value: activeCustomers.filter((c) => c.totalPurchases <= 1).length },
        { name: "Returning Customers", value: repeatCustomers },
      ],
      campaignPerformance: campaigns.map((c) => ({
        name: String(c.name ?? "").slice(0, 18),
        sent: Number((c.metrics as Record<string, unknown>)?.sent ?? 0),
        delivered: Number((c.metrics as Record<string, unknown>)?.delivered ?? 0),
        read: Number((c.metrics as Record<string, unknown>)?.read ?? 0),
        replies: Number((c.metrics as Record<string, unknown>)?.replies ?? 0),
      })),
      engagementSeries: monthBuckets.map((b) => ({
        month: b.month,
        outbound: messages.filter((m) => {
          const d = new Date(String(m.sent_at));
          return m.direction === "outbound" && d.getFullYear() === b.year && d.getMonth() === b.monthIdx;
        }).length,
        replies: messages.filter((m) => {
          const d = new Date(String(m.sent_at));
          return m.direction === "inbound" && d.getFullYear() === b.year && d.getMonth() === b.monthIdx;
        }).length,
      })),
      retentionTrends: monthBuckets.map((b) => {
        const reg = activeCustomers.filter((c) => new Date(c.registrationDate) <= b.endOfMonth);
        const rep = reg.filter((c) => c.totalPurchases >= 2);
        return {
          month: b.month,
          retentionRate: reg.length > 0 ? Math.round((rep.length / reg.length) * 100) : 0,
        };
      }),
    },
    sections: {
      todaysFollowUps: tasks.filter((t) => t.status === "pending").slice(0, 5),
      upcomingBirthdays: [],
      upcomingLensReminders: upcomingReminders.slice(0, 5),
      recentlyRegistered: activeCustomers.slice(0, 5),
      recentPurchases: purchases.slice(0, 5),
      recentReplies: messages.filter((m) => m.direction === "inbound").slice(-5).reverse(),
      failedAutomationJobs: jobs
        .filter((j) => j.status === "failed" || j.status === "dead_letter")
        .slice(0, 5),
      campaignActivity: campaigns.slice(0, 5),
    },
  };
}
