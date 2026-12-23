"use client";

import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { FileText, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/states";
import type { WhatsAppTemplate } from "@/types/domain";

export default function TemplatesPage() {
  const [templates, setTemplates] = useState<WhatsAppTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);

  const [name, setName] = useState("");
  const [category, setCategory] = useState<"UTILITY" | "MARKETING">("UTILITY");
  const [language, setLanguage] = useState("en");
  const [bodyText, setBodyText] = useState("");

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/templates");
      const d = await res.json();
      setTemplates(d.templates ?? []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetch("/api/templates")
      .then((r) => r.json())
      .then((d) => setTemplates(d.templates ?? []))
      .finally(() => setLoading(false));
  }, []);

  const createTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/templates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        category,
        language,
        bodyText,
        variables: ["customer_name"],
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      toast.error(d.error ?? "Failed to create template");
      return;
    }
    toast.success("Template added");
    setCreateOpen(false);
    setName("");
    setBodyText("");
    load();
  };

  if (loading) return <Skeleton className="h-64 w-full" />;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#0b1f3a]">
            WhatsApp Message Templates
          </h1>
          <p className="text-sm text-slate-500">
            Approved Utility and Marketing templates for Amba Optician automations and campaigns.
          </p>
        </div>
        <Button size="sm" onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" />
          Add Template
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {templates.map((t) => (
          <Card key={t.id}>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2 font-mono text-xs">
                  <FileText className="h-4 w-4 text-[#1d63ed]" />
                  {t.name}
                </CardTitle>
                <div className="flex gap-1.5">
                  <Badge variant={t.category === "MARKETING" ? "purple" : "default"}>
                    {t.category}
                  </Badge>
                  <Badge variant="success">{t.status}</Badge>
                </div>
              </div>
              <CardDescription>Language: {t.language}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {t.headerText && (
                <p className="text-xs font-semibold text-[#0b1f3a]">
                  {t.headerText}
                </p>
              )}
              <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-700 leading-relaxed">
                {t.bodyText}
              </p>
              {t.variables.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {t.variables.map((v, i) => (
                    <Badge key={v} variant="neutral">
                      {`{{${i + 1}}} = ${v}`}
                    </Badge>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <Card className="w-full max-w-md shadow-xl">
            <CardHeader>
              <CardTitle>Add WhatsApp Template</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={createTemplate} className="space-y-3">
                <Input
                  required
                  placeholder="template_name_snake_case"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
                <div className="grid grid-cols-2 gap-2">
                  <Select
                    value={category}
                    onChange={(e) =>
                      setCategory(e.target.value as "UTILITY" | "MARKETING")
                    }
                  >
                    <option value="UTILITY">UTILITY</option>
                    <option value="MARKETING">MARKETING</option>
                  </Select>
                  <Select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                  >
                    <option value="en">English (en)</option>
                    <option value="hi">Hindi (hi)</option>
                    <option value="gu">Gujarati (gu)</option>
                  </Select>
                </div>
                <Textarea
                  required
                  rows={4}
                  placeholder="Hello {{1}}, ..."
                  value={bodyText}
                  onChange={(e) => setBodyText(e.target.value)}
                />
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setCreateOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit">Save Template</Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
