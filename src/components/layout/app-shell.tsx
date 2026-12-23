"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Bell,
  CalendarClock,
  ChevronRight,
  FileText,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  Search,
  Settings,
  ShoppingBag,
  Users,
  UserCog,
  Workflow,
  X,
  FlaskConical,
} from "lucide-react";
import { AmbaLogo } from "@/components/brand/amba-logo";
import { Badge } from "@/components/ui/badge";
import { useRealtimeStream } from "@/lib/realtime/use-realtime";
import { cn } from "@/lib/utils";
import type { SessionUser } from "@/lib/auth/session";

const NAV_GROUPS = [
  {
    label: "Core CRM",
    items: [
      { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { href: "/customers", label: "Customers", icon: Users },
      { href: "/purchases", label: "Purchases", icon: ShoppingBag },
      { href: "/reminders", label: "Reminders", icon: CalendarClock },
    ],
  },
  {
    label: "Automation & WhatsApp",
    items: [
      { href: "/automations", label: "Automations", icon: Workflow },
      { href: "/campaigns", label: "Campaigns", icon: Megaphone },
      { href: "/conversations", label: "Messages", icon: MessageSquare },
      { href: "/templates", label: "Templates", icon: FileText },
    ],
  },
  {
    label: "Insights & Store",
    items: [
      { href: "/analytics", label: "Analytics", icon: BarChart3 },
      { href: "/notifications", label: "Notifications", icon: Bell },
      { href: "/staff", label: "Staff & Roles", icon: UserCog },
      { href: "/settings", label: "Settings", icon: Settings },
    ],
  },
];

export function AppShell({
  user,
  children,
}: {
  user: SessionUser;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  const refreshNotifications = () => {
    fetch("/api/notifications")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && typeof d.unreadCount === "number") {
          setUnreadNotifications(d.unreadCount);
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    refreshNotifications();
  }, [pathname]);

  const { connected: liveConnected } = useRealtimeStream((type) => {
    if (type === "notification:new" || type === "message:new") {
      refreshNotifications();
    }
  });

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    router.push(`/customers?q=${encodeURIComponent(searchQuery.trim())}`);
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  };

  const segments = pathname.split("/").filter(Boolean);

  const SidebarContent = (
    <div className="flex h-full flex-col bg-[#0b1f3a] text-slate-200">
      <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
        <Link href="/dashboard" onClick={() => setMobileOpen(false)}>
          <AmbaLogo light />
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1 text-slate-400 hover:bg-white/10 lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              {group.label}
            </p>
            <nav className="space-y-0.5">
              {group.items.map((item) => {
                const active =
                  pathname === item.href ||
                  pathname.startsWith(`${item.href}/`);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      "flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                      active
                        ? "bg-[#1d63ed] text-white shadow-sm"
                        : "text-slate-300 hover:bg-white/10 hover:text-white"
                    )}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4 shrink-0" />
                      {item.label}
                    </span>
                    {item.href === "/notifications" && unreadNotifications > 0 && (
                      <span className="rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold text-[#0b1f3a]">
                        {unreadNotifications}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>
        ))}
      </div>

      <div className="border-t border-white/10 p-3">
        <div className="rounded-lg bg-white/5 p-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-white truncate">
              {user.fullName}
            </span>
            <Badge
              variant="default"
              className="border-blue-400/30 bg-blue-500/20 text-blue-200 capitalize text-[10px]"
            >
              {user.role}
            </Badge>
          </div>
          <p className="mt-0.5 truncate text-[11px] text-slate-400">
            {user.email}
          </p>
          <button
            type="button"
            onClick={handleLogout}
            className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-md border border-white/10 bg-white/5 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block">{SidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-64">{SidebarContent}</aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex flex-1 flex-col min-w-0">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur lg:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <nav
              aria-label="Breadcrumb"
              className="hidden items-center gap-1.5 text-xs text-slate-500 sm:flex"
            >
              <Link href="/dashboard" className="hover:text-[#0b1f3a]">
                Amba Optician
              </Link>
              {segments.map((seg, i) => (
                <React.Fragment key={`${seg}-${i}`}>
                  <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                  <span className="capitalize font-medium text-[#0b1f3a]">
                    {seg.replace(/-/g, " ")}
                  </span>
                </React.Fragment>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <form onSubmit={handleSearch} className="relative hidden md:block">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search customer or phone..."
                className="h-9 w-60 rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs text-[#0b1f3a] placeholder:text-slate-400 focus:border-[#1d63ed] focus:bg-white focus:outline-none"
              />
            </form>

            <Link
              href="/settings/whatsapp"
              className="hidden items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-800 sm:inline-flex"
              title="Real-time SSE stream connected"
            >
              <span
                className={cn(
                  "h-2 w-2 rounded-full",
                  liveConnected ? "bg-emerald-500 animate-pulse" : "bg-slate-400"
                )}
              />
              {liveConnected ? "Live Sync" : "Connecting"}
            </Link>

            <Link
              href="/settings/whatsapp"
              className="hidden items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-800 sm:inline-flex"
              title="WhatsApp Test Mode uses MockWhatsAppProvider"
            >
              <FlaskConical className="h-3.5 w-3.5" />
              Test Mode
            </Link>

            <Link
              href="/notifications"
              className="relative rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadNotifications > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#1d63ed] text-[10px] font-bold text-white">
                  {unreadNotifications}
                </span>
              )}
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6">{children}</main>
      </div>
    </div>
  );
}
