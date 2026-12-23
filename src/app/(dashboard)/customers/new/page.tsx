"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/input";
import { customerCreateSchema } from "@/lib/validation/schemas";

type FormValues = z.input<typeof customerCreateSchema>;

export default function NewCustomerPage() {
  const router = useRouter();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(customerCreateSchema),
    defaultValues: {
      preferredLanguage: "English",
      status: "new",
      marketingConsent: false, // Unchecked by default per privacy requirement
      consentSource: "in_store_registration",
      tags: [],
    },
  });

  const onSubmit = async (values: FormValues) => {
    const res = await fetch("/api/customers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error ?? "Failed to register customer");
      return;
    }
    toast.success(`Registered ${data.customer.fullName} (${data.customer.customerCode})`);
    router.push(`/customers/${data.customer.id}`);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex items-center gap-3">
        <Link href="/customers">
          <Button variant="outline" size="sm">
            <ArrowLeft className="h-4 w-4" />
            Back
          </Button>
        </Link>
        <div>
          <h1 className="text-xl font-bold text-[#0b1f3a]">
            Register New Customer
          </h1>
          <p className="text-xs text-slate-500">
            Create a customer profile at Amba Optician with explicit DPDP consent tracking.
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Customer Information</CardTitle>
          <CardDescription>
            Required fields are marked. Gender and email are optional.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  Full Name *
                </label>
                <Input {...register("fullName")} placeholder="e.g., Aarav Mehta" />
                {errors.fullName && (
                  <p className="text-xs text-rose-600">{errors.fullName.message}</p>
                )}
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  WhatsApp Phone Number *
                </label>
                <Input
                  {...register("whatsappPhone")}
                  placeholder="+91 98250 11223"
                />
                {errors.whatsappPhone && (
                  <p className="text-xs text-rose-600">
                    {errors.whatsappPhone.message}
                  </p>
                )}
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  Email (Optional)
                </label>
                <Input {...register("email")} type="email" placeholder="name@example.com" />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  Date of Birth (Optional)
                </label>
                <Input {...register("dateOfBirth")} type="date" />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  Gender (Optional)
                </label>
                <Select {...register("gender")}>
                  <option value="">Prefer not to specify</option>
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                  <option value="Other">Other</option>
                </Select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  Preferred Language
                </label>
                <Select {...register("preferredLanguage")}>
                  <option value="English">English</option>
                  <option value="Hindi">Hindi</option>
                  <option value="Gujarati">Gujarati</option>
                </Select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700">
                Address (Optional)
              </label>
              <Input {...register("address")} placeholder="Area, City" />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700">
                Staff Notes
              </label>
              <Textarea
                {...register("staffNotes")}
                placeholder="Frame preferences, lens comfort notes..."
              />
            </div>

            {/* Explicit Marketing Consent Box — Unchecked by Default */}
            <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4">
              <div className="flex items-start gap-3">
                <input
                  id="marketingConsent"
                  type="checkbox"
                  {...register("marketingConsent")}
                  className="mt-1 h-4 w-4 rounded border-slate-300 text-[#1d63ed] focus:ring-[#1d63ed]"
                />
                <div className="space-y-1">
                  <label
                    htmlFor="marketingConsent"
                    className="flex items-center gap-1.5 text-sm font-semibold text-[#0b1f3a] cursor-pointer"
                  >
                    <ShieldCheck className="h-4 w-4 text-[#1d63ed]" />
                    Explicit WhatsApp Marketing Consent
                  </label>
                  <p className="text-xs text-slate-600">
                    I agree to receive WhatsApp service reminders, lens care tips, and promotional offers from Amba Optician. I can reply STOP anytime to opt out. (Consent Version: v1.0-DPDP-2026)
                  </p>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Link href="/customers">
                <Button type="button" variant="outline">
                  Cancel
                </Button>
              </Link>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? "Registering..." : "Register Customer"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
