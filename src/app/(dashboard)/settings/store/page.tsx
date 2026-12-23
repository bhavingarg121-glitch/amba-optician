"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/states";
import type { Store } from "@/types/domain";

export default function StoreSettingsPage() {
  const [store, setStore] = useState<Store | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json())
      .then((d) => setStore(d.store ?? null));
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!store) return;
    setSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ store }),
      });
      if (!res.ok) {
        const d = await res.json();
        toast.error(d.error ?? "Only Store Owner can update store settings");
        return;
      }
      toast.success("Store settings updated");
    } finally {
      setSaving(false);
    }
  };

  if (!store) return <Skeleton className="h-96 w-full" />;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex items-center gap-3">
        <Link href="/settings">
          <Button variant="outline" size="sm">
            <ArrowLeft className="h-4 w-4" />
            Settings
          </Button>
        </Link>
        <div>
          <h1 className="text-xl font-bold text-[#0b1f3a]">
            Store Profile & Automation Timing
          </h1>
          <p className="text-xs text-slate-500">
            Timezone: {store.timezone} • Configure business hours, quiet hours, and reminder defaults.
          </p>
        </div>
      </div>

      <form onSubmit={save} className="space-y-5">
        <Card>
          <CardHeader>
            <CardTitle>Business Information</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700">Store Name</label>
              <Input
                value={store.name}
                onChange={(e) => setStore({ ...store, name: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700">Phone</label>
              <Input
                value={store.phone}
                onChange={(e) => setStore({ ...store, phone: e.target.value })}
              />
            </div>
            <div className="sm:col-span-2 space-y-1">
              <label className="text-xs font-medium text-slate-700">Address</label>
              <Input
                value={store.address}
                onChange={(e) => setStore({ ...store, address: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700">Opening Hours</label>
              <Input
                value={store.openingHours}
                onChange={(e) =>
                  setStore({ ...store, openingHours: e.target.value })
                }
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700">Default Language</label>
              <Select
                value={store.defaultLanguage}
                onChange={(e) =>
                  setStore({ ...store, defaultLanguage: e.target.value })
                }
              >
                <option value="English">English</option>
                <option value="Hindi">Hindi</option>
                <option value="Gujarati">Gujarati</option>
              </Select>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Automation Guardrails & Quiet Hours</CardTitle>
            <CardDescription>
              Prevent sending automated WhatsApp messages late at night or too frequently
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700">
                Quiet Hours Start (IST)
              </label>
              <Input
                type="time"
                value={store.quietHoursStart}
                onChange={(e) =>
                  setStore({ ...store, quietHoursStart: e.target.value })
                }
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700">
                Quiet Hours End (IST)
              </label>
              <Input
                type="time"
                value={store.quietHoursEnd}
                onChange={(e) =>
                  setStore({ ...store, quietHoursEnd: e.target.value })
                }
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700">
                Max Messages / Customer / Week
              </label>
              <Input
                type="number"
                min={1}
                max={14}
                value={store.maxMessagesPerCustomerPerWeek}
                onChange={(e) =>
                  setStore({
                    ...store,
                    maxMessagesPerCustomerPerWeek: Number(e.target.value) || 3,
                  })
                }
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700">
                Default Lens Replacement Reminder (Days)
              </label>
              <Input
                type="number"
                min={30}
                max={730}
                value={store.defaultLensReplacementDays}
                onChange={(e) =>
                  setStore({
                    ...store,
                    defaultLensReplacementDays: Number(e.target.value) || 180,
                  })
                }
              />
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-end">
          <Button type="submit" disabled={saving}>
            {saving ? "Saving..." : "Save Store Settings"}
          </Button>
        </div>
      </form>
    </div>
  );
}
