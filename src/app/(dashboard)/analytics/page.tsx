"use client";

import React, { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/states";
import { formatINR } from "@/lib/utils";

export default function AnalyticsPage() {
  const [data, setData] = useState<{
    kpis: Record<string, number>;
    charts: {
      monthlyPurchases: Array<{ month: string; purchases: number; revenue: number }>;
      retentionTrends: Array<{ month: string; retentionRate: number }>;
      campaignPerformance: Array<{
        name: string;
        sent: number;
        delivered: number;
        read: number;
        replies: number;
      }>;
    };
  } | null>(null);

  useEffect(() => {
    fetch("/api/dashboard")
      .then((r) => r.json())
      .then((d) => setData(d))
      .catch(() => {});
  }, []);

  if (!data) return <Skeleton className="h-96 w-full" />;

  const totalRev = data.charts.monthlyPurchases.reduce(
    (sum, m) => sum + m.revenue,
    0
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0b1f3a]">
          Retention & Campaign Analytics
        </h1>
        <p className="text-sm text-slate-500">
          Deep insights into repeat purchases, WhatsApp engagement, and customer lifetime value.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">6-Month Revenue</p>
            <p className="mt-1 text-2xl font-bold text-[#0b1f3a]">
              {formatINR(totalRev)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Repeat Rate</p>
            <p className="mt-1 text-2xl font-bold text-emerald-600">
              {data.kpis.totalCustomers
                ? Math.round(
                    (data.kpis.repeatCustomers / data.kpis.totalCustomers) * 100
                  )
                : 0}
              %
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Messages Sent</p>
            <p className="mt-1 text-2xl font-bold text-[#1d63ed]">
              {data.kpis.messagesSent}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Inactive Customers</p>
            <p className="mt-1 text-2xl font-bold text-amber-600">
              {data.kpis.inactiveCount ?? 0}
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Revenue & Purchase Volume</CardTitle>
            <CardDescription>Monthly optical sales trend</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.charts.monthlyPurchases}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" fontSize={12} />
                <YAxis fontSize={12} />
                <Tooltip />
                <Bar dataKey="revenue" fill="#1d63ed" name="Revenue (₹)" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Retention Rate Trajectory</CardTitle>
            <CardDescription>Percentage of customers returning for repeat orders</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.charts.retentionTrends}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" fontSize={12} />
                <YAxis domain={[0, 100]} fontSize={12} />
                <Tooltip />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="retentionRate"
                  stroke="#10b981"
                  strokeWidth={2.5}
                  name="Retention %"
                />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
