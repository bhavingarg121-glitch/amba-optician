import React from "react";
import Link from "next/link";
import {
  Bot,
  Building2,
  Lock,
  MessageSquare,
  ShieldCheck,
  UserCog,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const SETTINGS_SECTIONS = [
  {
    href: "/settings/whatsapp",
    title: "WhatsApp Cloud API & Coexistence",
    description:
      "Configure Meta WABA ID, Phone Number ID, Webhook verification, Test Mode, and Coexistence eligibility.",
    icon: MessageSquare,
  },
  {
    href: "/settings/ai",
    title: "AI Copilot & Live RAG Engine",
    description:
      "Connect Gemini / Groq / OpenAI APIs, test live RAG retrieval over store & purchase data, and toggle auto-reply.",
    icon: Bot,
  },
  {
    href: "/settings/store",
    title: "Store Profile & Automation Timing",
    description:
      "Business hours, Asia/Kolkata timezone, quiet hours, frequency caps, and default lens reminder days.",
    icon: Building2,
  },
  {
    href: "/settings/consent",
    title: "DPDP Consent & Suppression List",
    description:
      "Configure opt-in consent wording/version and manage STOP / opt-out suppression records.",
    icon: ShieldCheck,
  },
  {
    href: "/settings/security",
    title: "Security, Audit Logs & Data Export",
    description:
      "Review staff audit trail, prescription access controls, and CSV data export.",
    icon: Lock,
  },
  {
    href: "/staff",
    title: "Staff & Role Permissions",
    description: "Manage Owner, Manager, and Staff accounts.",
    icon: UserCog,
  },
];

export default function SettingsHubPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0b1f3a]">Settings</h1>
        <p className="text-sm text-slate-500">
          Configure Amba Optician store profile, WhatsApp Business Cloud API, privacy, and security.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {SETTINGS_SECTIONS.map((s) => {
          const Icon = s.icon;
          return (
            <Link key={s.href} href={s.href}>
              <Card className="h-full transition-all hover:border-[#1d63ed] hover:shadow-md">
                <CardHeader>
                  <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-[#1d63ed]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <CardTitle className="text-base">{s.title}</CardTitle>
                  <CardDescription>{s.description}</CardDescription>
                </CardHeader>
                <CardContent>
                  <span className="text-xs font-semibold text-[#1d63ed]">
                    Configure →
                  </span>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
