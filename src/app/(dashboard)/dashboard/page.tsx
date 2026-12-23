"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  FlaskConical,
  Megaphone,
  MessageSquare,
  Send,
  ShoppingBag,
  Sparkles,
  UserPlus,
  Users,
  Workflow,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ErrorState, Skeleton } from "@/components/ui/states";
import { useRealtimeStream } from "@/lib/realtime/use-realtime";
import { formatDateIST, formatINR } from "@/lib/utils";

interface DashboardResponse {
  testMode: boolean;
  kpis: {
    totalCustomers: number;
    activeCustomers: number;
    newCustomersThisMonth: number;
    repeatCustomers: number;
    totalPurchases: number;
    upcomingReminders: number;
    pendingCampaigns: number;
    messagesSent: number;
    messagesDelivered: number;
    failedMessages: number;
    customersDueForFollowUp: number;
  };
  charts: {
    customerGrowth: Array<{ month: string; total: number; newCustomers: number }>;
    monthlyPurchases: Array<{ month: string; purchases: number; revenue: number }>;
    newVsReturning: Array<{ name: string; value: number }>;
    campaignPerformance: Array<{
      name: string;
      sent: number;
      delivered: number;
      read: number;
      replies: number;
    }>;
    engagementSeries: Array<{ month: string; outbound: number; replies: number }>;
    retentionTrends: Array<{ month: string; retentionRate: number }>;
  };
  sections: {
    todaysFollowUps: Array<{ id: string; customerId: string; customerName: string; title: string; dueDate: string }>;
    upcomingBirthdays: Array<{ id: string; fullName: string; dateOfBirth: string; whatsappPhone: string }>;
    upcomingLensReminders: Array<{ id: string; fullName: string; nextLensReminderDate: string; customerCode: string }>;
    recentlyRegistered: Array<{ id: string; fullName: string; registrationDate: string; status: string }>;
    recentPurchases: Array<{ id: string; customerId: string; customerName: string; invoiceNumber: string; totalAmount: number; purchaseDate: string }>;
    recentReplies: Array<{ id: string; conversationId: string; customerName: string; body: string; sentAt: string }>;
    failedAutomationJobs: Array<{ id: string; ruleName: string; customerName: string; lastError: string | null }>;
    campaignActivity: Array<{ id: string; name: string; status: string; metrics: { sent: number; eligibleRecipients: number } }>;
  };
}

const PIE_COLORS = ["#1d63ed", "#0b1f3a"];

export default function DashboardPage() {
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/dashboard");
      if (!res.ok) throw new Error("Failed to load dashboard metrics");
      setData(await res.json());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error loading dashboard");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetch("/api/dashboard")
      .then((res) => {
        if (!res.ok) throw new Error("Failed to load dashboard metrics");
        return res.json();
      })
      .then((json) => setData(json))
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Error loading dashboard")
      )
      .finally(() => setLoading(false));
  }, []);

  useRealtimeStream((type) => {
    if (
      type === "dashboard:refresh" ||
      type === "message:new" ||
      type === "automation:executed"
    ) {
      fetch("/api/dashboard")
        .then((r) => (r.ok ? r.json() : null))
        .then((json) => {
          if (json) setData(json);
        })
        .catch(() => {});
    }
  });

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-12 w-full" />
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4 xl:grid-cols-6">
          {Array.from({ length: 11 }).map((_, i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return <ErrorState description={error ?? "No data"} onRetry={load} />;
  }

  const { kpis, charts, sections } = data;

  const kpiCards = [
    { label: "Total Customers", value: kpis.totalCustomers, tone: "text-[#0b1f3a]" },
    { label: "Active Customers", value: kpis.activeCustomers, tone: "text-[#1d63ed]" },
    { label: "New This Month", value: kpis.newCustomersThisMonth, tone: "text-emerald-600" },
    { label: "Repeat Customers", value: kpis.repeatCustomers, tone: "text-indigo-600" },
    { label: "Total Purchases", value: kpis.totalPurchases, tone: "text-[#0b1f3a]" },
    { label: "Upcoming Reminders", value: kpis.upcomingReminders, tone: "text-amber-600" },
    { label: "Pending Campaigns", value: kpis.pendingCampaigns, tone: "text-violet-600" },
    { label: "Messages Sent", value: kpis.messagesSent, tone: "text-[#1d63ed]" },
    { label: "Messages Delivered", value: kpis.messagesDelivered, tone: "text-emerald-600" },
    { label: "Failed Messages", value: kpis.failedMessages, tone: "text-rose-600" },
    { label: "Due for Follow-up", value: kpis.customersDueForFollowUp, tone: "text-amber-700" },
  ];

  return (
    <div className="space-y-6">
      {/* Header & Quick Actions */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-[#0b1f3a]">
              Amba Optician Overview
            </h1>
            {data.testMode && (
              <Badge variant="warning" className="gap-1">
                <FlaskConical className="h-3 w-3" />
                WhatsApp Test Mode (Demo Data)
              </Badge>
            )}
          </div>
          <p className="mt-0.5 text-sm text-slate-500">
            Your Vision. Our Care. Always Connected. — Real-time retention & automation pulse.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link href="/customers/new">
            <Button size="sm">
              <UserPlus className="h-4 w-4" />
              Add Customer
            </Button>
          </Link>
          <Link href="/purchases/new">
            <Button size="sm" variant="navy">
              <ShoppingBag className="h-4 w-4" />
              Record Purchase
            </Button>
          </Link>
          <Link href="/campaigns/new">
            <Button size="sm" variant="outline">
              <Megaphone className="h-4 w-4" />
              Create Campaign
            </Button>
          </Link>
          <Link href="/reminders">
            <Button size="sm" variant="outline">
              <CalendarClock className="h-4 w-4" />
              Schedule Reminder
            </Button>
          </Link>
          <Link href="/automations">
            <Button size="sm" variant="ghost">
              <Workflow className="h-4 w-4" />
              View Automations
            </Button>
          </Link>
        </div>
      </div>

      {/* 11 KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
        {kpiCards.map((k) => (
          <Card key={k.label} className="hover:border-blue-200 transition-colors">
            <CardContent className="p-4">
              <p className="text-xs font-medium text-slate-500">{k.label}</p>
              <p className={`mt-1.5 text-2xl font-bold tracking-tight ${k.tone}`}>
                {k.value}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* 6 Charts */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>1. Customer Growth Over Time</CardTitle>
            <CardDescription>Total customer base and monthly additions</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={charts.customerGrowth}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" fontSize={12} />
                <YAxis fontSize={12} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="total"
                  stroke="#1d63ed"
                  fill="#dbeafe"
                  name="Total Customers"
                />
                <Area
                  type="monotone"
                  dataKey="newCustomers"
                  stroke="#0b1f3a"
                  fill="#cbd5e1"
                  name="New"
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>2. Monthly Purchases & Revenue (INR)</CardTitle>
            <CardDescription>Optical sales volume across recent months</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.monthlyPurchases}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" fontSize={12} />
                <YAxis fontSize={12} />
                <Tooltip />
                <Bar dataKey="revenue" fill="#1d63ed" radius={[4, 4, 0, 0]} name="Revenue (₹)" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>3. New vs Returning Customers</CardTitle>
            <CardDescription>Repeat purchase customer distribution</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={charts.newVsReturning}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={82}
                  paddingAngle={4}
                >
                  {charts.newVsReturning.map((_, index) => (
                    <Cell key={index} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>4. WhatsApp Campaign Performance</CardTitle>
            <CardDescription>Sent, delivered, read, and reply funnel</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.campaignPerformance}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" fontSize={11} />
                <YAxis fontSize={12} />
                <Tooltip />
                <Legend />
                <Bar dataKey="sent" fill="#1d63ed" name="Sent" />
                <Bar dataKey="read" fill="#10b981" name="Read" />
                <Bar dataKey="replies" fill="#0b1f3a" name="Replies" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>5. Customer Engagement</CardTitle>
            <CardDescription>Outbound messages vs customer replies</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={charts.engagementSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" fontSize={12} />
                <YAxis fontSize={12} />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="outbound" stroke="#1d63ed" strokeWidth={2} name="Outbound" />
                <Line type="monotone" dataKey="replies" stroke="#10b981" strokeWidth={2} name="Replies" />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>6. Customer Retention Trends (%)</CardTitle>
            <CardDescription>Post-purchase retention trajectory</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={charts.retentionTrends}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" fontSize={12} />
                <YAxis domain={[0, 100]} fontSize={12} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="retentionRate"
                  stroke="#10b981"
                  fill="#d1fae5"
                  name="Retention %"
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* 8 Operational Sections */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle>Today&apos;s Follow-ups</CardTitle>
            <Link href="/reminders" className="text-xs text-[#1d63ed] hover:underline">
              View all
            </Link>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {sections.todaysFollowUps.length === 0 ? (
              <p className="text-xs text-slate-500">All follow-ups cleared.</p>
            ) : (
              sections.todaysFollowUps.map((t) => (
                <div key={t.id} className="rounded-lg border border-slate-100 bg-slate-50 p-2.5">
                  <Link href={`/customers/${t.customerId}`} className="text-xs font-semibold text-[#0b1f3a] hover:underline">
                    {t.customerName}
                  </Link>
                  <p className="text-xs text-slate-600">{t.title}</p>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle>Upcoming Birthdays</CardTitle>
            <Sparkles className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent className="space-y-2.5">
            {sections.upcomingBirthdays.length === 0 ? (
              <p className="text-xs text-slate-500">No birthdays this month.</p>
            ) : (
              sections.upcomingBirthdays.map((c) => (
                <div key={c.id} className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 p-2.5">
                  <Link href={`/customers/${c.id}`} className="text-xs font-semibold text-[#0b1f3a] hover:underline">
                    {c.fullName}
                  </Link>
                  <Badge variant="default">{c.dateOfBirth}</Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle>Upcoming Lens Reminders</CardTitle>
            <CalendarClock className="h-4 w-4 text-[#1d63ed]" />
          </CardHeader>
          <CardContent className="space-y-2.5">
            {sections.upcomingLensReminders.length === 0 ? (
              <p className="text-xs text-slate-500">No lens reminders due soon.</p>
            ) : (
              sections.upcomingLensReminders.map((c) => (
                <div key={c.id} className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 p-2.5">
                  <div>
                    <Link href={`/customers/${c.id}`} className="text-xs font-semibold text-[#0b1f3a] hover:underline">
                      {c.fullName}
                    </Link>
                    <p className="text-[11px] text-slate-500">{c.customerCode}</p>
                  </div>
                  <Badge variant="warning">{formatDateIST(c.nextLensReminderDate)}</Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle>Recent Customer Replies</CardTitle>
            <MessageSquare className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent className="space-y-2.5">
            {sections.recentReplies.length === 0 ? (
              <p className="text-xs text-slate-500">No recent replies.</p>
            ) : (
              sections.recentReplies.map((r) => (
                <Link
                  key={r.id}
                  href={`/conversations/${r.conversationId}`}
                  className="block rounded-lg border border-slate-100 bg-slate-50 p-2.5 hover:border-blue-200"
                >
                  <p className="text-xs font-semibold text-[#0b1f3a]">{r.customerName}</p>
                  <p className="truncate text-xs text-slate-600">{r.body}</p>
                </Link>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle>Recently Registered</CardTitle>
            <Users className="h-4 w-4 text-slate-400" />
          </CardHeader>
          <CardContent className="space-y-2.5">
            {sections.recentlyRegistered.map((c) => (
              <div key={c.id} className="flex items-center justify-between text-xs">
                <Link href={`/customers/${c.id}`} className="font-medium text-[#0b1f3a] hover:underline">
                  {c.fullName}
                </Link>
                <span className="text-slate-500">{formatDateIST(c.registrationDate)}</span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle>Recent Purchases</CardTitle>
            <ShoppingBag className="h-4 w-4 text-slate-400" />
          </CardHeader>
          <CardContent className="space-y-2.5">
            {sections.recentPurchases.map((p) => (
              <div key={p.id} className="flex items-center justify-between text-xs">
                <div>
                  <Link href={`/customers/${p.customerId}`} className="font-medium text-[#0b1f3a] hover:underline">
                    {p.customerName}
                  </Link>
                  <p className="text-[11px] text-slate-500">{p.invoiceNumber}</p>
                </div>
                <span className="font-semibold text-[#0b1f3a]">{formatINR(p.totalAmount)}</span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle>Failed Automation Jobs</CardTitle>
            <AlertTriangle className="h-4 w-4 text-rose-500" />
          </CardHeader>
          <CardContent className="space-y-2">
            {sections.failedAutomationJobs.length === 0 ? (
              <div className="flex items-center gap-1.5 text-xs text-emerald-700">
                <CheckCircle2 className="h-4 w-4" />
                No failed jobs in queue
              </div>
            ) : (
              sections.failedAutomationJobs.map((j) => (
                <div key={j.id} className="rounded-lg bg-rose-50 p-2 text-xs text-rose-800">
                  <p className="font-semibold">{j.ruleName}</p>
                  <p>{j.customerName}: {j.lastError}</p>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle>Campaign Activity</CardTitle>
            <Send className="h-4 w-4 text-[#1d63ed]" />
          </CardHeader>
          <CardContent className="space-y-2.5">
            {sections.campaignActivity.map((c) => (
              <Link
                key={c.id}
                href={`/campaigns/${c.id}`}
                className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 p-2 text-xs hover:border-blue-200"
              >
                <span className="truncate font-medium text-[#0b1f3a] pr-2">{c.name}</span>
                <Badge variant={c.status === "completed" ? "success" : "warning"}>
                  {c.status.replace(/_/g, " ")}
                </Badge>
              </Link>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
