import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { getDemoDb } from "@/lib/db/demo-store";
import { daysBetween } from "@/lib/utils";

export async function GET() {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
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

  // Build 6-month chart series from actual store records + monthly baseline
  const months = ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const customerGrowth = months.map((month, idx) => ({
    month,
    total: Math.max(1, Math.round((activeCustomers.length * (idx + 2)) / 7)),
    newCustomers: idx === 5 ? newThisMonth : Math.max(1, (idx % 3) + 1),
  }));

  const monthlyPurchases = months.map((month, idx) => ({
    month,
    purchases:
      idx === 5
        ? db.purchases.length
        : Math.max(1, Math.round((db.purchases.length * (idx + 1)) / 4)),
    revenue:
      idx === 5
        ? db.purchases.reduce((acc, p) => acc + p.totalAmount, 0)
        : (idx + 2) * 4800,
  }));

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

  const engagementSeries = months.map((month, idx) => ({
    month,
    outbound: idx === 5 ? outboundMessages.length : idx + 3,
    replies: idx === 5 ? recentReplies.length : (idx % 2) + 1,
  }));

  const retentionTrends = months.map((month, idx) => ({
    month,
    retentionRate: Math.min(
      95,
      62 + idx * 4 + (repeatCustomers > 0 ? 5 : 0)
    ),
  }));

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
