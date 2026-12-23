"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowLeft, Bot, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/states";

export default function AiSettingsPage() {
  const [status, setStatus] = useState<{
    activeProvider: string;
    autoReplyEnabled: boolean;
    hasGemini: boolean;
    hasGroq: boolean;
    hasOpenAI: boolean;
  } | null>(null);
  const [testPrompt, setTestPrompt] = useState(
    "What are your store hours and do you have Ray-Ban sunglasses?"
  );
  const [testResult, setTestResult] = useState<{
    reply: string;
    provider: string;
    model: string;
    retrievedSources: Array<{ title: string; source: string; score: number }>;
  } | null>(null);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    fetch("/api/ai/reply")
      .then((r) => r.json())
      .then((d) => setStatus(d));
  }, []);

  const runTest = async (e: React.FormEvent) => {
    e.preventDefault();
    setTesting(true);
    try {
      const res = await fetch("/api/ai/reply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: testPrompt, customerId: "cust_1" }),
      });
      const d = await res.json();
      if (!res.ok) {
        toast.error(d.error ?? "Failed");
        return;
      }
      setTestResult(d);
    } finally {
      setTesting(false);
    }
  };

  if (!status) return <Skeleton className="h-64 w-full" />;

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
            AI Copilot & Live RAG Knowledge Engine
          </h1>
          <p className="text-xs text-slate-500">
            Retrieves live store hours, catalog, and customer purchases to draft or auto-reply on WhatsApp.
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Bot className="h-4 w-4 text-[#1d63ed]" />
            Connected LLM Provider
          </CardTitle>
          <CardDescription>
            Configure <code>GEMINI_API_KEY</code> (free tier), <code>GROQ_API_KEY</code>, or <code>OPENAI_API_KEY</code> in <code>.env.local</code>.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-xs">
          <div className="flex items-center justify-between rounded-lg bg-slate-50 p-3">
            <span className="font-medium text-slate-600">Active Engine</span>
            <Badge variant="default">{status.activeProvider}</Badge>
          </div>
          <div className="flex items-center justify-between rounded-lg bg-slate-50 p-3">
            <span className="font-medium text-slate-600">
              WhatsApp Webhook Auto-Reply (<code>WHATSAPP_AI_AUTOREPLY</code>)
            </span>
            <Badge variant={status.autoReplyEnabled ? "success" : "neutral"}>
              {status.autoReplyEnabled ? "Enabled" : "Manual Copilot Only"}
            </Badge>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-amber-500" />
            Test Live RAG + LLM Retrieval
          </CardTitle>
          <CardDescription>
            Simulates a WhatsApp question from customer Aarav Mehta against live store & purchase data
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={runTest} className="flex gap-2">
            <Input
              value={testPrompt}
              onChange={(e) => setTestPrompt(e.target.value)}
              placeholder="Ask a customer question..."
            />
            <Button type="submit" disabled={testing}>
              {testing ? "Generating..." : "Test RAG"}
            </Button>
          </form>

          {testResult && (
            <div className="space-y-3 rounded-xl border border-blue-200 bg-blue-50/40 p-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#0b1f3a]">
                  Generated WhatsApp Reply
                </span>
                <Badge variant="neutral">
                  {testResult.provider} ({testResult.model})
                </Badge>
              </div>
              <p className="rounded-lg bg-white p-3 text-sm text-[#0b1f3a] border border-slate-200">
                {testResult.reply}
              </p>
              <div className="space-y-1">
                <p className="font-semibold text-slate-600">
                  Retrieved Live RAG Sources:
                </p>
                {testResult.retrievedSources.map((s) => (
                  <div
                    key={s.title}
                    className="flex justify-between text-[11px] text-slate-600"
                  >
                    <span>
                      [{s.source}] {s.title}
                    </span>
                    <span className="font-mono">score: {s.score}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
