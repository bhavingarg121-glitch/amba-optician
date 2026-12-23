"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Bell, CheckCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/states";
import { formatDateTimeIST } from "@/lib/utils";
import type { AppNotification } from "@/types/domain";

export default function NotificationsPage() {
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/notifications");
      const d = await res.json();
      setItems(d.notifications ?? []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetch("/api/notifications")
      .then((r) => r.json())
      .then((d) => setItems(d.notifications ?? []))
      .finally(() => setLoading(false));
  }, []);

  const markAll = async () => {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAll: true }),
    });
    toast.success("All notifications marked as read");
    load();
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#0b1f3a]">Notifications</h1>
          <p className="text-sm text-slate-500">
            Campaign approvals, customer replies, opt-out alerts, and system health.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={markAll}>
          <CheckCheck className="h-4 w-4" />
          Mark All Read
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Activity Feed</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {loading ? (
            <Skeleton className="h-40 w-full" />
          ) : items.length === 0 ? (
            <EmptyState
              icon={Bell}
              title="All caught up"
              description="No notifications right now."
            />
          ) : (
            items.map((n) => (
              <div
                key={n.id}
                className={`flex items-center justify-between rounded-xl border p-4 ${
                  n.isRead
                    ? "border-slate-100 bg-white"
                    : "border-blue-200 bg-blue-50/40"
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-[#0b1f3a]">
                      {n.title}
                    </span>
                    <Badge
                      variant={
                        n.severity === "warning"
                          ? "warning"
                          : n.severity === "error"
                          ? "danger"
                          : "default"
                      }
                    >
                      {n.severity}
                    </Badge>
                    {!n.isRead && <Badge variant="navy">Unread</Badge>}
                  </div>
                  <p className="text-xs text-slate-600">{n.message}</p>
                  <p className="text-[11px] text-slate-400">
                    {formatDateTimeIST(n.createdAt)}
                  </p>
                </div>
                {n.link && (
                  <Link href={n.link}>
                    <Button size="sm" variant="outline">
                      View
                    </Button>
                  </Link>
                )}
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
