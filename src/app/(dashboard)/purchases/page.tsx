"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Lock, Plus, ShoppingBag } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/states";
import { formatDateIST, formatINR } from "@/lib/utils";
import type { Purchase } from "@/types/domain";

interface EnrichedPurchase extends Purchase {
  customerName: string;
  customerCode: string;
  prescriptionRestricted?: boolean;
}

export default function PurchasesPage() {
  const [purchases, setPurchases] = useState<EnrichedPurchase[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/purchases")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => setPurchases(d.purchases))
      .catch(() => toast.error("Failed to load purchases"))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#0b1f3a]">Purchases</h1>
          <p className="text-sm text-slate-500">
            Track spectacles, frames, lenses, sunglasses, and trigger post-purchase follow-ups.
          </p>
        </div>
        <Link href="/purchases/new">
          <Button size="sm">
            <Plus className="h-4 w-4" />
            Record Purchase
          </Button>
        </Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Purchase Ledger</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <Skeleton className="h-48 w-full" />
          ) : purchases.length === 0 ? (
            <EmptyState
              icon={ShoppingBag}
              title="No purchases recorded"
              description="Record a customer's purchase to automatically schedule thank-you and 3-day comfort check messages."
              action={
                <Link href="/purchases/new">
                  <Button size="sm">Record First Purchase</Button>
                </Link>
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 pr-4">Invoice</th>
                    <th className="py-3 pr-4">Customer</th>
                    <th className="py-3 pr-4">Products</th>
                    <th className="py-3 pr-4">Date</th>
                    <th className="py-3 pr-4">Payment</th>
                    <th className="py-3 pr-4">Prescription</th>
                    <th className="py-3 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {purchases.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/80">
                      <td className="py-3 pr-4 font-mono text-xs font-semibold text-[#0b1f3a]">
                        {p.invoiceNumber}
                      </td>
                      <td className="py-3 pr-4">
                        <Link
                          href={`/customers/${p.customerId}`}
                          className="font-medium text-[#1d63ed] hover:underline"
                        >
                          {p.customerName}
                        </Link>
                        <div className="text-[11px] text-slate-500">
                          {p.customerCode}
                        </div>
                      </td>
                      <td className="py-3 pr-4 text-xs">
                        {p.items.map((i) => i.productName).join(", ")}
                      </td>
                      <td className="py-3 pr-4 text-xs text-slate-600">
                        {formatDateIST(p.purchaseDate)}
                      </td>
                      <td className="py-3 pr-4">
                        <Badge
                          variant={
                            p.paymentStatus === "paid" ? "success" : "warning"
                          }
                        >
                          {p.paymentStatus}
                        </Badge>
                      </td>
                      <td className="py-3 pr-4 text-xs">
                        {p.prescriptionRestricted ? (
                          <span className="inline-flex items-center gap-1 text-slate-500">
                            <Lock className="h-3 w-3" /> Restricted
                          </span>
                        ) : p.prescription ? (
                          <Badge variant="default">Recorded</Badge>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-3 text-right font-bold text-[#0b1f3a]">
                        {formatINR(p.totalAmount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
