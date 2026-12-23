"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Lock, Mail, ShieldCheck } from "lucide-react";
import { AmbaLogo } from "@/components/brand/amba-logo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("owner@ambaoptician.in");
  const [password, setPassword] = useState("AmbaOwner@2026");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Login failed");
        return;
      }
      toast.success(`Welcome back, ${data.user.fullName}`);
      router.push("/dashboard");
      router.refresh();
    } catch {
      toast.error("Unable to sign in");
    } finally {
      setLoading(false);
    }
  };

  const fillRole = (roleEmail: string, rolePass: string) => {
    setEmail(roleEmail);
    setPassword(rolePass);
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-slate-50 via-blue-50/40 to-slate-100 p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <AmbaLogo showTagline />
        </div>

        <Card className="border-slate-200/90 shadow-lg shadow-slate-200/50">
          <CardHeader className="space-y-1">
            <CardTitle className="text-xl text-[#0b1f3a]">
              Sign in to your store
            </CardTitle>
            <CardDescription>
              Customer Relationship & WhatsApp Automation Platform
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-700">
                  Work Email
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="pl-9"
                    placeholder="owner@ambaoptician.in"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-700">
                    Password
                  </label>
                  <Link
                    href="/forgot-password"
                    className="text-xs font-medium text-[#1d63ed] hover:underline"
                  >
                    Forgot password?
                  </Link>
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="pl-9"
                    placeholder="••••••••"
                  />
                </div>
              </div>

              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? "Signing in..." : "Sign In"}
              </Button>
            </form>

            <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[#0b1f3a]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#1d63ed]" />
                Demo Accounts (Local / Development)
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    fillRole("owner@ambaoptician.in", "AmbaOwner@2026")
                  }
                  className="rounded-md border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-medium text-slate-700 hover:border-[#1d63ed] hover:text-[#1d63ed] cursor-pointer"
                >
                  Owner
                </button>
                <button
                  type="button"
                  onClick={() =>
                    fillRole("manager@ambaoptician.in", "AmbaManager@2026")
                  }
                  className="rounded-md border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-medium text-slate-700 hover:border-[#1d63ed] hover:text-[#1d63ed] cursor-pointer"
                >
                  Manager
                </button>
                <button
                  type="button"
                  onClick={() =>
                    fillRole("staff@ambaoptician.in", "AmbaStaff@2026")
                  }
                  className="rounded-md border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-medium text-slate-700 hover:border-[#1d63ed] hover:text-[#1d63ed] cursor-pointer"
                >
                  Staff
                </button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
