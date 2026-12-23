import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { getDemoDb } from "@/lib/db/demo-store";
import { getDashboardStatsFromDb } from "@/lib/db/supabase-ops";
import { isProductionEnv, isSupabaseConfigured } from "@/lib/env";
import { daysBetween } from "@/lib/utils";

export async function GET() {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (isSupabaseConfigured()) {
    try {
      return NextResponse.json(await getDashboardStatsFromDb(session.storeId));
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Database query failed" },
        { status: 500 }
      );
    }
  }

  if (isProductionEnv()) {
    return NextResponse.json(
      { error: "Database is not configured for production" },
      { status: 503 }
    );
  }

  const db = getDemoDb();
  const now = new Date();
  const activeCustomers = db.customers.filter((c) => c.status !== "archived");

  const newThisMonth = activeCustomers.filter((c) => {
    const d = new Date(c.registrationDate);
    return (
      d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()
    );
  }).length;

  const repeatCustomers = activeCustomers.filter(
    (c) => c.totalPurchases >= 2
  ).length;

  const upcomingReminders = activeCustomers.filter((c) => {
    if (!c.nextLensReminderDate) return false;
    const diff =
      (new Date(c.nextLensReminderDate).getTime() - now.getTime()) / 86400000;
    return diff >= -7 && diff <= 30;
  });

  const pendingCampaigns = db.campaigns.filter(
    (c) => c.status === "pending_approval" || c.status === "scheduled"
  );

  const outboundMessages = db.messages.filter((m) => m.direction === "outbound");
  const messagesSent = outboundMessages.filter(
    (m) => m.status === "sent" || m.status === "delivered" || m.status === "read"
  ).length;
  const messagesDelivered = outboundMessages.filter(
    (m) => m.status === "delivered" || m.status === "read"
  ).length;
  const failedMessages = outboundMessages.filter(
    (m) => m.status === "failed"
  ).length;

  const dueForFollowUp = db.tasks.filter((t) => t.status === "pending");

  const upcomingBirthdays = activeCustomers.filter((c) => {
    if (!c.dateOfBirth) return false;
    const month = Number(c.dateOfBirth.split("-")[1]);
    return month === now.getMonth() + 1;
  });

  const recentReplies = db.messages
    .filter((m) => m.direction === "inbound")
    .slice(-5)
    .reverse()
    .map((m) => {
      const cust = db.customers.find((c) => c.id === m.customerId);
      return {
        ...m,
        customerName: cust?.fullName ?? "Customer",
      };
    });

  const failedJobs = db.scheduledJobs.filter(
    (j) => j.status === "failed" || j.status === "dead_letter"
  );

  // Build last 6 calendar months strictly from actual store records (no synthetic baselines)
  const monthBuckets = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1);
    return {
      year: d.getFullYear(),
      monthIdx: d.getMonth(),
      month: d.toLocaleString("en-IN", { month: "short" }),
      endOfMonth: new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999),
    };
  });

  const customerGrowth = monthBuckets.map((b) => ({
    month: b.month,
    total: activeCustomers.filter(
      (c) => new Date(c.registrationDate) <= b.endOfMonth
    ).length,
    newCustomers: activeCustomers.filter((c) => {
      const d = new Date(c.registrationDate);
      return d.getFullYear() === b.year && d.getMonth() === b.monthIdx;
    }).length,
  }));

  const monthlyPurchases = monthBuckets.map((b) => {
    const inMonth = db.purchases.filter((p) => {
      const d = new Date(p.purchaseDate);
      return d.getFullYear() === b.year && d.getMonth() === b.monthIdx;
    });
    return {
      month: b.month,
      purchases: inMonth.length,
      revenue: inMonth.reduce((acc, p) => acc + p.totalAmount, 0),
    };
  });

  const newVsReturning = [
    { name: "New Customers", value: activeCustomers.filter((c) => c.totalPurchases <= 1).length },
    { name: "Returning Customers", value: repeatCustomers },
  ];

  const campaignPerformance = db.campaigns.map((c) => ({
    name: c.name.slice(0, 18),
    sent: c.metrics.sent,
    delivered: c.metrics.delivered,
    read: c.metrics.read,
    replies: c.metrics.replies,
  }));

  const engagementSeries = monthBuckets.map((b) => ({
    month: b.month,
    outbound: db.messages.filter((m) => {
      const d = new Date(m.sentAt);
      return (
        m.direction === "outbound" &&
        d.getFullYear() === b.year &&
        d.getMonth() === b.monthIdx
      );
    }).length,
    replies: db.messages.filter((m) => {
      const d = new Date(m.sentAt);
      return (
        m.direction === "inbound" &&
        d.getFullYear() === b.year &&
        d.getMonth() === b.monthIdx
      );
    }).length,
  }));

  const retentionTrends = monthBuckets.map((b) => {
    const registeredByMonth = activeCustomers.filter(
      (c) => new Date(c.registrationDate) <= b.endOfMonth
    );
    const repeatByMonth = registeredByMonth.filter((c) => c.totalPurchases >= 2);
    const rate =
      registeredByMonth.length > 0
        ? Math.round((repeatByMonth.length / registeredByMonth.length) * 100)
        : 0;
    return {
      month: b.month,
      retentionRate: rate,
    };
  });

  const inactiveCount = activeCustomers.filter(
    (c) =>
      c.lastPurchaseDate &&
      daysBetween(c.lastPurchaseDate, now) >= db.store.inactivityThresholdDays
  ).length;

  return NextResponse.json({
    testMode: db.store.whatsappConfig.testMode,
    kpis: {
      totalCustomers: activeCustomers.length,
      activeCustomers: activeCustomers.filter((c) => c.status !== "inactive")
        .length,
      newCustomersThisMonth: newThisMonth,
      repeatCustomers,
      totalPurchases: db.purchases.length,
      upcomingReminders: upcomingReminders.length,
      pendingCampaigns: pendingCampaigns.length,
      messagesSent,
      messagesDelivered,
      failedMessages,
      customersDueForFollowUp: dueForFollowUp.length,
      inactiveCount,
    },
    charts: {
      customerGrowth,
      monthlyPurchases,
      newVsReturning,
      campaignPerformance,
      engagementSeries,
      retentionTrends,
    },
    sections: {
      todaysFollowUps: dueForFollowUp.slice(0, 5),
      upcomingBirthdays: upcomingBirthdays.slice(0, 5),
      upcomingLensReminders: upcomingReminders.slice(0, 5),
      recentlyRegistered: [...activeCustomers]
        .sort(
          (a, b) =>
            new Date(b.registrationDate).getTime() -
            new Date(a.registrationDate).getTime()
        )
        .slice(0, 5),
      recentPurchases: [...db.purchases]
        .sort(
          (a, b) =>
            new Date(b.purchaseDate).getTime() -
            new Date(a.purchaseDate).getTime()
        )
        .slice(0, 5)
        .map((p) => ({
          ...p,
          customerName:
            db.customers.find((c) => c.id === p.customerId)?.fullName ??
            "Unknown",
        })),
      recentReplies,
      failedAutomationJobs: failedJobs.slice(0, 5),
      campaignActivity: db.campaigns.slice(0, 5),
    },
  });
}
