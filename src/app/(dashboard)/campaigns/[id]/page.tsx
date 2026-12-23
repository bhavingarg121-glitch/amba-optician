"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, CheckCircle2, Send, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ErrorState, Skeleton } from "@/components/ui/states";
import { formatINR } from "@/lib/utils";
import type { Campaign, Customer } from "@/types/domain";

export default function CampaignDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<{
    campaign: Campaign;
    eligibleCustomers: Customer[];
    excludedReasons: Array<{ customerId: string; customerName: string; reason: string }>;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/campaigns/${id}`);
      if (!res.ok) throw new Error("Not found");
      setData(await res.json());
    } catch {
      toast.error("Campaign not found");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetch(`/api/campaigns/${id}`)
      .then((res) => {
        if (!res.ok) throw new Error("Not found");
        return res.json();
      })
      .then((json) => setData(json))
      .catch(() => toast.error("Campaign not found"))
      .finally(() => setLoading(false));
  }, [id]);

  const runAction = async (action: "approve" | "reject" | "send") => {
    setActing(true);
    try {
      const res = await fetch(`/api/campaigns/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const d = await res.json();
      if (!res.ok) {
        toast.error(d.error ?? "Action failed");
        return;
      }
      toast.success(`Campaign ${action} completed!`);
      load();
    } finally {
      setActing(false);
    }
  };

  if (loading) return <Skeleton className="h-96 w-full" />;
  if (!data) return <ErrorState description="Campaign not found" />;

  const { campaign, eligibleCustomers, excludedReasons } = data;
  const m = campaign.metrics;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Link href="/campaigns">
            <Button variant="outline" size="sm">
              <ArrowLeft className="h-4 w-4" />
              Campaigns
            </Button>
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-[#0b1f3a]">{campaign.name}</h1>
              <Badge variant={campaign.status === "completed" ? "success" : "warning"}>
                {campaign.status.replace(/_/g, " ")}
              </Badge>
            </div>
            <p className="text-xs text-slate-500">
              Segment: {campaign.segmentName} • Template: {campaign.templateName} • Est. Cost:{" "}
              {formatINR(campaign.estimatedCostInr)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {(campaign.status === "pending_approval" || campaign.status === "draft") && (
            <>
              <Button
                size="sm"
                variant="outline"
                disabled={acting}
                onClick={() => runAction("reject")}
              >
                <XCircle className="h-4 w-4 text-rose-600" />
                Reject
              </Button>
              <Button
                size="sm"
                disabled={acting}
                onClick={() => runAction("approve")}
              >
                <CheckCircle2 className="h-4 w-4" />
                Owner Approve
              </Button>
            </>
          )}
          {campaign.status === "approved" && (
            <Button
              size="sm"
              variant="navy"
              disabled={acting}
              onClick={() => runAction("send")}
            >
              <Send className="h-4 w-4" />
              {campaign.simulated ? "Send (Simulated Test Mode)" : "Send Campaign"}
            </Button>
          )}
        </div>
      </div>

      {/* Campaign Analytics */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[
          ["Total Targeted", m.totalTargeted],
          ["Eligible", m.eligibleRecipients],
          ["Excluded", m.excludedRecipients],
          ["Sent", m.sent],
          ["Delivered / Read", `${m.delivered} / ${m.read}`],
        ].map(([label, val]) => (
          <Card key={String(label)}>
            <CardContent className="p-4">
              <p className="text-xs text-slate-500">{label}</p>
              <p className="mt-1 text-xl font-bold text-[#0b1f3a]">{val}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Eligible Recipients ({eligibleCustomers.length})</CardTitle>
            <CardDescription>Verified marketing opt-in & not suppressed</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {eligibleCustomers.map((c) => (
              <div key={c.id} className="flex justify-between rounded-lg bg-slate-50 p-2.5">
                <span className="font-semibold">{c.fullName}</span>
                <span className="font-mono text-slate-600">{c.whatsappPhone}</span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Excluded Recipients ({excludedReasons.length})</CardTitle>
            <CardDescription>Protected by consent & suppression rules</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {excludedReasons.length === 0 ? (
              <p className="text-slate-500">No customers excluded.</p>
            ) : (
              excludedReasons.map((ex) => (
                <div key={ex.customerId} className="flex justify-between rounded-lg bg-rose-50/70 p-2.5">
                  <span className="font-semibold text-rose-900">{ex.customerName}</span>
                  <span className="text-rose-700">{ex.reason}</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
