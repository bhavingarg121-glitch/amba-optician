import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { getDemoDb, saveDemoDb } from "@/lib/db/demo-store";
import {
  createReminderTaskInDb,
  listRemindersFromDb,
} from "@/lib/db/supabase-ops-extra";
import { isProductionEnv, isSupabaseConfigured } from "@/lib/env";
import { generateId } from "@/lib/utils";

export async function GET() {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (isSupabaseConfigured()) {
    return NextResponse.json(await listRemindersFromDb(session.storeId));
  }
  if (isProductionEnv()) {
    return NextResponse.json({ error: "Database is not configured for production" }, { status: 503 });
  }

  const db = getDemoDb();
  const lensReminders = db.customers
    .filter((c) => c.nextLensReminderDate && c.status !== "archived")
    .sort(
      (a, b) =>
        new Date(a.nextLensReminderDate!).getTime() -
        new Date(b.nextLensReminderDate!).getTime()
    );

  const now = new Date();
  const birthdays = db.customers.filter((c) => {
    if (!c.dateOfBirth || c.status === "archived") return false;
    return Number(c.dateOfBirth.split("-")[1]) === now.getMonth() + 1;
  });

  return NextResponse.json({
    tasks: db.tasks,
    lensReminders,
    birthdays,
    customers: db.customers.filter((c) => c.status !== "archived"),
  });
}

export async function POST(request: Request) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json()) as {
    customerId?: string;
    title?: string;
    dueDate?: string;
  };

  if (!body.customerId || !body.title || !body.dueDate) {
    return NextResponse.json(
      { error: "Customer, title, and due date are required" },
      { status: 400 }
    );
  }

  if (isSupabaseConfigured()) {
    const task = await createReminderTaskInDb(session.storeId, session.id, {
      customerId: body.customerId,
      title: body.title,
      dueDate: body.dueDate,
    });
    return NextResponse.json({ task }, { status: 201 });
  }
  if (isProductionEnv()) {
    return NextResponse.json({ error: "Database is not configured for production" }, { status: 503 });
  }

  const db = getDemoDb();
  const customer = db.customers.find((c) => c.id === body.customerId);
  if (!customer) {
    return NextResponse.json({ error: "Customer not found" }, { status: 404 });
  }

  const task = {
    id: generateId("task"),
    storeId: db.store.id,
    customerId: customer.id,
    customerName: customer.fullName,
    title: body.title,
    dueDate: body.dueDate,
    status: "pending" as const,
    assignedStaffId: session.id,
    source: "manual_schedule",
    createdAt: new Date().toISOString(),
  };

  db.tasks.unshift(task);
  saveDemoDb(db);
  return NextResponse.json({ task }, { status: 201 });
}

export async function PATCH(request: Request) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json()) as {
    id?: string;
    status?: "pending" | "completed" | "cancelled";
  };

  const db = getDemoDb();
  const task = db.tasks.find((t) => t.id === body.id);
  if (!task) {
    return NextResponse.json({ error: "Task not found" }, { status: 404 });
  }
  if (body.status) task.status = body.status;
  saveDemoDb(db);
  return NextResponse.json({ task });
}
