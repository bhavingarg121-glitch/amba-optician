"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  Download,
  GitMerge,
  Search,
  Upload,
  UserPlus,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/input";
import { EmptyState, Skeleton } from "@/components/ui/states";
import { formatDateIST, formatINR } from "@/lib/utils";
import type { Customer } from "@/types/domain";

function CustomersDirectoryContent() {
  const searchParams = useSearchParams();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState(searchParams.get("q") ?? "");
  const [statusFilter, setStatusFilter] = useState("all");
  const [consentFilter, setConsentFilter] = useState("all");

  const [importOpen, setImportOpen] = useState(false);
  const [csvText, setCsvText] = useState(
    "name,phone,email,language,marketing_consent\nRitu Patel,9825099887,ritu@example.com,Gujarati,no"
  );
  const [importing, setImporting] = useState(false);

  const [mergeOpen, setMergeOpen] = useState(false);
  const [primaryId, setPrimaryId] = useState("");
  const [duplicateId, setDuplicateId] = useState("");

  const loadCustomers = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q) params.set("q", q);
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (consentFilter !== "all") params.set("consent", consentFilter);
      const res = await fetch(`/api/customers?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to fetch customers");
      const data = await res.json();
      setCustomers(data.customers);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error loading customers");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (consentFilter !== "all") params.set("consent", consentFilter);
    fetch(`/api/customers?${params.toString()}`)
      .then((res) => {
        if (!res.ok) throw new Error("Failed to fetch customers");
        return res.json();
      })
      .then((data) => setCustomers(data.customers))
      .catch((err) =>
        toast.error(err instanceof Error ? err.message : "Error loading customers")
      )
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, consentFilter]);

  const handleImport = async () => {
    setImporting(true);
    try {
      const res = await fetch("/api/customers/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csvText }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Import failed");
        return;
      }
      toast.success(`Imported ${data.imported} customers (${data.skipped} skipped)`);
      setImportOpen(false);
      loadCustomers();
    } finally {
      setImporting(false);
    }
  };

  const handleMerge = async () => {
    const res = await fetch("/api/customers/merge", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        primaryCustomerId: primaryId,
        duplicateCustomerId: duplicateId,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error ?? "Merge failed");
      return;
    }
    toast.success(`Merged duplicate into ${data.primary.fullName}`);
    setMergeOpen(false);
    loadCustomers();
  };

  const statusBadge = (status: Customer["status"]) => {
    switch (status) {
      case "vip":
        return <Badge variant="purple">VIP</Badge>;
      case "regular":
        return <Badge variant="success">Regular</Badge>;
      case "new":
        return <Badge variant="default">New</Badge>;
      case "inactive":
        return <Badge variant="warning">Inactive</Badge>;
      case "potential_repeat":
        return <Badge variant="neutral">Potential Repeat</Badge>;
      default:
        return <Badge variant="neutral">Archived</Badge>;
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#0b1f3a]">Customers</h1>
          <p className="text-sm text-slate-500">
            Manage optical store customer profiles, consent records, and purchase history.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setImportOpen(true)}>
            <Upload className="h-4 w-4" />
            Import CSV
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              window.location.href = "/api/customers/export";
            }}
          >
            <Download className="h-4 w-4" />
            Export CSV
          </Button>
          <Button variant="outline" size="sm" onClick={() => setMergeOpen(true)}>
            <GitMerge className="h-4 w-4" />
            Merge Duplicates
          </Button>
          <Link href="/customers/new">
            <Button size="sm">
              <UserPlus className="h-4 w-4" />
              Add Customer
            </Button>
          </Link>
        </div>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col gap-3 md:flex-row md:items-center">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                loadCustomers();
              }}
              className="relative flex-1"
            >
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search by name, WhatsApp phone, customer code, or email..."
                className="pl-9"
              />
            </form>
            <div className="flex gap-2">
              <Select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-40"
              >
                <option value="all">All Categories</option>
                <option value="new">New Customer</option>
                <option value="regular">Regular Customer</option>
                <option value="vip">VIP Customer</option>
                <option value="potential_repeat">Potential Repeat</option>
                <option value="inactive">Inactive</option>
                <option value="archived">Archived</option>
              </Select>
              <Select
                value={consentFilter}
                onChange={(e) => setConsentFilter(e.target.value)}
                className="w-40"
              >
                <option value="all">All Consent</option>
                <option value="opted_in">Opted In</option>
                <option value="not_opted_in">Not Opted In</option>
              </Select>
              <Button variant="secondary" onClick={loadCustomers}>
                Search
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-2">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : customers.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No customers found"
              description="Try clearing your search filters or register a new Amba Optician customer."
              action={
                <Link href="/customers/new">
                  <Button size="sm">Register Customer</Button>
                </Link>
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 pr-4">Customer</th>
                    <th className="py-3 pr-4">WhatsApp</th>
                    <th className="py-3 pr-4">Category</th>
                    <th className="py-3 pr-4">Marketing Consent</th>
                    <th className="py-3 pr-4">Purchases</th>
                    <th className="py-3 pr-4">Lifetime Spend</th>
                    <th className="py-3">Next Reminder</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {customers.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/80">
                      <td className="py-3 pr-4">
                        <Link
                          href={`/customers/${c.id}`}
                          className="font-semibold text-[#0b1f3a] hover:text-[#1d63ed] hover:underline"
                        >
                          {c.fullName}
                        </Link>
                        <div className="text-xs text-slate-500">
                          {c.customerCode} • {c.preferredLanguage}
                          {c.isDemoData && " • Demo"}
                        </div>
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs text-slate-700">
                        {c.whatsappPhone}
                      </td>
                      <td className="py-3 pr-4">{statusBadge(c.status)}</td>
                      <td className="py-3 pr-4">
                        {c.marketingConsent ? (
                          <Badge variant="success">Opted In</Badge>
                        ) : (
                          <Badge variant="neutral">No Marketing</Badge>
                        )}
                      </td>
                      <td className="py-3 pr-4 font-medium">{c.totalPurchases}</td>
                      <td className="py-3 pr-4 font-semibold text-[#0b1f3a]">
                        {formatINR(c.totalSpending)}
                      </td>
                      <td className="py-3 text-xs text-slate-600">
                        {formatDateIST(c.nextLensReminderDate)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {importOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <Card className="w-full max-w-lg shadow-xl">
            <CardHeader>
              <CardTitle>Import Customers via CSV</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-xs text-slate-600">
                Paste CSV rows with headers (<code>name,phone,email,language,marketing_consent</code>). Phone numbers alone never grant marketing consent.
              </p>
              <Textarea
                rows={6}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                className="font-mono text-xs"
              />
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setImportOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={handleImport} disabled={importing}>
                  {importing ? "Importing..." : "Import Customers"}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {mergeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <Card className="w-full max-w-md shadow-xl">
            <CardHeader>
              <CardTitle>Merge Duplicate Customer Records</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div>
                <label className="text-xs font-medium text-slate-700">
                  Primary Customer (Keep)
                </label>
                <Select
                  value={primaryId}
                  onChange={(e) => setPrimaryId(e.target.value)}
                  className="mt-1"
                >
                  <option value="">Select primary customer...</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName} ({c.whatsappPhone})
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">
                  Duplicate Customer (Archive & Transfer Purchases)
                </label>
                <Select
                  value={duplicateId}
                  onChange={(e) => setDuplicateId(e.target.value)}
                  className="mt-1"
                >
                  <option value="">Select duplicate customer...</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName} ({c.whatsappPhone})
                    </option>
                  ))}
                </Select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => setMergeOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={handleMerge}>Merge Safely</Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}

export default function CustomersPage() {
  return (
    <Suspense fallback={<Skeleton className="h-64 w-full" />}>
      <CustomersDirectoryContent />
    </Suspense>
  );
}
