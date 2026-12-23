"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  FlaskConical,
  RefreshCw,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { ConfirmDialog, Skeleton } from "@/components/ui/states";
import type { Store } from "@/types/domain";

export default function WhatsAppSettingsPage() {
  const [store, setStore] = useState<Store | null>(null);
  const [wabaId, setWabaId] = useState("");
  const [phoneNumberId, setPhoneNumberId] = useState("");
  const [businessPhone, setBusinessPhone] = useState("");
  const [testMode, setTestMode] = useState(true);
  const [coexistence, setCoexistence] = useState<
    "eligible" | "migration_required" | "not_checked" | "connected"
  >("not_checked");
  const [healthDetails, setHealthDetails] = useState<string | null>(null);
  const [migrationDialogOpen, setMigrationDialogOpen] = useState(false);

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json())
      .then((d) => {
        if (d.store) {
          setStore(d.store);
          setWabaId(d.store.whatsappConfig.wabaId);
          setPhoneNumberId(d.store.whatsappConfig.phoneNumberId);
          setBusinessPhone(d.store.whatsappConfig.businessPhone);
          setTestMode(d.store.whatsappConfig.testMode);
          setCoexistence(d.store.whatsappConfig.coexistenceStatus);
        }
      });
  }, []);

  const saveConfig = async () => {
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        whatsappConfig: {
          wabaId,
          phoneNumberId,
          businessPhone,
          testMode,
          coexistenceStatus: coexistence,
        },
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      toast.error(d.error ?? "Only Store Owner can save WhatsApp settings");
      return;
    }
    toast.success("WhatsApp configuration saved");
    setStore(d.store);
  };

  const testConnection = async () => {
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "test_whatsapp_connection" }),
    });
    const d = await res.json();
    if (!res.ok) {
      toast.error(d.error ?? "Connection test failed");
      return;
    }
    setHealthDetails(d.result.details);
    if (d.result.ok) toast.success(d.result.details);
    else toast.error(d.result.details);
  };

  if (!store) return <Skeleton className="h-96 w-full" />;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex items-center gap-3">
        <Link href="/settings">
          <Button variant="outline" size="sm">
            <ArrowLeft className="h-4 w-4" />
            Settings
          </Button>
        </Link>
        <div>
          <h1 className="text-xl font-bold text-[#0b1f3a]">
            WhatsApp Business Cloud API Integration
          </h1>
          <p className="text-xs text-slate-500">
            Official Meta Cloud API connection, Test Mode, Webhook verification, and Coexistence guide.
          </p>
        </div>
      </div>

      {/* Test Mode Banner */}
      <Card className={testMode ? "border-amber-200 bg-amber-50/40" : "border-emerald-200 bg-emerald-50/40"}>
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            {testMode ? (
              <FlaskConical className="mt-0.5 h-5 w-5 text-amber-600" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-5 w-5 text-emerald-600" />
            )}
            <div>
              <p className="text-sm font-semibold text-[#0b1f3a]">
                {testMode
                  ? "Test Mode Active (MockWhatsAppProvider)"
                  : "Live Meta Cloud API Mode"}
              </p>
              <p className="text-xs text-slate-600">
                {testMode
                  ? "Messages are simulated and stored separately. No real WhatsApp messages are sent to customers."
                  : "Server uses WHATSAPP_ACCESS_TOKEN from environment variables."}
              </p>
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={testMode}
              onChange={(e) => setTestMode(e.target.checked)}
            />
            Keep Test Mode Enabled
          </label>
        </CardContent>
      </Card>

      {/* Meta Cloud API Configuration */}
      <Card>
        <CardHeader>
          <CardTitle>Meta Business & Cloud API Configuration</CardTitle>
          <CardDescription>
            Access tokens (<code>WHATSAPP_ACCESS_TOKEN</code>) and App Secret (<code>WHATSAPP_APP_SECRET</code>) are stored strictly in server environment variables, never in browser code.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700">
                WhatsApp Business Account ID (WABA ID)
              </label>
              <Input
                value={wabaId}
                onChange={(e) => setWabaId(e.target.value)}
                placeholder="e.g. 102938475610293"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700">
                Phone Number ID
              </label>
              <Input
                value={phoneNumberId}
                onChange={(e) => setPhoneNumberId(e.target.value)}
                placeholder="e.g. 112233445566778"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700">
                Existing Store WhatsApp Business Number
              </label>
              <Input
                value={businessPhone}
                onChange={(e) => setBusinessPhone(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700">
                Coexistence Status
              </label>
              <Select
                value={coexistence}
                onChange={(e) =>
                  setCoexistence(e.target.value as typeof coexistence)
                }
              >
                <option value="not_checked">Not Checked</option>
                <option value="eligible">Coexistence Eligible</option>
                <option value="migration_required">Migration Required</option>
                <option value="connected">Connected</option>
              </Select>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1">
            <p className="font-semibold text-[#0b1f3a]">Webhook Endpoint</p>
            <p className="font-mono text-slate-700">
              GET / POST: https://your-domain.vercel.app/api/webhooks/whatsapp
            </p>
            <p className="text-slate-500">
              Verify token is matched against <code>WHATSAPP_WEBHOOK_VERIFY_TOKEN</code> and payloads are verified via <code>X-Hub-Signature-256</code>.
            </p>
          </div>

          {healthDetails && (
            <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-[#0b1f3a]">
              {healthDetails}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <Button onClick={saveConfig}>Save Configuration</Button>
            <Button variant="outline" onClick={testConnection}>
              <RefreshCw className="h-4 w-4" />
              Test Connection Health
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* WhatsApp Coexistence & Migration Safety */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                Using Your Existing WhatsApp Business Number (Coexistence)
              </CardTitle>
              <CardDescription>
                Important safety check before connecting +91 98250 11223 to Cloud API
              </CardDescription>
            </div>
            <Badge variant="warning">Manual Approval Required</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-3 text-xs text-slate-700 leading-relaxed">
          <p>
            <strong>Amba Optician</strong> will never automatically unregister or migrate your existing WhatsApp Business App number.
          </p>
          <ul className="list-disc pl-5 space-y-1">
            <li>
              <strong>WhatsApp Coexistence:</strong> Meta supports Embedded Signup Coexistence in select regions/accounts, allowing you to keep using the WhatsApp Business mobile app alongside Cloud API.
            </li>
            <li>
              <strong>If Coexistence is Unavailable:</strong> Registering the number directly on Cloud API requires migrating it off the mobile WhatsApp Business App (chat history on the phone app will no longer sync to that number).
            </li>
            <li>
              <strong>Alternative:</strong> Connect a dedicated secondary number for automated notifications while keeping your primary phone number on the WhatsApp Business App.
            </li>
          </ul>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setMigrationDialogOpen(true)}
          >
            Review & Acknowledge Migration Choice
          </Button>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={migrationDialogOpen}
        title="Confirm WhatsApp Number Migration Readiness"
        description="Have you verified Coexistence eligibility in Meta Business Manager or confirmed you want to migrate this number to Cloud API?"
        confirmLabel="I Understand & Approve"
        onConfirm={() => {
          setCoexistence("migration_required");
          setMigrationDialogOpen(false);
          toast.info("Marked for explicit migration review. Save configuration to persist.");
        }}
        onCancel={() => setMigrationDialogOpen(false)}
      />
    </div>
  );
}
