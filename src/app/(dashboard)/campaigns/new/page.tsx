"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, CheckCircle2, Plus, Trash2, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { PREDEFINED_SEGMENTS } from "@/lib/segmentation/engine";
import { renderTemplateBody } from "@/lib/whatsapp/provider";
import type {
  CampaignType,
  SegmentCondition,
  WhatsAppTemplate,
} from "@/types/domain";

export default function NewCampaignPage() {
  const router = useRouter();
  const [templates, setTemplates] = useState<WhatsAppTemplate[]>([]);

  const [name, setName] = useState("");
  const [type, setType] = useState<CampaignType>("promotional");
  const [useCustomSegment, setUseCustomSegment] = useState(false);
  const [segmentId, setSegmentId] = useState("all_opted_in");
  const [customLogic, setCustomLogic] = useState<"AND" | "OR">("AND");
  const [customConditions, setCustomConditions] = useState<SegmentCondition[]>([
    { field: "marketingConsent", operator: "equals", value: "true" },
    { field: "purchasedCategory", operator: "equals", value: "spectacles" },
  ]);

  const [templateName, setTemplateName] = useState("amba_festival_greetings");
  const [variables, setVariables] = useState<Record<string, string>>({
    festival_name: "Diwali",
    offer_text: "20% off",
    collection_name: "2026 Designer Frames",
    offer_discount: "15%",
  });
  const [scheduledFor, setScheduledFor] = useState("");

  const [evalCount, setEvalCount] = useState<{
    totalMatched: number;
    eligibleCount: number;
    excludedCount: number;
  }>({ totalMatched: 0, eligibleCount: 0, excludedCount: 0 });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetch("/api/templates")
      .then((r) => r.json())
      .then((d) => setTemplates(d.templates ?? []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetch("/api/segments/evaluate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        segmentId,
        customSegment: useCustomSegment
          ? {
              id: "custom",
              name: "Custom Segment",
              logic: customLogic,
              conditions: customConditions,
            }
          : null,
        requireMarketingConsent: true,
      }),
    })
      .then((r) => r.json())
      .then((d) => {
        setEvalCount({
          totalMatched: d.totalMatched ?? 0,
          eligibleCount: d.eligibleForMarketing?.length ?? 0,
          excludedCount: d.excludedCount ?? 0,
        });
      })
      .catch(() => {});
  }, [segmentId, useCustomSegment, customLogic, customConditions]);

  const selectedTemplate = templates.find((t) => t.name === templateName);
  const previewText = selectedTemplate
    ? renderTemplateBody(
        selectedTemplate.bodyText,
        selectedTemplate.variables.map((v) =>
          v === "customer_name" ? "Aarav Mehta" : variables[v] ?? `[${v}]`
        )
      )
    : "";

  const selectedSegmentName = useCustomSegment
    ? `Custom (${customLogic}: ${customConditions.length} rules)`
    : PREDEFINED_SEGMENTS.find((s) => s.id === segmentId)?.name ?? segmentId;

  const estimatedCost = (evalCount.eligibleCount * 0.78).toFixed(2);

  const handleSubmit = async (submitForApproval: boolean) => {
    if (!name.trim()) {
      toast.error("Enter a campaign name");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          type,
          segmentId: useCustomSegment ? "all_opted_in" : segmentId,
          segmentName: selectedSegmentName,
          templateName,
          templateVariables: variables,
          scheduledFor: scheduledFor ? new Date(scheduledFor).toISOString() : null,
          submitForApproval,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        toast.error(d.error ?? "Failed to create campaign");
        return;
      }
      toast.success(
        submitForApproval
          ? "Campaign submitted for Owner approval!"
          : "Campaign saved as draft"
      );
      router.push(`/campaigns/${d.campaign.id}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex items-center gap-3">
        <Link href="/campaigns">
          <Button variant="outline" size="sm">
            <ArrowLeft className="h-4 w-4" />
            Campaigns
          </Button>
        </Link>
        <div>
          <h1 className="text-xl font-bold text-[#0b1f3a]">
            Create WhatsApp Campaign
          </h1>
          <p className="text-xs text-slate-500">
            Configure audience, template personalization, cost estimate, and Owner approval.
          </p>
        </div>
      </div>

      {/* Step 1: Details */}
      <Card>
        <CardHeader>
          <CardTitle>1. Campaign Identity & Type</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-700">Campaign Name *</label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Diwali Frame & Blue-Cut Offer"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-700">Campaign Type</label>
            <Select
              value={type}
              onChange={(e) => setType(e.target.value as CampaignType)}
            >
              <option value="promotional">Promotional</option>
              <option value="festival">Festival (Diwali / Holi / Eid / New Year)</option>
              <option value="birthday">Birthday</option>
              <option value="new_arrivals">New Arrivals</option>
              <option value="inactive_reactivation">Inactive Customer Reactivation</option>
              <option value="product_specific">Product-Specific Offer</option>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Step 2 & 3: Smart Segmentation */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>2. Target Audience & Smart Segmentation</CardTitle>
            <CardDescription>
              Automatically excludes customers without explicit marketing consent or on suppression list
            </CardDescription>
          </div>
          <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={useCustomSegment}
              onChange={(e) => setUseCustomSegment(e.target.checked)}
            />
            Custom AND/OR Builder
          </label>
        </CardHeader>
        <CardContent className="space-y-4">
          {!useCustomSegment ? (
            <Select
              value={segmentId}
              onChange={(e) => setSegmentId(e.target.value)}
            >
              {PREDEFINED_SEGMENTS.map((seg) => (
                <option key={seg.id} value={seg.id}>
                  {seg.name} — {seg.description}
                </option>
              ))}
            </Select>
          ) : (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-center gap-2 text-xs">
                <span>Match</span>
                <Select
                  value={customLogic}
                  onChange={(e) => setCustomLogic(e.target.value as "AND" | "OR")}
                  className="w-24"
                >
                  <option value="AND">ALL (AND)</option>
                  <option value="OR">ANY (OR)</option>
                </Select>
                <span>of the following conditions:</span>
              </div>

              {customConditions.map((cond, idx) => (
                <div key={idx} className="grid gap-2 sm:grid-cols-4">
                  <Select
                    value={cond.field}
                    onChange={(e) =>
                      setCustomConditions((prev) =>
                        prev.map((c, i) =>
                          i === idx
                            ? { ...c, field: e.target.value as SegmentCondition["field"] }
                            : c
                        )
                      )
                    }
                  >
                    <option value="marketingConsent">Marketing Consent</option>
                    <option value="purchasedCategory">Purchased Category</option>
                    <option value="preferredLanguage">Preferred Language</option>
                    <option value="inactiveDaysMin">Inactive Days &gt;=</option>
                    <option value="status">Customer Status</option>
                  </Select>
                  <Select
                    value={cond.operator}
                    onChange={(e) =>
                      setCustomConditions((prev) =>
                        prev.map((c, i) =>
                          i === idx
                            ? {
                                ...c,
                                operator: e.target.value as SegmentCondition["operator"],
                              }
                            : c
                        )
                      )
                    }
                  >
                    <option value="equals">equals</option>
                    <option value="not_equals">not equals</option>
                    <option value="gte">&gt;=</option>
                  </Select>
                  <Input
                    value={cond.value}
                    onChange={(e) =>
                      setCustomConditions((prev) =>
                        prev.map((c, i) =>
                          i === idx ? { ...c, value: e.target.value } : c
                        )
                      )
                    }
                    placeholder="Value (e.g. spectacles, English, 180)"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      setCustomConditions((prev) =>
                        prev.filter((_, i) => i !== idx)
                      )
                    }
                  >
                    <Trash2 className="h-4 w-4 text-rose-500" />
                  </Button>
                </div>
              ))}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setCustomConditions((prev) => [
                    ...prev,
                    { field: "preferredLanguage", operator: "equals", value: "English" },
                  ])
                }
              >
                <Plus className="h-3.5 w-3.5" /> Add Condition
              </Button>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 rounded-lg bg-blue-50/70 p-3 text-xs">
            <Users className="h-4 w-4 text-[#1d63ed]" />
            <span>
              Matched: <strong>{evalCount.totalMatched}</strong>
            </span>
            <Badge variant="success">
              Eligible Opted-In: {evalCount.eligibleCount}
            </Badge>
            <Badge variant="neutral">
              Excluded (No Consent / Suppressed): {evalCount.excludedCount}
            </Badge>
            <span className="ml-auto font-semibold text-[#0b1f3a]">
              Est. Meta Fee: ₹{estimatedCost}
            </span>
          </div>
        </CardContent>
      </Card>

      {/* Step 4 & 5: Template & Preview */}
      <Card>
        <CardHeader>
          <CardTitle>3. Approved Template & Message Preview</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700">
                WhatsApp Template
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

            {selectedTemplate?.variables
              .filter((v) => v !== "customer_name")
              .map((v) => (
                <div key={v} className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    Variable: <code>{v}</code>
                  </label>
                  <Input
                    value={variables[v] ?? ""}
                    onChange={(e) =>
                      setVariables((prev) => ({ ...prev, [v]: e.target.value }))
                    }
                  />
                </div>
              ))}

            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700">
                Schedule Date/Time (Optional)
              </label>
              <Input
                type="datetime-local"
                value={scheduledFor}
                onChange={(e) => setScheduledFor(e.target.value)}
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
              WhatsApp Preview (Sample Customer)
            </p>
            <div className="rounded-xl bg-white p-4 shadow-xs border border-emerald-200 text-sm text-[#0b1f3a] leading-relaxed">
              {previewText || "Select a template to preview."}
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end gap-3">
        <Button
          variant="outline"
          disabled={submitting}
          onClick={() => handleSubmit(false)}
        >
          Save as Draft
        </Button>
        <Button disabled={submitting} onClick={() => handleSubmit(true)}>
          <CheckCircle2 className="h-4 w-4" />
          Submit for Owner Approval
        </Button>
      </div>
    </div>
  );
}
