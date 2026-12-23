import { getSupabaseAdminOrThrow, mapCustomerRow } from "@/lib/db/supabase-repo";
import { evaluateSegment } from "@/lib/segmentation/engine";
import { getWhatsAppProvider } from "@/lib/whatsapp/provider";
import { normalizePhone } from "@/lib/utils";
import type { CustomSegmentDefinition, SuppressionEntry, UserRole } from "@/types/domain";

export async function listAutomationsFromDb(storeId: string) {
  const admin = getSupabaseAdminOrThrow();
  const [rulesRes, jobsRes, execRes] = await Promise.all([
    admin.from("automation_rules").select("*").eq("store_id", storeId).order("created_at", { ascending: false }),
    admin.from("scheduled_jobs").select("*").eq("store_id", storeId).order("scheduled_for", { ascending: false }).limit(50),
    admin.from("automation_executions").select("*").eq("store_id", storeId).order("created_at", { ascending: false }).limit(50),
  ]);
  if (rulesRes.error) throw new Error(rulesRes.error.message);
  return {
    rules: rulesRes.data ?? [],
    scheduledJobs: jobsRes.data ?? [],
    executions: execRes.data ?? [],
  };
}

export async function createAutomationInDb(
  storeId: string,
  staffId: string,
  input: {
    name: string;
    description?: string;
    trigger: string;
    audienceSegment: string;
    delayHours: number;
    templateName: string;
  }
) {
  const admin = getSupabaseAdminOrThrow();
  const { data: rule, error } = await admin
    .from("automation_rules")
    .insert({
      store_id: storeId,
      name: input.name,
      description: input.description ?? "",
      trigger_type: input.trigger,
      audience_segment: input.audienceSegment,
      delay_hours: input.delayHours,
      template_name: input.templateName,
      is_enabled: true,
    })
    .select("*")
    .single();
  if (error || !rule) throw new Error(error?.message ?? "Failed to create rule");

  await admin.from("audit_logs").insert({
    store_id: storeId,
    actor_staff_id: staffId,
    action: "automation.created",
    entity_type: "automation_rule",
    entity_id: rule.id,
    details: { name: rule.name },
  });
  return rule;
}

export async function listCampaignsFromDb(storeId: string) {
  const admin = getSupabaseAdminOrThrow();
  const { data, error } = await admin
    .from("campaigns")
    .select("*")
    .eq("store_id", storeId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function createCampaignInDb(
  storeId: string,
  staffId: string,
  input: {
    name: string;
    type: string;
    segmentId: string;
    templateName: string;
    scheduledAt?: string | null;
  }
) {
  const admin = getSupabaseAdminOrThrow();
  const { customers, suppressionList } = await loadSegmentInputsFromDb(storeId);
  const evalResult = evaluateSegment({
    customers,
    purchases: [],
    preferences: [],
    suppressionList,
    segmentId: input.segmentId,
    requireMarketingConsent: true,
  });

  const { data: campaign, error } = await admin
    .from("campaigns")
    .insert({
      store_id: storeId,
      name: input.name,
      type: input.type,
      segment_id: input.segmentId,
      template_name: input.templateName,
      status: "pending_approval",
      scheduled_at: input.scheduledAt ?? null,
      created_by_staff_id: staffId,
      metrics: {
        eligibleRecipients: evalResult.eligibleForMarketing.length,
        sent: 0,
        delivered: 0,
        read: 0,
        replies: 0,
        failed: 0,
      },
    })
    .select("*")
    .single();
  if (error || !campaign) throw new Error(error?.message ?? "Failed to create campaign");
  return campaign;
}

export async function loadSegmentInputsFromDb(storeId: string) {
  const admin = getSupabaseAdminOrThrow();
  const [custRes, supRes] = await Promise.all([
    admin.from("customers").select("*").eq("store_id", storeId),
    admin.from("suppression_list").select("*").eq("store_id", storeId),
  ]);
  if (custRes.error) throw new Error(custRes.error.message);
  const customers = (custRes.data ?? []).map((r) =>
    mapCustomerRow(r as Record<string, unknown>)
  );
  const suppressionList = (supRes.data ?? []).map((s) => ({
    id: String(s.id),
    storeId: String(s.store_id),
    customerId: (s.customer_id as string | null) ?? null,
    phone: String(s.phone),
    reason: (s.reason as SuppressionEntry["reason"]) ?? "manual_opt_out",
    suppressedAt: String(s.suppressed_at ?? s.created_at),
    createdAt: String(s.created_at ?? s.suppressed_at ?? new Date().toISOString()),
  }));
  return { customers, suppressionList };
}

export async function evaluateSegmentInDb(
  storeId: string,
  segmentId: string,
  customSegment: CustomSegmentDefinition | null,
  requireMarketingConsent: boolean
) {
  const { customers, suppressionList } = await loadSegmentInputsFromDb(storeId);
  return evaluateSegment({
    customers,
    purchases: [],
    preferences: [],
    suppressionList,
    segmentId,
    customSegment,
    requireMarketingConsent,
  });
}

export async function listTemplatesFromDb(storeId: string) {
  const admin = getSupabaseAdminOrThrow();
  const { data, error } = await admin
    .from("whatsapp_templates")
    .select("*")
    .eq("store_id", storeId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function createTemplateInDb(
  storeId: string,
  input: {
    name: string;
    category?: "UTILITY" | "MARKETING" | "AUTHENTICATION";
    language?: string;
    bodyText: string;
    headerText?: string;
    footerText?: string;
    variables?: string[];
  }
) {
  const admin = getSupabaseAdminOrThrow();
  const { data, error } = await admin
    .from("whatsapp_templates")
    .insert({
      store_id: storeId,
      name: input.name.toLowerCase().replace(/[^a-z0-9_]/g, "_"),
      category: input.category ?? "UTILITY",
      language: input.language ?? "en",
      status: "PENDING",
      header_text: input.headerText ?? null,
      body: input.bodyText,
      footer_text: input.footerText ?? null,
      variables: input.variables ?? [],
    })
    .select("*")
    .single();
  if (error || !data) throw new Error(error?.message ?? "Failed to create template");
  return data;
}

export async function listRemindersFromDb(storeId: string) {
  const admin = getSupabaseAdminOrThrow();
  const [tasksRes, custRes] = await Promise.all([
    admin.from("follow_up_tasks").select("*").eq("store_id", storeId).order("due_date", { ascending: true }),
    admin.from("customers").select("*").eq("store_id", storeId).neq("status", "archived"),
  ]);
  if (custRes.error) throw new Error(custRes.error.message);
  const customers = (custRes.data ?? []).map((r) =>
    mapCustomerRow(r as Record<string, unknown>)
  );
  const lensReminders = customers
    .filter((c) => c.nextLensReminderDate)
    .sort((a, b) => new Date(a.nextLensReminderDate!).getTime() - new Date(b.nextLensReminderDate!).getTime());

  const now = new Date();
  const birthdays = customers.filter(
    (c) => c.dateOfBirth && Number(c.dateOfBirth.split("-")[1]) === now.getMonth() + 1
  );

  return {
    tasks: tasksRes.data ?? [],
    lensReminders,
    birthdays,
    customers,
  };
}

export async function createReminderTaskInDb(
  storeId: string,
  staffId: string,
  input: { customerId: string; title: string; dueDate: string }
) {
  const admin = getSupabaseAdminOrThrow();
  const { data, error } = await admin
    .from("follow_up_tasks")
    .insert({
      store_id: storeId,
      customer_id: input.customerId,
      title: input.title,
      due_date: input.dueDate,
      status: "pending",
      assigned_staff_id: staffId,
    })
    .select("*")
    .single();
  if (error || !data) throw new Error(error?.message ?? "Failed to create task");
  return data;
}

export async function listNotificationsFromDb(storeId: string) {
  const admin = getSupabaseAdminOrThrow();
  const { data, error } = await admin
    .from("notifications")
    .select("*")
    .eq("store_id", storeId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw new Error(error.message);
  const notifications = data ?? [];
  return {
    notifications,
    unreadCount: notifications.filter((n) => !n.is_read).length,
  };
}

export async function markNotificationsReadInDb(
  storeId: string,
  opts: { id?: string; markAll?: boolean }
) {
  const admin = getSupabaseAdminOrThrow();
  if (opts.markAll) {
    await admin.from("notifications").update({ is_read: true }).eq("store_id", storeId);
  } else if (opts.id) {
    await admin.from("notifications").update({ is_read: true }).eq("store_id", storeId).eq("id", opts.id);
  }
  const { count } = await admin
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("store_id", storeId)
    .eq("is_read", false);
  return { unreadCount: count ?? 0 };
}

export async function listStaffFromDb(storeId: string) {
  const admin = getSupabaseAdminOrThrow();
  const { data, error } = await admin
    .from("staff_members")
    .select("id, store_id, email, full_name, phone, role, can_view_prescriptions, is_active, last_login_at, created_at")
    .eq("store_id", storeId)
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function createStaffInDb(
  storeId: string,
  actorId: string,
  input: {
    email: string;
    fullName: string;
    phone?: string;
    role: UserRole;
    canViewPrescriptions: boolean;
  }
) {
  const admin = getSupabaseAdminOrThrow();
  const { data: existing } = await admin
    .from("staff_members")
    .select("id")
    .eq("store_id", storeId)
    .eq("email", input.email.toLowerCase())
    .maybeSingle();

  if (existing) {
    return { error: "Staff member with this email already exists", status: 409 as const };
  }

  const { data: member, error } = await admin
    .from("staff_members")
    .insert({
      store_id: storeId,
      email: input.email.toLowerCase(),
      full_name: input.fullName,
      phone: input.phone ? normalizePhone(input.phone) : "",
      role: input.role,
      can_view_prescriptions: input.canViewPrescriptions,
      is_active: true,
    })
    .select("*")
    .single();
  if (error || !member) throw new Error(error?.message ?? "Failed to add staff");

  await admin.from("audit_logs").insert({
    store_id: storeId,
    actor_staff_id: actorId,
    action: "staff.created",
    entity_type: "staff_member",
    entity_id: member.id,
    details: { email: member.email, role: member.role },
  });
  return { member };
}

export async function getSettingsFromDb(storeId: string) {
  const admin = getSupabaseAdminOrThrow();
  const [storeRes, logsRes, supRes] = await Promise.all([
    admin.from("stores").select("*").eq("id", storeId).single(),
    admin.from("audit_logs").select("*").eq("store_id", storeId).order("created_at", { ascending: false }).limit(50),
    admin.from("suppression_list").select("*").eq("store_id", storeId),
  ]);
  if (storeRes.error) throw new Error(storeRes.error.message);
  return {
    store: storeRes.data,
    auditLogs: logsRes.data ?? [],
    suppressionList: supRes.data ?? [],
  };
}

export async function updateSettingsInDb(
  storeId: string,
  staffId: string,
  body: Record<string, unknown>
) {
  const admin = getSupabaseAdminOrThrow();
  if (body.action === "test_whatsapp_connection") {
    const provider = getWhatsAppProvider(false);
    const result = await provider.testConnection();
    return { result };
  }
  const s = (body.store ?? {}) as Record<string, unknown>;
  const updates: Record<string, unknown> = {};
  if (typeof s.name === "string") updates.name = s.name;
  if (typeof s.address === "string") updates.address = s.address;
  if (typeof s.phone === "string") updates.phone = s.phone;
  if (typeof s.email === "string") updates.email = s.email;

  if (Object.keys(updates).length > 0) {
    await admin.from("stores").update(updates).eq("id", storeId);
    await admin.from("audit_logs").insert({
      store_id: storeId,
      actor_staff_id: staffId,
      action: "settings.updated",
      entity_type: "store",
      entity_id: storeId,
      details: updates,
    });
  }
  const { data: store } = await admin.from("stores").select("*").eq("id", storeId).single();
  return { store };
}
