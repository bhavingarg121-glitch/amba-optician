"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { CalendarClock, CheckCircle2, Plus, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/states";
import { formatDateIST } from "@/lib/utils";
import type { Customer, FollowUpTask } from "@/types/domain";

export default function RemindersPage() {
  const [tasks, setTasks] = useState<FollowUpTask[]>([]);
  const [lensReminders, setLensReminders] = useState<Customer[]>([]);
  const [birthdays, setBirthdays] = useState<Customer[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);

  const [customerId, setCustomerId] = useState("");
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState(new Date().toISOString().slice(0, 10));

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/reminders");
      const d = await res.json();
      setTasks(d.tasks ?? []);
      setLensReminders(d.lensReminders ?? []);
      setBirthdays(d.birthdays ?? []);
      setCustomers(d.customers ?? []);
      if (!customerId && d.customers?.length) setCustomerId(d.customers[0].id);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetch("/api/reminders")
      .then((r) => r.json())
      .then((d) => {
        setTasks(d.tasks ?? []);
        setLensReminders(d.lensReminders ?? []);
        setBirthdays(d.birthdays ?? []);
        setCustomers(d.customers ?? []);
        if (d.customers?.length) setCustomerId(d.customers[0].id);
      })
      .finally(() => setLoading(false));
  }, []);

  const createTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/reminders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customerId,
        title,
        dueDate: new Date(dueDate).toISOString(),
      }),
    });
    if (res.ok) {
      toast.success("Follow-up reminder scheduled");
      setTitle("");
      load();
    }
  };

  const completeTask = async (id: string) => {
    const res = await fetch("/api/reminders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status: "completed" }),
    });
    if (res.ok) {
      toast.success("Task marked completed");
      load();
    }
  };

  if (loading) return <Skeleton className="h-96 w-full" />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0b1f3a]">
          Reminders & Follow-ups
        </h1>
        <p className="text-sm text-slate-500">
          Manage lens replacement schedules, birthdays, and staff follow-up tasks.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Plus className="h-4 w-4 text-[#1d63ed]" />
            Schedule Manual Follow-up
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={createTask} className="grid gap-3 sm:grid-cols-4">
            <Select
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
            >
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.fullName}
                </option>
              ))}
            </Select>
            <Input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Call for progressive lens fitting check"
              className="sm:col-span-2"
            />
            <div className="flex gap-2">
              <Input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
              <Button type="submit">Add</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Staff Follow-up Tasks</CardTitle>
            <CardDescription>Pending & completed tasks</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {tasks.map((t) => (
              <div
                key={t.id}
                className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 p-3"
              >
                <div>
                  <Link
                    href={`/customers/${t.customerId}`}
                    className="font-semibold text-[#0b1f3a] hover:underline"
                  >
                    {t.customerName}
                  </Link>
                  <p className="text-slate-600">{t.title}</p>
                  <p className="text-slate-400">Due {formatDateIST(t.dueDate)}</p>
                </div>
                {t.status === "pending" ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => completeTask(t.id)}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  </Button>
                ) : (
                  <Badge variant="success">Done</Badge>
                )}
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-[#1d63ed]" />
              Lens Replacement Schedule
            </CardTitle>
            <CardDescription>Configurable per product & customer</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {lensReminders.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 p-3"
              >
                <div>
                  <Link
                    href={`/customers/${c.id}`}
                    className="font-semibold text-[#0b1f3a] hover:underline"
                  >
                    {c.fullName}
                  </Link>
                  <p className="text-slate-500">{c.whatsappPhone}</p>
                </div>
                <Badge variant="warning">
                  {formatDateIST(c.nextLensReminderDate)}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-amber-500" />
              Birthdays This Month
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {birthdays.length === 0 ? (
              <p className="text-slate-500">No birthdays this month.</p>
            ) : (
              birthdays.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 p-3"
                >
                  <div>
                    <Link
                      href={`/customers/${c.id}`}
                      className="font-semibold text-[#0b1f3a] hover:underline"
                    >
                      {c.fullName}
                    </Link>
                    <p className="text-slate-500">
                      {c.marketingConsent ? "Opted in for offer" : "No marketing consent"}
                    </p>
                  </div>
                  <Badge>{c.dateOfBirth}</Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
