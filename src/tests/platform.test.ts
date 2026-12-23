import { beforeEach, describe, expect, it } from "vitest";
import { resetDemoDb, getDemoDb } from "@/lib/db/demo-store";
import {
  checkRuleConditions,
  enqueueAutomationJobsForEvent,
  handleInboundWhatsAppMessage,
  processDueScheduledJobs,
} from "@/lib/automation/engine";
import { evaluateSegment } from "@/lib/segmentation/engine";
import { PERMISSIONS, encodeSessionToken, decodeSessionToken } from "@/lib/auth/session";
import { normalizePhone, sanitizeCsvCell } from "@/lib/utils";
import { MockWhatsAppProvider, verifyMetaWebhookSignature } from "@/lib/whatsapp/provider";
import { retrieveRagContext } from "@/lib/ai/rag";
import { generateRagWhatsAppReply } from "@/lib/ai/llm";
import { emitRealtimeEvent, subscribeRealtimeEvents } from "@/lib/realtime/events";
import crypto from "crypto";

describe("Amba Optician Platform Core Tests", () => {
  beforeEach(() => {
    resetDemoDb();
  });

  it("1. Normalizes customer phone numbers and prevents CSV formula injection", () => {
    expect(normalizePhone("9825011223")).toBe("+919825011223");
    expect(normalizePhone("+91 98250-11223")).toBe("+919825011223");
    expect(sanitizeCsvCell("=CMD|'/C calc'!A0")).toBe(`"'=CMD|'/C calc'!A0"`);
    expect(sanitizeCsvCell("+1234")).toBe(`"'+1234"`);
    expect(sanitizeCsvCell("Aarav Mehta")).toBe(`"Aarav Mehta"`);
  });

  it("2. Enforces marketing consent and suppression list for automation rules", () => {
    const db = getDemoDb();
    const birthdayRule = db.automationRules.find((r) => r.id === "rule_birthday")!;
    const noConsentCust = db.customers.find((c) => c.id === "cust_5")!;
    const optedInCust = db.customers.find((c) => c.id === "cust_1")!;

    const resNoConsent = checkRuleConditions(birthdayRule, noConsentCust, db);
    expect(resNoConsent.passed).toBe(false);

    const resOptedIn = checkRuleConditions(birthdayRule, optedInCust, db);
    expect(resOptedIn.passed).toBe(true);
  });

  it("3. Triggers automation jobs on purchase and prevents duplicate execution via idempotency keys", async () => {
    const first = await enqueueAutomationJobsForEvent({
      trigger: "purchase_recorded",
      customerId: "cust_1",
      eventKey: "pur_test_101",
      variables: {
        customer_name: "Aarav Mehta",
        product_name: "Titan Frame",
        invoice_number: "AMB-TEST-101",
      },
    });
    expect(first.queuedJobs.length).toBeGreaterThanOrEqual(1);

    // Second call with the exact same eventKey must be deduplicated
    const second = await enqueueAutomationJobsForEvent({
      trigger: "purchase_recorded",
      customerId: "cust_1",
      eventKey: "pur_test_101",
      variables: {
        customer_name: "Aarav Mehta",
        product_name: "Titan Frame",
        invoice_number: "AMB-TEST-101",
      },
    });
    expect(second.queuedJobs.length).toBe(0);
    expect(second.skippedCount).toBeGreaterThanOrEqual(1);
  });

  it("4. Processes scheduled jobs using MockWhatsAppProvider in Test Mode", async () => {
    const provider = new MockWhatsAppProvider();
    expect(provider.simulated).toBe(true);
    const sendRes = await provider.sendTemplate({
      to: "+919879111221",
      templateName: "amba_welcome_customer",
      languageCode: "en",
      variables: ["Aarav Mehta", "AMB-1001"],
      renderedBody: "Hello Aarav Mehta",
    });
    expect(sendRes.success).toBe(true);
    expect(sendRes.simulated).toBe(true);

    const result = await processDueScheduledJobs({ ignoreQuietHours: true });
    expect(result.processed).toBeGreaterThanOrEqual(1);
    expect(result.succeeded).toBeGreaterThanOrEqual(1);
  });

  it("5. Evaluates campaign eligibility with consent, suppression, and custom AND/OR segments", () => {
    const db = getDemoDb();
    const evalAll = evaluateSegment({
      customers: db.customers,
      purchases: db.purchases,
      preferences: db.preferences,
      suppressionList: db.suppressionList,
      segmentId: "all_customers",
      requireMarketingConsent: true,
    });

    // cust_5 (no consent) and cust_8 (opted out + suppressed) must be excluded
    const eligibleIds = evalAll.eligibleForMarketing.map((c) => c.id);
    expect(eligibleIds).not.toContain("cust_5");
    expect(eligibleIds).not.toContain("cust_8");
    expect(evalAll.excludedCount).toBeGreaterThanOrEqual(2);

    const customAnd = evaluateSegment({
      customers: db.customers,
      purchases: db.purchases,
      preferences: db.preferences,
      suppressionList: db.suppressionList,
      segmentId: "custom",
      customSegment: {
        id: "c1",
        name: "Spectacles English",
        logic: "AND",
        conditions: [
          { field: "purchasedCategory", operator: "equals", value: "spectacles" },
          { field: "preferredLanguage", operator: "equals", value: "English" },
        ],
      },
      requireMarketingConsent: true,
    });
    expect(customAnd.eligibleForMarketing.some((c) => c.id === "cust_1")).toBe(true);
  });

  it("6. Handles inbound STOP keyword immediately by revoking consent and adding to suppression list", () => {
    const res = handleInboundWhatsAppMessage({
      fromPhone: "+919879111221",
      body: "STOP",
      simulated: true,
    });
    expect(res.matched).toBe(true);
    expect(res.optOutTriggered).toBe(true);

    const db = getDemoDb();
    const cust = db.customers.find((c) => c.id === "cust_1")!;
    expect(cust.marketingConsent).toBe(false);
    expect(db.suppressionList.some((s) => s.phone === cust.whatsappPhone)).toBe(true);

    // Ensure subsequent marketing campaign excludes cust_1
    const evalRes = evaluateSegment({
      customers: db.customers,
      purchases: db.purchases,
      preferences: db.preferences,
      suppressionList: db.suppressionList,
      segmentId: "all_opted_in",
      requireMarketingConsent: true,
    });
    expect(evalRes.eligibleForMarketing.some((c) => c.id === "cust_1")).toBe(false);
  });

  it("7. Enforces Role-Based Permissions and Session Token Integrity", () => {
    expect(PERMISSIONS.approveCampaigns("owner")).toBe(true);
    expect(PERMISSIONS.approveCampaigns("manager")).toBe(false);
    expect(PERMISSIONS.approveCampaigns("staff")).toBe(false);

    expect(PERMISSIONS.manageWhatsApp("owner")).toBe(true);
    expect(PERMISSIONS.manageWhatsApp("manager")).toBe(false);

    expect(
      PERMISSIONS.viewPrescriptions({
        id: "s1",
        storeId: "st1",
        email: "staff@ambaoptician.in",
        fullName: "Karan",
        role: "staff",
        canViewPrescriptions: false,
      })
    ).toBe(false);

    const token = encodeSessionToken({
      id: "staff_owner_1",
      storeId: "st1",
      email: "owner@ambaoptician.in",
      fullName: "Rajesh Patel",
      role: "owner",
      canViewPrescriptions: true,
    });
    const decoded = decodeSessionToken(token);
    expect(decoded?.role).toBe("owner");
    expect(decodeSessionToken(`${token}tampered`)).toBeNull();
  });

  it("8. Verifies Meta Webhook HMAC-SHA256 signature", () => {
    const secret = "test_app_secret";
    const payload = JSON.stringify({ entry: [] });
    const sig =
      "sha256=" + crypto.createHmac("sha256", secret).update(payload).digest("hex");
    expect(verifyMetaWebhookSignature(payload, sig, secret)).toBe(true);
    expect(verifyMetaWebhookSignature(payload, "sha256=bad", secret)).toBe(false);
  });

  it("9. Ensures no OptiConnect branding remains in demo seed data", () => {
    const db = getDemoDb();
    const serialized = JSON.stringify(db).toLowerCase();
    expect(serialized).not.toContain("opticonnect");
    expect(db.store.name).toBe("Amba Optician");
  });

  it("10. Retrieves live RAG context and generates grounded WhatsApp reply", async () => {
    const db = getDemoDb();
    const chunks = retrieveRagContext(
      db,
      "What is my Ray-Ban or Titan purchase and store hours?",
      "cust_1",
      4
    );
    expect(chunks.length).toBeGreaterThan(0);
    expect(chunks.some((c) => c.source === "customer_profile" || c.source === "purchase_history")).toBe(true);

    const aiRes = await generateRagWhatsAppReply({
      storeName: db.store.name,
      customerName: "Aarav Mehta",
      preferredLanguage: "English",
      customerMessage: "What are your store hours?",
      chunks,
    });
    expect(aiRes.reply.length).toBeGreaterThan(10);
    expect(aiRes.retrievedSources.length).toBeGreaterThan(0);
  });

  it("11. Broadcasts real-time SSE events on WhatsApp message updates", () => {
    const received: string[] = [];
    const unsub = subscribeRealtimeEvents((ev) => {
      received.push(ev.type);
    });
    emitRealtimeEvent("message:new", "store_1", { text: "Hello" });
    unsub();
    expect(received).toContain("message:new");
  });
});
