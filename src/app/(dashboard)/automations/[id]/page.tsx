"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ErrorState, Skeleton } from "@/components/ui/states";
import { formatDateTimeIST } from "@/lib/utils";
import type {
  AutomationExecution,
  AutomationRule,
  ScheduledJob,
} from "@/types/domain";

export default function AutomationDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<{
    rule: AutomationRule;
    executions: AutomationExecution[];
    jobs: ScheduledJob[];
  } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/automations/${id}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setData(d))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <Skeleton className="h-64 w-full" />;
  if (!data) return <ErrorState description="Automation rule not found" />;

  const { rule, executions, jobs } = data;

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <Link href="/automations">
          <Button variant="outline" size="sm">
            <ArrowLeft className="h-4 w-4" />
            Automations
          </Button>
        </Link>
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-[#0b1f3a]">{rule.name}</h1>
            <Badge variant={rule.isActive ? "success" : "neutral"}>
              {rule.isActive ? "Active" : "Paused"}
            </Badge>
          </div>
          <p className="text-xs text-slate-500">{rule.description}</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Scheduled Jobs ({jobs.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {jobs.length === 0 ? (
              <p className="text-slate-500">No queued jobs for this rule.</p>
            ) : (
              jobs.map((j) => (
                <div key={j.id} className="flex justify-between rounded-lg bg-slate-50 p-3">
                  <div>
                    <p className="font-semibold">{j.customerName}</p>
                    <p className="text-slate-500">
                      Key: <code>{j.idempotencyKey}</code>
                    </p>
                  </div>
                  <Badge>{j.status}</Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Execution History ({executions.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {executions.length === 0 ? (
              <p className="text-slate-500">No executions recorded yet.</p>
            ) : (
              executions.map((ex) => (
                <div key={ex.id} className="flex justify-between rounded-lg bg-slate-50 p-3">
                  <div>
                    <p className="font-semibold">{ex.customerName}</p>
                    <p className="text-slate-500">{formatDateTimeIST(ex.executedAt)}</p>
                    {ex.failureReason && <p className="text-rose-600">{ex.failureReason}</p>}
                  </div>
                  <Badge variant={ex.result === "success" ? "success" : "warning"}>
                    {ex.result}
                  </Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
