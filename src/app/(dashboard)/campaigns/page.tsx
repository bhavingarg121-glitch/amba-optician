"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Copy, Megaphone, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/states";
import { formatDateTimeIST, formatINR } from "@/lib/utils";
import type { Campaign } from "@/types/domain";

export default function CampaignsPage() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/campaigns");
      const d = await res.json();
      setCampaigns(d.campaigns ?? []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetch("/api/campaigns")
      .then((r) => r.json())
      .then((d) => setCampaigns(d.campaigns ?? []))
      .finally(() => setLoading(false));
  }, []);

  const duplicate = async (id: string) => {
    const res = await fetch(`/api/campaigns/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "duplicate" }),
    });
    if (res.ok) {
      toast.success("Campaign duplicated as draft");
      load();
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#0b1f3a]">Campaigns</h1>
          <p className="text-sm text-slate-500">
            Targeted, consent-verified WhatsApp campaigns with mandatory Owner approval.
          </p>
        </div>
        <Link href="/campaigns/new">
          <Button size="sm">
            <Plus className="h-4 w-4" />
            New Campaign
          </Button>
        </Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Campaign History & Approvals</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <Skeleton className="h-48 w-full" />
          ) : campaigns.length === 0 ? (
            <EmptyState
              icon={Megaphone}
              title="No campaigns yet"
              description="Create a targeted WhatsApp campaign for festivals, new arrivals, or inactive customers."
              action={
                <Link href="/campaigns/new">
                  <Button size="sm">Create Campaign</Button>
                </Link>
              }
            />
          ) : (
            <div className="space-y-3">
              {campaigns.map((c) => (
                <div
                  key={c.id}
                  className="flex flex-col gap-3 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/campaigns/${c.id}`}
                        className="font-semibold text-[#0b1f3a] hover:text-[#1d63ed] hover:underline"
                      >
                        {c.name}
                      </Link>
                      <Badge
                        variant={
                          c.status === "completed" || c.status === "approved"
                            ? "success"
                            : c.status === "pending_approval"
                            ? "warning"
                            : c.status === "rejected"
                            ? "danger"
                            : "neutral"
                        }
                      >
                        {c.status.replace(/_/g, " ")}
                      </Badge>
                      {c.simulated && <Badge variant="neutral">Simulated</Badge>}
                    </div>
                    <p className="text-xs text-slate-600">
                      Segment: <strong>{c.segmentName}</strong> • Template:{" "}
                      <code>{c.templateName}</code> • Eligible:{" "}
                      {c.metrics.eligibleRecipients}/{c.metrics.totalTargeted} • Est. Cost:{" "}
                      {formatINR(c.estimatedCostInr)}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Created {formatDateTimeIST(c.createdAt)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => duplicate(c.id)}
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Duplicate
                    </Button>
                    <Link href={`/campaigns/${c.id}`}>
                      <Button size="sm">Open</Button>
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
