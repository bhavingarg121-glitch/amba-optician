"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowLeft,
  CalendarClock,
  Lock,
  MessageSquare,
  ShieldCheck,
  ShoppingBag,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/input";
import { ConfirmDialog, ErrorState, Skeleton } from "@/components/ui/states";
import { formatDateIST, formatDateTimeIST, formatINR } from "@/lib/utils";
import type {
  AutomationExecution,
  Customer,
  CustomerConsent,
  FollowUpTask,
  Message,
  Purchase,
} from "@/types/domain";

interface ProfilePayload {
  customer: Customer;
  purchases: Array<Purchase & { prescriptionRestricted?: boolean }>;
  consents: CustomerConsent[];
  messages: Message[];
  tasks: FollowUpTask[];
  executions: AutomationExecution[];
}

export default function CustomerProfilePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [data, setData] = useState<ProfilePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [notes, setNotes] = useState("");
  const [deleteOpen, setDeleteOpen] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/customers/${id}`);
      if (!res.ok) throw new Error("Customer not found");
      const json = (await res.json()) as ProfilePayload;
      setData(json);
      setNotes(json.customer.staffNotes ?? "");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetch(`/api/customers/${id}`)
      .then((res) => {
        if (!res.ok) throw new Error("Customer not found");
        return res.json();
      })
      .then((json: ProfilePayload) => {
        setData(json);
        setNotes(json.customer.staffNotes ?? "");
      })
      .catch((err) => toast.error(err instanceof Error ? err.message : "Error"))
      .finally(() => setLoading(false));
  }, [id]);

  const toggleConsent = async () => {
    if (!data) return;
    const next = !data.customer.marketingConsent;
    const res = await fetch(`/api/customers/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        marketingConsent: next,
        consentSource: "customer_profile_toggle",
      }),
    });
    if (res.ok) {
      toast.success(next ? "Marketing consent opted in" : "Marketing consent revoked");
      load();
    }
  };

  const saveNotes = async () => {
    const res = await fetch(`/api/customers/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ staffNotes: notes }),
    });
    if (res.ok) toast.success("Staff notes saved");
  };

  const handleDelete = async () => {
    const res = await fetch(`/api/customers/${id}`, { method: "DELETE" });
    if (!res.ok) {
      const err = await res.json();
      toast.error(err.error ?? "Delete failed");
      setDeleteOpen(false);
      return;
    }
    toast.success("Customer record permanently deleted (DPDP)");
    router.push("/customers");
  };

  if (loading) return <Skeleton className="h-96 w-full" />;
  if (!data) return <ErrorState description="Customer profile not found" />;

  const { customer, purchases, consents, messages, tasks } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Link href="/customers">
            <Button variant="outline" size="sm">
              <ArrowLeft className="h-4 w-4" />
              Customers
            </Button>
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold text-[#0b1f3a]">
                {customer.fullName}
              </h1>
              <Badge variant="default">{customer.customerCode}</Badge>
              <Badge variant={customer.marketingConsent ? "success" : "neutral"}>
                {customer.marketingConsent ? "Opted In" : "No Marketing Consent"}
              </Badge>
            </div>
            <p className="text-xs text-slate-500">
              {customer.whatsappPhone} • Preferred: {customer.preferredLanguage} • Registered {formatDateIST(customer.registrationDate)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link href={`/purchases/new?customerId=${customer.id}`}>
            <Button size="sm">
              <ShoppingBag className="h-4 w-4" />
              Record Purchase
            </Button>
          </Link>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setDeleteOpen(true)}
            className="text-rose-600 hover:text-rose-700"
          >
            <Trash2 className="h-4 w-4" />
            Delete Data
          </Button>
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Total Purchases</p>
            <p className="mt-1 text-xl font-bold">{customer.totalPurchases}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Lifetime Spending</p>
            <p className="mt-1 text-xl font-bold text-[#1d63ed]">
              {formatINR(customer.totalSpending)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Last Purchase</p>
            <p className="mt-1 text-base font-semibold">
              {formatDateIST(customer.lastPurchaseDate)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Next Lens Reminder</p>
            <p className="mt-1 text-base font-semibold text-amber-700">
              {formatDateIST(customer.nextLensReminderDate)}
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Left 2 columns: Purchases & Messages */}
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Purchase History & Optical Details</CardTitle>
              <CardDescription>
                Frames, lenses, coatings, and access-restricted prescription records
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {purchases.length === 0 ? (
                <p className="text-xs text-slate-500">No purchases recorded yet.</p>
              ) : (
                purchases.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-xl border border-slate-200 p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="font-semibold text-sm text-[#0b1f3a]">
                          {p.invoiceNumber}
                        </span>
                        <span className="ml-2 text-xs text-slate-500">
                          {formatDateIST(p.purchaseDate)} • By {p.staffName}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant="success">{p.paymentStatus}</Badge>
                        <span className="font-bold text-sm">{formatINR(p.totalAmount)}</span>
                      </div>
                    </div>
                    <div className="space-y-1">
                      {p.items.map((item) => (
                        <div key={item.id} className="text-xs text-slate-700">
                          <span className="font-medium">{item.productName}</span>{" "}
                          <span className="text-slate-500">
                            ({item.category.replace(/_/g, " ")}) × {item.quantity}
                          </span>
                          {item.lensCoating && (
                            <span className="ml-2 text-blue-700">
                              • {item.lensCoating}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                    {p.prescriptionRestricted ? (
                      <div className="flex items-center gap-1.5 rounded-md bg-slate-100 px-2.5 py-1.5 text-xs text-slate-600">
                        <Lock className="h-3.5 w-3.5" />
                        Prescription details restricted (Owner / authorized staff only)
                      </div>
                    ) : p.prescription ? (
                      <div className="rounded-md bg-blue-50/60 px-3 py-2 text-xs text-[#0b1f3a]">
                        <strong>Rx:</strong> OD {p.prescription.rightEyeSph ?? "—"} /{" "}
                        {p.prescription.rightEyeCyl ?? "—"} • OS{" "}
                        {p.prescription.leftEyeSph ?? "—"} /{" "}
                        {p.prescription.leftEyeCyl ?? "—"} • PD{" "}
                        {p.prescription.pupillaryDistance ?? "—"}
                      </div>
                    ) : null}
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>WhatsApp Communication History</CardTitle>
                <CardDescription>Automated & staff messages</CardDescription>
              </div>
              <MessageSquare className="h-4 w-4 text-[#1d63ed]" />
            </CardHeader>
            <CardContent className="space-y-2.5">
              {messages.length === 0 ? (
                <p className="text-xs text-slate-500">No WhatsApp messages yet.</p>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-lg p-3 text-xs ${
                      m.direction === "inbound"
                        ? "bg-slate-100 text-[#0b1f3a]"
                        : "bg-blue-50 text-[#0b1f3a]"
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500">
                      <span className="font-semibold uppercase">
                        {m.direction === "inbound" ? "Customer Reply" : "Amba Optician"}
                        {m.simulated && " (Simulated)"}
                      </span>
                      <span>{formatDateTimeIST(m.sentAt)} • {m.status}</span>
                    </div>
                    <p>{m.body}</p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Consent, Tasks, Notes */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-[#1d63ed]" />
                Consent & Preferences
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Marketing Consent</span>
                <Button size="sm" variant="outline" onClick={toggleConsent}>
                  {customer.marketingConsent ? "Revoke Consent" : "Mark Opted In"}
                </Button>
              </div>
              <div className="space-y-1.5 border-t border-slate-100 pt-2">
                <p className="font-semibold text-slate-700">Consent Audit Trail</p>
                {consents.map((c) => (
                  <div key={c.id} className="rounded bg-slate-50 p-2 text-[11px]">
                    <span className="font-medium uppercase">{c.status}</span> •{" "}
                    {c.consentSource} ({c.consentWordingVersion})
                    <div className="text-slate-500">{formatDateTimeIST(c.createdAt)}</div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-1.5">
                <CalendarClock className="h-4 w-4 text-amber-600" />
                Follow-up Tasks
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {tasks.length === 0 ? (
                <p className="text-slate-500">No pending tasks.</p>
              ) : (
                tasks.map((t) => (
                  <div key={t.id} className="rounded-lg border border-slate-100 p-2.5">
                    <p className="font-medium">{t.title}</p>
                    <p className="text-slate-500">Due: {formatDateIST(t.dueDate)} • {t.status}</p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Staff Notes</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <Textarea
                rows={4}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
              <Button size="sm" onClick={saveNotes} className="w-full">
                Save Notes
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={deleteOpen}
        title="Delete Customer Data (DPDP Act)"
        description={`Permanently delete ${customer.fullName}'s personal record? Only the Store Owner can perform this action.`}
        confirmLabel="Delete Permanently"
        destructive
        onConfirm={handleDelete}
        onCancel={() => setDeleteOpen(false)}
      />
    </div>
  );
}
