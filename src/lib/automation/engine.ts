import { daysBetween, generateId, isWithinQuietHours, normalizePhone } from "@/lib/utils";
import { getDemoDb, saveDemoDb, type DemoDatabase } from "@/lib/db/demo-store";
import { getWhatsAppProvider, renderTemplateBody } from "@/lib/whatsapp/provider";
import { emitRealtimeEvent } from "@/lib/realtime/events";
import type {
  AutomationRule,
  Customer,
  ScheduledJob,
  TriggerType,
} from "@/types/domain";

export interface TriggerEventContext {
  trigger: TriggerType;
  customerId: string;
  eventKey: string;
  variables?: Record<string, string>;
}

export function checkRuleConditions(
  rule: AutomationRule,
  customer: Customer,
  db: DemoDatabase
): { passed: boolean; reason?: string } {
  const isSuppressed = db.suppressionList.some(
    (s) => s.phone === customer.whatsappPhone || s.customerId === customer.id
  );
  if (isSuppressed) {
    return { passed: false, reason: "Customer is on suppression list" };
  }

  if (customer.status === "archived") {
    return { passed: false, reason: "Customer is archived" };
  }

  const template = db.templates.find((t) => t.name === rule.templateName);
  if (template?.category === "MARKETING" && !customer.marketingConsent) {
    return {
      passed: false,
      reason: "Marketing template requires active customer opt-in consent",
    };
  }

  for (const cond of rule.conditions) {
    switch (cond.field) {
      case "marketing_consent":
        if (String(customer.marketingConsent) !== cond.value) {
          return {
            passed: false,
            reason: "Customer has not opted in to marketing consent",
          };
        }
        break;
      case "preferred_language":
        if (
          customer.preferredLanguage.toLowerCase() !== cond.value.toLowerCase()
        ) {
          return {
            passed: false,
            reason: `Preferred language mismatch (${customer.preferredLanguage} != ${cond.value})`,
          };
        }
        break;
      case "not_purchased_days": {
        const threshold = Number(cond.value) || 180;
        const days = customer.lastPurchaseDate
          ? daysBetween(customer.lastPurchaseDate)
          : 999;
        if (days < threshold) {
          return {
            passed: false,
            reason: `Purchased ${days} days ago (threshold ${threshold})`,
          };
        }
        break;
      }
      case "purchased_category": {
        const hasCat = db.purchases.some(
          (p) =>
            p.customerId === customer.id &&
            p.items.some((i) => i.category === cond.value)
        );
        if (!hasCat) {
          return {
            passed: false,
            reason: `Customer has not purchased category ${cond.value}`,
          };
        }
        break;
      }
      default:
        break;
    }
  }

  return { passed: true };
}

export async function enqueueAutomationJobsForEvent(
  ctx: TriggerEventContext
): Promise<{ queuedJobs: ScheduledJob[]; skippedCount: number }> {
  const db = getDemoDb();
  const customer = db.customers.find((c) => c.id === ctx.customerId);
  if (!customer) return { queuedJobs: [], skippedCount: 0 };

  const matchingRules = db.automationRules.filter(
    (r) => r.isActive && r.trigger === ctx.trigger
  );

  const queuedJobs: ScheduledJob[] = [];
  let skippedCount = 0;

  for (const rule of matchingRules) {
    const idempotencyKey = `${rule.id}:${customer.id}:${ctx.eventKey}`;
    const alreadyExists =
      db.scheduledJobs.some((j) => j.idempotencyKey === idempotencyKey) ||
      db.executions.some((e) => e.idempotencyKey === idempotencyKey);

    if (alreadyExists) {
      skippedCount++;
      continue;
    }

    const condCheck = checkRuleConditions(rule, customer, db);
    if (!condCheck.passed) {
      db.executions.unshift({
        id: generateId("exec"),
        storeId: db.store.id,
        ruleId: rule.id,
        ruleName: rule.name,
        customerId: customer.id,
        customerName: customer.fullName,
        triggerEvent: `${ctx.trigger}:${ctx.eventKey}`,
        executedAt: new Date().toISOString(),
        result: "skipped",
        failureReason: condCheck.reason ?? "Condition not met",
        retryCount: 0,
        idempotencyKey,
        simulated: db.store.whatsappConfig.testMode,
      });
      skippedCount++;
      continue;
    }

    const scheduledFor = new Date(
      Date.now() + rule.delayHours * 3600 * 1000
    ).toISOString();

    const job: ScheduledJob = {
      id: generateId("job"),
      storeId: db.store.id,
      ruleId: rule.id,
      ruleName: rule.name,
      customerId: customer.id,
      customerName: customer.fullName,
      triggerEvent: `${ctx.trigger}:${ctx.eventKey}`,
      idempotencyKey,
      scheduledFor,
      status: "pending",
      retryCount: 0,
      maxRetries: 3,
      lockedAt: null,
      lastError: null,
      payload: {
        customer_name: customer.fullName,
        customer_code: customer.customerCode,
        ...(ctx.variables ?? {}),
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    db.scheduledJobs.unshift(job);
    queuedJobs.push(job);
  }

  saveDemoDb(db);

  // Immediately process due jobs (delayHours === 0)
  await processDueScheduledJobs();

  return { queuedJobs, skippedCount };
}

export async function processDueScheduledJobs(options?: {
  ignoreQuietHours?: boolean;
  specificJobId?: string;
}): Promise<{ processed: number; succeeded: number; failed: number; skipped: number }> {
  const db = getDemoDb();
  const now = new Date();
  const provider = getWhatsAppProvider(db.store.whatsappConfig.testMode);

  let processed = 0;
  let succeeded = 0;
  let failed = 0;
  let skipped = 0;

  const quiet =
    !options?.ignoreQuietHours &&
    isWithinQuietHours(
      db.store.quietHoursStart,
      db.store.quietHoursEnd,
      now
    );

  const dueJobs = db.scheduledJobs.filter((j) => {
    if (options?.specificJobId) return j.id === options.specificJobId;
    if (j.status !== "pending" && j.status !== "failed") return false;
    if (j.retryCount >= j.maxRetries) return false;
    return new Date(j.scheduledFor).getTime() <= now.getTime();
  });

  for (const job of dueJobs) {
    // Lock job
    job.status = "locked";
    job.lockedAt = now.toISOString();
    job.updatedAt = now.toISOString();
    processed++;

    const rule = db.automationRules.find((r) => r.id === job.ruleId);
    const customer = db.customers.find((c) => c.id === job.customerId);

    if (!customer || !rule) {
      job.status = "dead_letter";
      job.lastError = "Missing customer or automation rule";
      failed++;
      continue;
    }

    if (quiet && !options?.specificJobId) {
      // Defer out of quiet hours instead of failing
      job.status = "pending";
      job.lockedAt = null;
      job.scheduledFor = new Date(now.getTime() + 60 * 60 * 1000).toISOString();
      skipped++;
      continue;
    }

    if (rule.requiresApproval) {
      db.executions.unshift({
        id: generateId("exec"),
        storeId: db.store.id,
        ruleId: rule.id,
        ruleName: rule.name,
        customerId: customer.id,
        customerName: customer.fullName,
        triggerEvent: job.triggerEvent,
        executedAt: now.toISOString(),
        result: "pending_approval",
        failureReason: "Requires owner approval before sending",
        retryCount: job.retryCount,
        idempotencyKey: job.idempotencyKey,
        simulated: provider.simulated,
      });
      job.status = "cancelled";
      skipped++;
      continue;
    }

    const condCheck = checkRuleConditions(rule, customer, db);
    if (!condCheck.passed) {
      job.status = "cancelled";
      job.lastError = condCheck.reason ?? "Condition failed";
      db.executions.unshift({
        id: generateId("exec"),
        storeId: db.store.id,
        ruleId: rule.id,
        ruleName: rule.name,
        customerId: customer.id,
        customerName: customer.fullName,
        triggerEvent: job.triggerEvent,
        executedAt: now.toISOString(),
        result: "skipped",
        failureReason: condCheck.reason ?? null,
        retryCount: job.retryCount,
        idempotencyKey: job.idempotencyKey,
        simulated: provider.simulated,
      });
      skipped++;
      continue;
    }

    const template = db.templates.find((t) => t.name === rule.templateName);
    const varValues = (template?.variables ?? []).map(
      (v) => job.payload[v] ?? customer.fullName
    );
    const renderedBody = template
      ? renderTemplateBody(template.bodyText, varValues)
      : `Amba Optician automated update for ${customer.fullName}`;

    const sendRes = await provider.sendTemplate({
      to: customer.whatsappPhone,
      templateName: rule.templateName,
      languageCode: template?.language ?? "en",
      variables: varValues,
      renderedBody,
    });

    if (sendRes.success) {
      job.status = "completed";
      job.lockedAt = null;
      rule.executionCount += 1;
      rule.lastExecutedAt = now.toISOString();

      // Record outbound message in conversation
      let conv = db.conversations.find((c) => c.customerId === customer.id);
      if (!conv) {
        conv = {
          id: generateId("conv"),
          storeId: db.store.id,
          customerId: customer.id,
          customerName: customer.fullName,
          customerPhone: customer.whatsappPhone,
          assignedStaffId: null,
          assignedStaffName: null,
          unreadCount: 0,
          lastMessageAt: now.toISOString(),
          lastMessagePreview: renderedBody.slice(0, 80),
          customerServiceWindowExpiresAt: null,
          internalNotes: "",
          status: "open",
        };
        db.conversations.unshift(conv);
      } else {
        conv.lastMessageAt = now.toISOString();
        conv.lastMessagePreview = `${sendRes.simulated ? "[Simulated] " : ""}${renderedBody.slice(0, 72)}`;
      }

      db.messages.push({
        id: generateId("msg"),
        storeId: db.store.id,
        conversationId: conv.id,
        customerId: customer.id,
        direction: "outbound",
        messageType: "template",
        templateName: rule.templateName,
        body: `${sendRes.simulated ? "[Simulated] " : ""}${renderedBody}`,
        status: "sent",
        providerMessageId: sendRes.providerMessageId,
        simulated: sendRes.simulated,
        sentAt: now.toISOString(),
      });

      // Execute secondary actions (follow-up task, tags)
      for (const action of rule.actions) {
        if (action.type === "create_follow_up_task") {
          db.tasks.unshift({
            id: generateId("task"),
            storeId: db.store.id,
            customerId: customer.id,
            customerName: customer.fullName,
            title: action.config.title ?? `Follow up with ${customer.fullName}`,
            dueDate: new Date(now.getTime() + 24 * 3600 * 1000).toISOString(),
            status: "pending",
            assignedStaffId: "staff_emp_1",
            source: rule.name,
            createdAt: now.toISOString(),
          });
        } else if (action.type === "add_customer_tag" && action.config.tag) {
          if (!customer.tags.includes(action.config.tag)) {
            customer.tags.push(action.config.tag);
          }
        }
      }

      db.executions.unshift({
        id: generateId("exec"),
        storeId: db.store.id,
        ruleId: rule.id,
        ruleName: rule.name,
        customerId: customer.id,
        customerName: customer.fullName,
        triggerEvent: job.triggerEvent,
        executedAt: now.toISOString(),
        result: "success",
        failureReason: null,
        retryCount: job.retryCount,
        idempotencyKey: job.idempotencyKey,
        simulated: sendRes.simulated,
      });

      saveDemoDb(db);
      emitRealtimeEvent("automation:executed", db.store.id, {
        ruleName: rule.name,
        customerId: customer.id,
        result: "success",
      });
      emitRealtimeEvent("dashboard:refresh", db.store.id, {});
      succeeded++;
    } else {
      job.retryCount += 1;
      job.lastError = sendRes.errorReason ?? "Unknown delivery error";
      job.lockedAt = null;
      if (sendRes.isPermanentFailure || job.retryCount >= job.maxRetries) {
        job.status = "dead_letter";
      } else {
        job.status = "failed";
        // Exponential backoff: 5m, 25m, 125m
        const backoffMs = Math.pow(5, job.retryCount) * 60 * 1000;
        job.scheduledFor = new Date(now.getTime() + backoffMs).toISOString();
      }

      db.executions.unshift({
        id: generateId("exec"),
        storeId: db.store.id,
        ruleId: rule.id,
        ruleName: rule.name,
        customerId: customer.id,
        customerName: customer.fullName,
        triggerEvent: job.triggerEvent,
        executedAt: now.toISOString(),
        result: "failed",
        failureReason: job.lastError,
        retryCount: job.retryCount,
        idempotencyKey: job.idempotencyKey,
        simulated: sendRes.simulated,
      });

      failed++;
    }
  }

  saveDemoDb(db);
  return { processed, succeeded, failed, skipped };
}

export function handleInboundWhatsAppMessage(params: {
  fromPhone: string;
  body: string;
  providerMessageId?: string;
  simulated?: boolean;
}) {
  const db = getDemoDb();
  const normalized = normalizePhone(params.fromPhone);
  const now = new Date().toISOString();
  const customer = db.customers.find(
    (c) => normalizePhone(c.whatsappPhone) === normalized
  );

  if (!customer) {
    return { matched: false, optOutTriggered: false };
  }

  let conv = db.conversations.find((c) => c.customerId === customer.id);
  if (!conv) {
    conv = {
      id: generateId("conv"),
      storeId: db.store.id,
      customerId: customer.id,
      customerName: customer.fullName,
      customerPhone: customer.whatsappPhone,
      assignedStaffId: "staff_owner_1",
      assignedStaffName: "Rajesh Patel",
      unreadCount: 0,
      lastMessageAt: now,
      lastMessagePreview: params.body.slice(0, 80),
      customerServiceWindowExpiresAt: new Date(
        Date.now() + 24 * 3600 * 1000
      ).toISOString(),
      internalNotes: "",
      status: "open",
    };
    db.conversations.unshift(conv);
  } else {
    conv.lastMessageAt = now;
    conv.lastMessagePreview = params.body.slice(0, 80);
    conv.unreadCount += 1;
    conv.status = "open";
    conv.customerServiceWindowExpiresAt = new Date(
      Date.now() + 24 * 3600 * 1000
    ).toISOString();
  }

  db.messages.push({
    id: generateId("msg"),
    storeId: db.store.id,
    conversationId: conv.id,
    customerId: customer.id,
    direction: "inbound",
    messageType: "text",
    body: params.body,
    status: "delivered",
    providerMessageId: params.providerMessageId ?? null,
    simulated: Boolean(params.simulated),
    sentAt: now,
  });

  const clean = params.body.trim().toLowerCase();
  const isStop =
    clean === "stop" ||
    clean === "unsubscribe" ||
    clean === "opt out" ||
    clean === "opt-out" ||
    clean.includes("stop promotional");

  if (isStop) {
    customer.marketingConsent = false;
    customer.updatedAt = now;
    if (!customer.tags.includes("Opted Out")) {
      customer.tags.push("Opted Out");
    }

    db.consents.unshift({
      id: generateId("consent"),
      storeId: db.store.id,
      customerId: customer.id,
      status: "opted_out",
      consentTimestamp: customer.consentTimestamp,
      consentSource: "whatsapp_reply_stop",
      consentWordingVersion: customer.consentWordingVersion,
      consentWordingText: db.store.consentWordingText,
      revokedAt: now,
      recordedByStaffId: null,
      createdAt: now,
    });

    const alreadySuppressed = db.suppressionList.some(
      (s) => s.phone === customer.whatsappPhone
    );
    if (!alreadySuppressed) {
      db.suppressionList.unshift({
        id: generateId("sup"),
        storeId: db.store.id,
        phone: customer.whatsappPhone,
        customerId: customer.id,
        reason: "stop_keyword",
        createdAt: now,
      });
    }

    db.notifications.unshift({
      id: generateId("notif"),
      storeId: db.store.id,
      title: "Customer Opted Out (STOP)",
      message: `${customer.fullName} replied "${params.body}" and was added to the suppression list.`,
      severity: "warning",
      isRead: false,
      link: `/customers/${customer.id}`,
      createdAt: now,
    });
  } else {
    db.notifications.unshift({
      id: generateId("notif"),
      storeId: db.store.id,
      title: "New Customer Reply",
      message: `${customer.fullName}: "${params.body.slice(0, 60)}"`,
      severity: "info",
      isRead: false,
      link: `/conversations/${conv.id}`,
      createdAt: now,
    });
  }

  saveDemoDb(db);
  emitRealtimeEvent("message:new", db.store.id, {
    conversationId: conv.id,
    customerId: customer.id,
    direction: "inbound",
    body: params.body,
  });
  emitRealtimeEvent("conversation:updated", db.store.id, {
    conversationId: conv.id,
  });
  emitRealtimeEvent("notification:new", db.store.id, {});
  emitRealtimeEvent("dashboard:refresh", db.store.id, {});
  return { matched: true, optOutTriggered: isStop, conversationId: conv.id };
}
