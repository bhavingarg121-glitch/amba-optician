"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/states";
import { formatINR } from "@/lib/utils";
import type { Customer, ProductCategory } from "@/types/domain";

interface ItemDraft {
  category: ProductCategory;
  productName: string;
  brand: string;
  frameDetails: string;
  lensDetails: string;
  lensType: string;
  lensCoating: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  replacementReminderDays: number;
}

function NewPurchaseFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [customerId, setCustomerId] = useState(
    searchParams.get("customerId") ?? ""
  );
  const [invoiceNumber, setInvoiceNumber] = useState(
    () => `AMB-INV-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`
  );
  const [purchaseDate, setPurchaseDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [paymentStatus, setPaymentStatus] = useState<"paid" | "partial" | "pending">("paid");
  const [warrantyInfo, setWarrantyInfo] = useState("1 Year Frame & Coating Warranty");
  const [notes, setNotes] = useState("");
  const [includeRx, setIncludeRx] = useState(false);
  const [rx, setRx] = useState({
    rightEyeSph: "",
    rightEyeCyl: "",
    rightEyeAxis: "",
    leftEyeSph: "",
    leftEyeCyl: "",
    leftEyeAxis: "",
    pupillaryDistance: "",
  });

  const [items, setItems] = useState<ItemDraft[]>([
    {
      category: "spectacles",
      productName: "",
      brand: "",
      frameDetails: "",
      lensDetails: "",
      lensType: "Single Vision",
      lensCoating: "Blue-Cut Anti-Glare",
      quantity: 1,
      unitPrice: 4500,
      discount: 0,
      replacementReminderDays: 180,
    },
  ]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetch("/api/customers")
      .then((r) => r.json())
      .then((d) => {
        setCustomers(d.customers ?? []);
        if (!customerId && d.customers?.length) {
          setCustomerId(d.customers[0].id);
        }
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateItem = (idx: number, patch: Partial<ItemDraft>) => {
    setItems((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item))
    );
  };

  const addItem = () => {
    setItems((prev) => [
      ...prev,
      {
        category: "prescription_lenses",
        productName: "",
        brand: "",
        frameDetails: "",
        lensDetails: "",
        lensType: "Single Vision",
        lensCoating: "Anti-Glare",
        quantity: 1,
        unitPrice: 2000,
        discount: 0,
        replacementReminderDays: 180,
      },
    ]);
  };

  const removeItem = (idx: number) => {
    if (items.length === 1) return;
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const totalAmount = items.reduce(
    (sum, i) => sum + Math.max(0, i.unitPrice * i.quantity - i.discount),
    0
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/purchases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId,
          invoiceNumber,
          purchaseDate: new Date(purchaseDate).toISOString(),
          paymentStatus,
          warrantyInfo,
          notes,
          prescription: includeRx ? rx : null,
          items,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to record purchase");
        return;
      }
      toast.success(
        `Purchase ${data.purchase.invoiceNumber} recorded & follow-up automations triggered!`
      );
      router.push(`/customers/${customerId}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex items-center gap-3">
        <Link href="/purchases">
          <Button variant="outline" size="sm">
            <ArrowLeft className="h-4 w-4" />
            Purchases
          </Button>
        </Link>
        <div>
          <h1 className="text-xl font-bold text-[#0b1f3a]">Record Purchase</h1>
          <p className="text-xs text-slate-500">
            Automatically updates lifetime spend, lens reminder date, and triggers post-purchase WhatsApp workflows.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <Card>
          <CardHeader>
            <CardTitle>Invoice & Customer Details</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2 space-y-1">
              <label className="text-xs font-medium text-slate-700">Customer *</label>
              <Select
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                required
              >
                <option value="">Select customer...</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName} ({c.whatsappPhone})
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700">Invoice # *</label>
              <Input
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700">Purchase Date *</label>
              <Input
                type="date"
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700">Payment Status</label>
              <Select
                value={paymentStatus}
                onChange={(e) =>
                  setPaymentStatus(e.target.value as "paid" | "partial" | "pending")
                }
              >
                <option value="paid">Paid</option>
                <option value="partial">Partial</option>
                <option value="pending">Pending</option>
              </Select>
            </div>
            <div className="sm:col-span-3 space-y-1">
              <label className="text-xs font-medium text-slate-700">Warranty Info</label>
              <Input
                value={warrantyInfo}
                onChange={(e) => setWarrantyInfo(e.target.value)}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Products & Optical Specifications</CardTitle>
              <CardDescription>Add one or more frames, lenses, or accessories</CardDescription>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={addItem}>
              <Plus className="h-4 w-4" />
              Add Item
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            {items.map((item, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#0b1f3a]">
                    Item #{idx + 1}
                  </span>
                  {items.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeItem(idx)}
                      className="text-rose-600 hover:text-rose-700"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-700">Category</label>
                    <Select
                      value={item.category}
                      onChange={(e) =>
                        updateItem(idx, {
                          category: e.target.value as ProductCategory,
                        })
                      }
                    >
                      <option value="spectacles">Spectacles</option>
                      <option value="frames">Frames</option>
                      <option value="prescription_lenses">Prescription Lenses</option>
                      <option value="contact_lenses">Contact Lenses</option>
                      <option value="sunglasses">Sunglasses</option>
                      <option value="accessories">Accessories</option>
                      <option value="other">Other</option>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-700">Product Name *</label>
                    <Input
                      required
                      value={item.productName}
                      onChange={(e) =>
                        updateItem(idx, { productName: e.target.value })
                      }
                      placeholder="e.g., Titan Rimless + Crizal"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-700">Brand</label>
                    <Input
                      value={item.brand}
                      onChange={(e) => updateItem(idx, { brand: e.target.value })}
                      placeholder="Essilor / Ray-Ban / Titan"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-700">Lens Type</label>
                    <Input
                      value={item.lensType}
                      onChange={(e) => updateItem(idx, { lensType: e.target.value })}
                      placeholder="Progressive / Single Vision"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-700">Lens Coating</label>
                    <Input
                      value={item.lensCoating}
                      onChange={(e) =>
                        updateItem(idx, { lensCoating: e.target.value })
                      }
                      placeholder="Blue-Cut Anti-Glare"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-700">
                      Reminder Interval (Days)
                    </label>
                    <Input
                      type="number"
                      min={7}
                      max={730}
                      value={item.replacementReminderDays}
                      onChange={(e) =>
                        updateItem(idx, {
                          replacementReminderDays: Number(e.target.value) || 180,
                        })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-700">Qty</label>
                    <Input
                      type="number"
                      min={1}
                      value={item.quantity}
                      onChange={(e) =>
                        updateItem(idx, { quantity: Number(e.target.value) || 1 })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-700">Unit Price (₹)</label>
                    <Input
                      type="number"
                      min={0}
                      value={item.unitPrice}
                      onChange={(e) =>
                        updateItem(idx, { unitPrice: Number(e.target.value) || 0 })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-700">Discount (₹)</label>
                    <Input
                      type="number"
                      min={0}
                      value={item.discount}
                      onChange={(e) =>
                        updateItem(idx, { discount: Number(e.target.value) || 0 })
                      }
                    />
                  </div>
                </div>
              </div>
            ))}

            <div className="flex items-center justify-between border-t border-slate-200 pt-3">
              <span className="text-sm font-medium text-slate-600">
                Total Payable Amount
              </span>
              <span className="text-xl font-bold text-[#0b1f3a]">
                {formatINR(totalAmount)}
              </span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Prescription Details (Access-Restricted)</CardTitle>
                <CardDescription>
                  Optional — visible only to Store Owner & authorized optometrists
                </CardDescription>
              </div>
              <input
                type="checkbox"
                checked={includeRx}
                onChange={(e) => setIncludeRx(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-[#1d63ed]"
              />
            </div>
          </CardHeader>
          {includeRx && (
            <CardContent className="grid gap-3 sm:grid-cols-4">
              <Input
                placeholder="OD (Right) SPH"
                value={rx.rightEyeSph}
                onChange={(e) => setRx({ ...rx, rightEyeSph: e.target.value })}
              />
              <Input
                placeholder="OD CYL"
                value={rx.rightEyeCyl}
                onChange={(e) => setRx({ ...rx, rightEyeCyl: e.target.value })}
              />
              <Input
                placeholder="OD Axis"
                value={rx.rightEyeAxis}
                onChange={(e) => setRx({ ...rx, rightEyeAxis: e.target.value })}
              />
              <Input
                placeholder="PD (e.g. 63mm)"
                value={rx.pupillaryDistance}
                onChange={(e) =>
                  setRx({ ...rx, pupillaryDistance: e.target.value })
                }
              />
              <Input
                placeholder="OS (Left) SPH"
                value={rx.leftEyeSph}
                onChange={(e) => setRx({ ...rx, leftEyeSph: e.target.value })}
              />
              <Input
                placeholder="OS CYL"
                value={rx.leftEyeCyl}
                onChange={(e) => setRx({ ...rx, leftEyeCyl: e.target.value })}
              />
              <Input
                placeholder="OS Axis"
                value={rx.leftEyeAxis}
                onChange={(e) => setRx({ ...rx, leftEyeAxis: e.target.value })}
              />
            </CardContent>
          )}
        </Card>

        <Card>
          <CardContent className="pt-5 space-y-3">
            <Textarea
              placeholder="Internal purchase notes..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Link href="/purchases">
                <Button type="button" variant="outline">
                  Cancel
                </Button>
              </Link>
              <Button type="submit" disabled={submitting}>
                {submitting ? "Recording..." : "Save Purchase & Trigger Follow-ups"}
              </Button>
            </div>
          </CardContent>
        </Card>
      </form>
    </div>
  );
}

export default function NewPurchasePage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <NewPurchaseFormContent />
    </Suspense>
  );
}
