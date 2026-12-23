"use client";

import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { Plus, Shield, UserCog } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/states";
import type { StaffMember, UserRole } from "@/types/domain";

export default function StaffPage() {
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<UserRole>("staff");
  const [canViewRx, setCanViewRx] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/staff");
      const d = await res.json();
      setStaff(d.staff ?? []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetch("/api/staff")
      .then((r) => r.json())
      .then((d) => setStaff(d.staff ?? []))
      .finally(() => setLoading(false));
  }, []);

  const addStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/staff", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName,
        email,
        phone,
        role,
        canViewPrescriptions: canViewRx,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      toast.error(d.error ?? "Failed to add staff");
      return;
    }
    toast.success(`Added ${d.member.fullName}`);
    setFullName("");
    setEmail("");
    setPhone("");
    load();
  };

  const toggleRx = async (m: StaffMember) => {
    const res = await fetch("/api/staff", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: m.id,
        canViewPrescriptions: !m.canViewPrescriptions,
      }),
    });
    if (!res.ok) {
      const d = await res.json();
      toast.error(d.error ?? "Only Store Owner can change permissions");
      return;
    }
    toast.success("Prescription permission updated");
    load();
  };

  if (loading) return <Skeleton className="h-64 w-full" />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0b1f3a]">Staff & Roles</h1>
        <p className="text-sm text-slate-500">
          Role-based access control for Owner, Manager, and Store Staff.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Plus className="h-4 w-4 text-[#1d63ed]" />
            Add Team Member (Owner Only)
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={addStaff} className="grid gap-3 sm:grid-cols-5">
            <Input
              required
              placeholder="Full Name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
            <Input
              required
              type="email"
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <Input
              required
              placeholder="Phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
            <Select
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
            >
              <option value="staff">Staff</option>
              <option value="manager">Manager</option>
              <option value="owner">Owner</option>
            </Select>
            <Button type="submit">Add Staff</Button>
          </form>
          <label className="mt-2 inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={canViewRx}
              onChange={(e) => setCanViewRx(e.target.checked)}
            />
            Allow viewing restricted customer prescriptions
          </label>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserCog className="h-4 w-4 text-[#1d63ed]" />
            Amba Optician Team
          </CardTitle>
          <CardDescription>
            Staff permissions enforce server-side API authorization
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {staff.map((m) => (
            <div
              key={m.id}
              className="flex flex-col gap-2 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-[#0b1f3a]">{m.fullName}</span>
                  <Badge variant="navy" className="capitalize">
                    {m.role}
                  </Badge>
                  <Badge variant={m.isActive ? "success" : "neutral"}>
                    {m.isActive ? "Active" : "Disabled"}
                  </Badge>
                </div>
                <p className="text-xs text-slate-500">
                  {m.email} • {m.phone}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => toggleRx(m)}
                  disabled={m.role === "owner"}
                >
                  <Shield className="h-3.5 w-3.5" />
                  {m.canViewPrescriptions || m.role === "owner"
                    ? "Rx Access: Allowed"
                    : "Rx Access: Restricted"}
                </Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
