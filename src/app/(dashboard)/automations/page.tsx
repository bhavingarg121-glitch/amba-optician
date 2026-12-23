"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  Pause,
  Play,
  Plus,
  RefreshCw,
  Workflow,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/states";
import { formatDateTimeIST } from "@/lib/utils";
import type {
  AutomationExecution,
  AutomationRule,
  ScheduledJob,
} from "@/types/domain";

export default function AutomationsPage() {
  const [rules, setRules] = useState<AutomationRule[]>([]);
  const [jobs, setJobs] = useState<ScheduledJob[]>([]);
  const [executions, setExecutions] = useState<AutomationExecution[]>([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/automations");
      if (!res.ok) throw new Error("Failed to load automations");
      const data = await res.json();
      setRules(data.rules);
      setJobs(data.scheduledJobs);
      setExecutions(data.executions);
    } catch {
      toast.error("Failed to load automations");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetch("/api/automations")
      .then((res) => {
        if (!res.ok) throw new Error("Failed to load automations");
        return res.json();
      })
      .then((data) => {
        setRules(data.rules);
        setJobs(data.scheduledJobs);
        setExecutions(data.executions);
      })
      .catch(() => toast.error("Failed to load automations"))
      .finally(() => setLoading(false));
  }, []);

  const toggleRule = async (rule: AutomationRule) => {
    const res = await fetch(`/api/automations/${rule.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !rule.isActive }),
    });
    if (!res.ok) {
      const d = await res.json();
      toast.error(d.error ?? "Permission denied");
      return;
    }
    toast.success(rule.isActive ? "Automation paused" : "Automation resumed");
    load();
  };

  const runDueJobs = async (jobId?: string) => {
    setProcessing(true);
    try {
      const res = await fetch("/api/automations/jobs/process", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId, ignoreQuietHours: true }),
      });
      const data = await res.json();
      toast.success(
        `Processed ${data.processed} job(s): ${data.succeeded} succeeded, ${data.skipped} skipped, ${data.failed} failed`
      );
      load();
    } finally {
      setProcessing(false);
    }
  };

  if (loading) return <Skeleton className="h-96 w-full" />;

  const activeCount = rules.filter((r) => r.isActive).length;
  const pausedCount = rules.length - activeCount;
  const successCount = executions.filter((e) => e.result === "success").length;
  const failedCount = executions.filter((e) => e.result === "failed").length;
  const pendingJobs = jobs.filter((j) => j.status === "pending");

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#0b1f3a]">
            Automation Engine & Monitoring
          </h1>
          <p className="text-sm text-slate-500">
            Database-persisted retention workflows, scheduled jobs, idempotency, and retry logs.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => runDueJobs()}
            disabled={processing}
          >
            <RefreshCw className={`h-4 w-4 ${processing ? "animate-spin" : ""}`} />
            Process Due Jobs
          </Button>
          <Link href="/automations/new">
            <Button size="sm">
              <Plus className="h-4 w-4" />
              New Automation Rule
            </Button>
          </Link>
        </div>
      </div>

      {/* Monitoring Summary */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Active Rules</p>
            <p className="mt-1 text-2xl font-bold text-emerald-600">{activeCount}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Paused Rules</p>
            <p className="mt-1 text-2xl font-bold text-slate-600">{pausedCount}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Upcoming Jobs</p>
            <p className="mt-1 text-2xl font-bold text-[#1d63ed]">{pendingJobs.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Successful Executions</p>
            <p className="mt-1 text-2xl font-bold text-emerald-600">{successCount}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Failed Executions</p>
            <p className="mt-1 text-2xl font-bold text-rose-600">{failedCount}</p>
          </CardContent>
        </Card>
      </div>

      {/* Automation Rules */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Workflow className="h-4 w-4 text-[#1d63ed]" />
            Automation Rules
          </CardTitle>
          <CardDescription>
            Event-driven and scheduled workflows powering Amba Optician retention
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {rules.map((rule) => (
            <div
              key={rule.id}
              className="flex flex-col gap-3 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/automations/${rule.id}`}
                    className="font-semibold text-[#0b1f3a] hover:text-[#1d63ed] hover:underline"
                  >
                    {rule.name}
                  </Link>
                  <Badge variant={rule.isActive ? "success" : "neutral"}>
                    {rule.isActive ? "Active" : "Paused"}
                  </Badge>
                  {rule.requiresApproval && (
                    <Badge variant="warning">Owner Approval Required</Badge>
                  )}
                </div>
                <p className="text-xs text-slate-600">{rule.description}</p>
                <p className="text-[11px] text-slate-500">
                  Trigger: <code>{rule.trigger}</code> • Delay: {rule.delayHours}h • Template:{" "}
                  <code>{rule.templateName}</code> • Runs: {rule.executionCount}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => toggleRule(rule)}
                >
                  {rule.isActive ? (
                    <>
                      <Pause className="h-3.5 w-3.5" /> Pause
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5" /> Resume
                    </>
                  )}
                </Button>
                <Link href={`/automations/${rule.id}`}>
                  <Button size="sm" variant="ghost">
                    Logs
                  </Button>
                </Link>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Persistent Scheduled Jobs & Execution Logs */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Scheduled Jobs Queue</CardTitle>
            <CardDescription>Persisted in database with idempotency keys</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {jobs.length === 0 ? (
              <p className="text-xs text-slate-500">No jobs in queue.</p>
            ) : (
              jobs.slice(0, 10).map((j) => (
                <div
                  key={j.id}
                  className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 p-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-[#0b1f3a]">{j.ruleName}</p>
                    <p className="text-slate-600">
                      {j.customerName} • Scheduled {formatDateTimeIST(j.scheduledFor)}
                    </p>
                    {j.lastError && (
                      <p className="text-rose-600">Error: {j.lastError}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge
                      variant={
                        j.status === "completed"
                          ? "success"
                          : j.status === "failed" || j.status === "dead_letter"
                          ? "danger"
                          : "default"
                      }
                    >
                      {j.status}
                    </Badge>
                    {(j.status === "pending" || j.status === "failed") && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => runDueJobs(j.id)}
                      >
                        Run
                      </Button>
                    )}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent Execution Logs</CardTitle>
            <CardDescription>Audit history of every automation attempt</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {executions.slice(0, 10).map((ex) => (
              <div
                key={ex.id}
                className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 p-3 text-xs"
              >
                <div>
                  <p className="font-semibold text-[#0b1f3a]">{ex.ruleName}</p>
                  <p className="text-slate-600">
                    {ex.customerName} • {formatDateTimeIST(ex.executedAt)}
                    {ex.simulated && " • Simulated"}
                  </p>
                  {ex.failureReason && (
                    <p className="text-slate-500">{ex.failureReason}</p>
                  )}
                </div>
                <Badge
                  variant={
                    ex.result === "success"
                      ? "success"
                      : ex.result === "failed"
                      ? "danger"
                      : "warning"
                  }
                >
                  {ex.result}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
