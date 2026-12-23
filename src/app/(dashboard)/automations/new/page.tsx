"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/input";
import type { TriggerType, WhatsAppTemplate } from "@/types/domain";

export default function NewAutomationPage() {
  const router = useRouter();
  const [templates, setTemplates] = useState<WhatsAppTemplate[]>([]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [trigger, setTrigger] = useState<TriggerType>("purchase_recorded");
  const [delayHours, setDelayHours] = useState(0);
  const [templateName, setTemplateName] = useState("amba_purchase_thankyou");
  const [requireConsent, setRequireConsent] = useState(true);
  const [requiresApproval, setRequiresApproval] = useState(false);
  const [createFollowUp, setCreateFollowUp] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/templates")
      .then((r) => r.json())
      .then((d) => setTemplates(d.templates ?? []))
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const conditions = [
        {
          id: "c_sup",
          field: "not_suppressed",
          operator: "equals",
          value: "true",
        },
        ...(requireConsent
          ? [
              {
                id: "c_consent",
                field: "marketing_consent",
                operator: "equals",
                value: "true",
              },
            ]
          : []),
      ];

      const actions = [
        {
          id: "a_tpl",
          type: "send_whatsapp_template",
          config: { templateName },
        },
        ...(createFollowUp
          ? [
              {
                id: "a_task",
                type: "create_follow_up_task",
                config: { title: `Follow up: ${name}` },
              },
            ]
          : []),
      ];

      const res = await fetch("/api/automations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          description,
          trigger,
          delayHours,
          templateName,
          isActive: true,
          requiresApproval,
          conditions,
          actions,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to create rule");
        return;
      }
      toast.success("Automation rule created!");
      router.push("/automations");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="flex items-center gap-3">
        <Link href="/automations">
          <Button variant="outline" size="sm">
            <ArrowLeft className="h-4 w-4" />
            Automations
          </Button>
        </Link>
        <div>
          <h1 className="text-xl font-bold text-[#0b1f3a]">
            Create Automation Rule
          </h1>
          <p className="text-xs text-slate-500">
            Configure trigger, conditions, delay, and WhatsApp template action.
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Rule Builder</CardTitle>
          <CardDescription>
            Every rule respects suppression lists and quiet hours automatically.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700">Rule Name *</label>
              <Input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Diwali VIP Frame Offer"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700">Description *</label>
              <Textarea
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe when and why this rule runs..."
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">Trigger Event</label>
                <Select
                  value={trigger}
                  onChange={(e) => setTrigger(e.target.value as TriggerType)}
                >
                  <option value="customer_registered">Customer Registered</option>
                  <option value="purchase_recorded">Purchase Recorded</option>
                  <option value="birthday_approaching">Birthday Approaching</option>
                  <option value="lens_replacement_due">Lens Replacement Due</option>
                  <option value="customer_inactive">Customer Inactive (180d)</option>
                  <option value="festival_campaign">Festival Campaign</option>
                  <option value="new_product_arrival">New Product Arrival</option>
                  <option value="customer_replied">Customer Replied</option>
                  <option value="manual_campaign">Manual Trigger</option>
                  <option value="scheduled_datetime">Scheduled Date/Time</option>
                </Select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">Delay (Hours)</label>
                <Input
                  type="number"
                  min={0}
                  value={delayHours}
                  onChange={(e) => setDelayHours(Number(e.target.value) || 0)}
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700">
                WhatsApp Template Action
              </label>
              <Select
                value={templateName}
                onChange={(e) => setTemplateName(e.target.value)}
              >
                {templates.map((t) => (
                  <option key={t.id} value={t.name}>
                    {t.name} ({t.category})
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={requireConsent}
                  onChange={(e) => setRequireConsent(e.target.checked)}
                />
                Require active marketing consent (mandatory for MARKETING templates)
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={requiresApproval}
                  onChange={(e) => setRequiresApproval(e.target.checked)}
                />
                Require Owner approval before sending
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={createFollowUp}
                  onChange={(e) => setCreateFollowUp(e.target.checked)}
                />
                Also create a staff follow-up task
              </label>
            </div>

            <div className="flex justify-end gap-2">
              <Link href="/automations">
                <Button type="button" variant="outline">
                  Cancel
                </Button>
              </Link>
              <Button type="submit" disabled={saving}>
                {saving ? "Saving..." : "Create Automation Rule"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
