"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Download, Lock, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/states";
import { formatDateTimeIST } from "@/lib/utils";
import type { AuditLog } from "@/types/domain";

export default function SecuritySettingsPage() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json())
      .then((d) => setLogs(d.auditLogs ?? []))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link href="/settings">
            <Button variant="outline" size="sm">
              <ArrowLeft className="h-4 w-4" />
              Settings
            </Button>
          </Link>
          <div>
            <h1 className="text-xl font-bold text-[#0b1f3a]">
              Security, Audit Logs & Data Export
            </h1>
            <p className="text-xs text-slate-500">
              Row-Level Security, server-side RBAC, prescription protection, and DPDP data portability.
            </p>
          </div>
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            window.location.href = "/api/customers/export";
          }}
        >
          <Download className="h-4 w-4" />
          Export Customer CSV
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="p-4 space-y-1">
            <ShieldCheck className="h-5 w-5 text-emerald-600" />
            <p className="text-sm font-semibold">Tenant Isolation (RLS)</p>
            <p className="text-xs text-slate-500">
              All 26+ PostgreSQL tables enforce <code>store_id</code> Row Level Security.
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 space-y-1">
            <Lock className="h-5 w-5 text-[#1d63ed]" />
            <p className="text-sm font-semibold">Token & Key Protection</p>
            <p className="text-xs text-slate-500">
              Service role keys and Meta tokens never leave server-side API routes.
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 space-y-1">
            <ShieldCheck className="h-5 w-5 text-violet-600" />
            <p className="text-sm font-semibold">CSV Formula Guard</p>
            <p className="text-xs text-slate-500">
              All exported cells sanitize leading <code>= + - @</code> characters.
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent Security & Action Audit Log</CardTitle>
          <CardDescription>Immutable trail of staff & owner actions</CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <Skeleton className="h-48 w-full" />
          ) : (
            <div className="space-y-2 text-xs">
              {logs.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-col gap-1 rounded-lg border border-slate-100 bg-slate-50 p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge variant="default">{log.action}</Badge>
                      <span className="font-semibold text-[#0b1f3a]">
                        {log.actorName}
                      </span>
                    </div>
                    <p className="mt-1 text-slate-600">{log.details}</p>
                  </div>
                  <span className="text-slate-400">
                    {formatDateTimeIST(log.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
