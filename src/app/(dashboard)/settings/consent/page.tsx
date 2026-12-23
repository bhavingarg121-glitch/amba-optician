"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/states";
import { formatDateTimeIST } from "@/lib/utils";
import type { Store, SuppressionEntry } from "@/types/domain";

export default function ConsentSettingsPage() {
  const [store, setStore] = useState<Store | null>(null);
  const [suppression, setSuppression] = useState<SuppressionEntry[]>([]);

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json())
      .then((d) => {
        setStore(d.store ?? null);
        setSuppression(d.suppressionList ?? []);
      });
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!store) return;
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ store }),
    });
    if (!res.ok) {
      const d = await res.json();
      toast.error(d.error ?? "Permission denied");
      return;
    }
    toast.success("Consent settings updated");
  };

  if (!store) return <Skeleton className="h-96 w-full" />;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center gap-3">
        <Link href="/settings">
          <Button variant="outline" size="sm">
            <ArrowLeft className="h-4 w-4" />
            Settings
          </Button>
        </Link>
        <div>
          <h1 className="text-xl font-bold text-[#0b1f3a]">
            Customer Consent & DPDP Compliance
          </h1>
          <p className="text-xs text-slate-500">
            Configure explicit opt-in wording, version tracking, and suppression list.
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#1d63ed]" />
            Consent Wording & Versioning
          </CardTitle>
          <CardDescription>
            Consent checkbox is always unchecked by default during customer registration.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={save} className="space-y-4">
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700">
                Consent Version Tag
              </label>
              <Input
                value={store.consentWordingVersion}
                onChange={(e) =>
                  setStore({ ...store, consentWordingVersion: e.target.value })
                }
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700">
                Consent Wording Displayed to Staff / Customers
              </label>
              <Textarea
                rows={3}
                value={store.consentWordingText}
                onChange={(e) =>
                  setStore({ ...store, consentWordingText: e.target.value })
                }
              />
            </div>
            <Button type="submit">Save Consent Wording</Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Suppression List ({suppression.length})</CardTitle>
          <CardDescription>
            Numbers that replied STOP or opted out — automatically blocked from promotional messages
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-xs">
          {suppression.map((s) => (
            <div
              key={s.id}
              className="flex items-center justify-between rounded-lg bg-rose-50/60 p-3"
            >
              <span className="font-mono font-semibold text-[#0b1f3a]">
                {s.phone}
              </span>
              <div className="flex items-center gap-2">
                <Badge variant="danger">{s.reason}</Badge>
                <span className="text-slate-500">{formatDateTimeIST(s.createdAt)}</span>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
