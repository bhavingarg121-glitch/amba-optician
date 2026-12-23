"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, CheckCircle2, FlaskConical, Send, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useRealtimeStream } from "@/lib/realtime/use-realtime";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/input";
import { ErrorState, Skeleton } from "@/components/ui/states";
import { formatDateTimeIST, formatINR } from "@/lib/utils";
import type { Conversation, Customer, Message, StaffMember } from "@/types/domain";

export default function ConversationThreadPage() {
  const { id } = useParams<{ id: string }>();
  const [conv, setConv] = useState<Conversation | null>(null);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [testMode, setTestMode] = useState(true);
  const [replyText, setReplyText] = useState("");
  const [simInbound, setSimInbound] = useState("");
  const [notes, setNotes] = useState("");
  const [windowOpen, setWindowOpen] = useState(false);
  const [draftingAi, setDraftingAi] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/conversations/${id}`);
      if (!res.ok) throw new Error("Not found");
      const d = await res.json();
      setConv(d.conversation);
      setCustomer(d.customer);
      setMessages(d.messages);
      setStaff(d.staff);
      setTestMode(Boolean(d.testMode));
      setNotes(d.conversation.internalNotes ?? "");
      setWindowOpen(
        Boolean(
          d.conversation.customerServiceWindowExpiresAt &&
            new Date(d.conversation.customerServiceWindowExpiresAt).getTime() >
              Date.now()
        )
      );
    } catch {
      toast.error("Conversation not found");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetch(`/api/conversations/${id}`)
      .then((res) => {
        if (!res.ok) throw new Error("Not found");
        return res.json();
      })
      .then((d) => {
        setConv(d.conversation);
        setCustomer(d.customer);
        setMessages(d.messages);
        setStaff(d.staff);
        setTestMode(Boolean(d.testMode));
        setNotes(d.conversation.internalNotes ?? "");
        setWindowOpen(
          Boolean(
            d.conversation.customerServiceWindowExpiresAt &&
              new Date(d.conversation.customerServiceWindowExpiresAt).getTime() >
                Date.now()
          )
        );
      })
      .catch(() => toast.error("Conversation not found"))
      .finally(() => setLoading(false));
  }, [id]);

  useRealtimeStream((type) => {
    if (type === "message:new" || type === "message:status") {
      fetch(`/api/conversations/${id}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.messages) setMessages(d.messages);
        })
        .catch(() => {});
    }
  });

  const draftAiReply = async () => {
    setDraftingAi(true);
    try {
      const res = await fetch("/api/ai/reply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId: id, message: replyText }),
      });
      const d = await res.json();
      if (!res.ok) {
        toast.error(d.error ?? "Could not draft AI reply");
        return;
      }
      setReplyText(d.reply);
      toast.success(`Drafted via ${d.provider} (${d.retrievedSources?.length ?? 0} RAG sources)`);
    } finally {
      setDraftingAi(false);
    }
  };

  const sendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim()) return;
    const res = await fetch(`/api/conversations/${id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "reply", text: replyText }),
    });
    const d = await res.json();
    if (!res.ok) {
      toast.error(d.error ?? "Failed to send");
      return;
    }
    setReplyText("");
    toast.success(testMode ? "Simulated reply logged" : "Reply sent");
    load();
  };

  const simulateCustomerReply = async (textOverride?: string) => {
    const text = (textOverride ?? simInbound).trim();
    if (!text) return;
    const res = await fetch(`/api/conversations/${id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "simulate_inbound", text }),
    });
    const d = await res.json();
    setSimInbound("");
    if (d.optOutTriggered) {
      toast.warning("Customer replied STOP — marketing consent revoked & suppressed!");
    } else {
      toast.success("Simulated customer reply received");
    }
    load();
  };

  const saveNotes = async () => {
    await fetch(`/api/conversations/${id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "note", text: notes }),
    });
    toast.success("Internal note saved");
  };

  const assignStaff = async (staffId: string) => {
    await fetch(`/api/conversations/${id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "assign", assignedStaffId: staffId }),
    });
    toast.success("Conversation assigned");
    load();
  };

  if (loading) return <Skeleton className="h-96 w-full" />;
  if (!conv) return <ErrorState description="Conversation not found" />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link href="/conversations">
            <Button variant="outline" size="sm">
              <ArrowLeft className="h-4 w-4" />
              Inbox
            </Button>
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-[#0b1f3a]">
                {conv.customerName}
              </h1>
              <span className="font-mono text-xs text-slate-500">
                {conv.customerPhone}
              </span>
              {windowOpen ? (
                <Badge variant="success">24h Service Window Open</Badge>
              ) : (
                <Badge variant="neutral">Outside 24h Window (Template Required)</Badge>
              )}
            </div>
          </div>
        </div>
        {testMode && (
          <Badge variant="warning" className="gap-1">
            <FlaskConical className="h-3.5 w-3.5" />
            Test Mode (Simulated)
          </Badge>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Chat Thread */}
        <Card className="lg:col-span-2 flex flex-col">
          <CardHeader className="border-b border-slate-100">
            <CardTitle>Message Timeline</CardTitle>
          </CardHeader>
          <CardContent className="flex-1 space-y-3 p-4 max-h-[460px] overflow-y-auto">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${
                  m.direction === "outbound" ? "justify-end" : "justify-start"
                }`}
              >
                <div
                  className={`max-w-[80%] rounded-xl px-4 py-2.5 text-sm ${
                    m.direction === "outbound"
                      ? "bg-[#1d63ed] text-white"
                      : "bg-slate-100 text-[#0b1f3a]"
                  }`}
                >
                  <p>{m.body}</p>
                  <div
                    className={`mt-1 flex items-center justify-end gap-2 text-[10px] ${
                      m.direction === "outbound"
                        ? "text-blue-100"
                        : "text-slate-500"
                    }`}
                  >
                    <span>{formatDateTimeIST(m.sentAt)}</span>
                    <span>• {m.status}</span>
                    {m.simulated && <span>(Sim)</span>}
                  </div>
                </div>
              </div>
            ))}
          </CardContent>
          <div className="border-t border-slate-100 p-4 space-y-3">
            <form onSubmit={sendReply} className="flex gap-2">
              <Input
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Type a staff reply or question for AI Copilot..."
              />
              <Button
                type="button"
                variant="outline"
                onClick={draftAiReply}
                disabled={draftingAi}
                title="Draft reply using live RAG & LLM"
              >
                <Sparkles className="h-4 w-4 text-amber-500" />
                {draftingAi ? "Drafting..." : "AI Draft"}
              </Button>
              <Button type="submit">
                <Send className="h-4 w-4" />
                Send
              </Button>
            </form>

            {testMode && (
              <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 space-y-2">
                <p className="text-[11px] font-semibold text-amber-900">
                  Simulate Customer Reply (Test Mode Only)
                </p>
                <div className="flex gap-2">
                  <Input
                    value={simInbound}
                    onChange={(e) => setSimInbound(e.target.value)}
                    placeholder="Simulate customer message..."
                    className="bg-white text-xs"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => simulateCustomerReply()}
                  >
                    Simulate
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    onClick={() => simulateCustomerReply("STOP")}
                  >
                    Test STOP
                  </Button>
                </div>
              </div>
            )}
          </div>
        </Card>

        {/* Customer Sidebar */}
        <div className="space-y-4">
          {customer && (
            <Card>
              <CardHeader>
                <CardTitle>Customer Profile</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Code</span>
                  <span className="font-semibold">{customer.customerCode}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Marketing Consent</span>
                  <Badge variant={customer.marketingConsent ? "success" : "danger"}>
                    {customer.marketingConsent ? "Opted In" : "Opted Out / None"}
                  </Badge>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Total Spend</span>
                  <span className="font-semibold">
                    {formatINR(customer.totalSpending)}
                  </span>
                </div>
                <Link
                  href={`/customers/${customer.id}`}
                  className="block pt-2 text-[#1d63ed] font-medium hover:underline"
                >
                  Open Full 360° Profile →
                </Link>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Assign & Status</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <Select
                value={conv.assignedStaffId ?? ""}
                onChange={(e) => assignStaff(e.target.value)}
              >
                <option value="">Unassigned</option>
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} ({s.role})
                  </option>
                ))}
              </Select>
              <Button
                variant="outline"
                size="sm"
                className="w-full"
                onClick={async () => {
                  await fetch(`/api/conversations/${id}`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      mode: "resolve",
                      status: conv.status === "open" ? "resolved" : "open",
                    }),
                  });
                  load();
                }}
              >
                <CheckCircle2 className="h-4 w-4" />
                {conv.status === "open" ? "Mark Resolved" : "Reopen Conversation"}
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Internal Staff Notes</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <Textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
              <Button size="sm" onClick={saveNotes} className="w-full">
                Save Internal Note
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
