"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { FlaskConical, MessageSquare, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { EmptyState, Skeleton } from "@/components/ui/states";
import { formatDateTimeIST } from "@/lib/utils";
import type { Conversation } from "@/types/domain";

export default function ConversationsPage() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [testMode, setTestMode] = useState(true);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/conversations")
      .then((r) => r.json())
      .then((d) => {
        setConversations(d.conversations ?? []);
        setTestMode(Boolean(d.testMode));
      })
      .finally(() => setLoading(false));
  }, []);

  const filtered = conversations.filter(
    (c) =>
      c.customerName.toLowerCase().includes(search.toLowerCase()) ||
      c.customerPhone.includes(search)
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#0b1f3a]">
            Customer Communication Centre
          </h1>
          <p className="text-sm text-slate-500">
            Unified WhatsApp inbox with 24-hour service window tracking and staff assignment.
          </p>
        </div>
        {testMode && (
          <Badge variant="warning" className="gap-1 self-start">
            <FlaskConical className="h-3.5 w-3.5" />
            Simulated Test Mode Active
          </Badge>
        )}
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search conversations by customer or phone..."
              className="pl-9"
            />
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <Skeleton className="h-48 w-full" />
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={MessageSquare}
              title="No conversations yet"
              description="Customer replies and automated WhatsApp messages will appear here."
            />
          ) : (
            <div className="divide-y divide-slate-100">
              {filtered.map((c) => (
                <Link
                  key={c.id}
                  href={`/conversations/${c.id}`}
                  className="flex items-center justify-between gap-4 py-3.5 px-2 rounded-lg hover:bg-slate-50 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-[#0b1f3a]">
                        {c.customerName}
                      </span>
                      <span className="font-mono text-xs text-slate-500">
                        {c.customerPhone}
                      </span>
                      {c.unreadCount > 0 && (
                        <Badge variant="default">{c.unreadCount} unread</Badge>
                      )}
                      {c.assignedStaffName && (
                        <Badge variant="neutral">
                          Assigned: {c.assignedStaffName}
                        </Badge>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-slate-600">
                      {c.lastMessagePreview}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-[11px] text-slate-400">
                      {formatDateTimeIST(c.lastMessageAt)}
                    </p>
                    <Badge
                      variant={c.status === "open" ? "success" : "neutral"}
                      className="mt-1"
                    >
                      {c.status}
                    </Badge>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
