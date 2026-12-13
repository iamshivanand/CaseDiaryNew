"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  ShieldAlert,
  LayoutDashboard,
  Users,
  Building2,
  CreditCard,
  Radio,
  BellRing,
  Database,
  ExternalLink,
  ArrowRightLeft,
  LogOut,
  ChevronRight,
  Menu,
  X,
  Activity,
  HardDrive,
  HeartHandshake,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { ThemeToggle } from "./ThemeToggle";

export function SuperAdminNavigation() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const currentTab = searchParams.get("tab") || "overview";
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems = [
    {
      id: "overview",
      label: "Executive Overview",
      icon: LayoutDashboard,
      color: "text-amber-500 dark:text-amber-400",
      description: "Platform KPIs, ARR & MRR",
    },
    {
      id: "users",
      label: "Advocate Directory",
      icon: Users,
      color: "text-blue-500 dark:text-blue-400",
      description: "Lawyers & Bar Council Badges",
    },
    {
      id: "chambers",
      label: "Chambers & Plans",
      icon: Building2,
      color: "text-purple-500 dark:text-purple-400",
      description: "Plan Overrides & Quotas",
    },
    {
      id: "payments",
      label: "Razorpay Ledger",
      icon: CreditCard,
      color: "text-emerald-500 dark:text-emerald-400",
      description: "Online & Offline Transactions",
    },
    {
      id: "security",
      label: "Concurrency & Devices",
      icon: Radio,
      color: "text-sky-500 dark:text-sky-400",
      description: "Live Web & Mobile Sessions",
    },
    {
      id: "broadcast",
      label: "Announcements",
      icon: BellRing,
      color: "text-rose-500 dark:text-rose-400",
      description: "In-App Notice Broadcast",
    },
    {
      id: "community",
      label: "Community & Aid",
      icon: HeartHandshake,
      color: "text-amber-500 dark:text-amber-400",
      description: "Aid Approvals, Polls & UPI",
    },
  ];

  const handleTabClick = (tabId: string) => {
    router.push(`/superadmin?tab=${tabId}`);
    setMobileOpen(false);
  };

  return (
    <>
      {/* Mobile Top Bar */}
      <div className="md:hidden flex items-center justify-between px-4 py-3 bg-white/95 dark:bg-slate-950/95 border-b border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white sticky top-0 z-50 backdrop-blur-md">
        <div className="flex items-center space-x-2.5">
          <div className="w-8 h-8 rounded-xl bg-amber-500/15 dark:bg-amber-500/20 border border-amber-500/30 dark:border-amber-500/40 flex items-center justify-center text-amber-600 dark:text-amber-400">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-1.5">
              SuperAdmin
              <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-500/15 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 font-mono font-semibold">
                CONSOLE
              </span>
            </div>
          </div>
        </div>

        <button
          onClick={() => setMobileOpen(!mobileOpen)}
          className="p-2 rounded-xl text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-900 border border-slate-200 dark:border-slate-800 transition-colors"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Desktop / Mobile Drawer Sidebar */}
      <aside
        className={`fixed md:sticky top-0 left-0 z-40 h-screen w-72 bg-white dark:bg-slate-950 border-r border-slate-200 dark:border-slate-800/80 flex flex-col justify-between transition-transform duration-200 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
        }`}
      >
        <div className="flex flex-col flex-1 overflow-y-auto p-4 space-y-6">
          {/* Header Brand */}
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800/80 pb-4">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-500/15 dark:bg-linear-to-br dark:from-amber-500/20 dark:via-amber-500/10 dark:to-transparent border border-amber-500/30 flex items-center justify-center text-amber-600 dark:text-amber-400 shadow-sm shadow-amber-500/10">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <div>
                <div className="text-base font-extrabold tracking-tight text-slate-900 dark:text-white flex items-center gap-1.5">
                  Advocase
                  <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-amber-500/15 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                    Master
                  </span>
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">Platform SuperAdmin</div>
              </div>
            </div>

            <button
              onClick={() => setMobileOpen(false)}
              className="md:hidden text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* SuperAdmin Navigation Links */}
          <div className="space-y-1">
            <div className="px-3 pb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              SuperAdmin Suite
            </div>
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = currentTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => handleTabClick(item.id)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left transition-all group ${
                    active
                      ? "bg-amber-500/10 dark:bg-amber-500/15 border border-amber-500/30 text-amber-800 dark:text-white font-semibold shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100/80 dark:hover:bg-slate-900/60"
                  }`}
                >
                  <div className="flex items-center space-x-3">
                    <span
                      className={`p-1.5 rounded-lg transition-colors ${
                        active
                          ? "bg-amber-500/20 text-amber-600 dark:text-amber-300"
                          : "bg-slate-100 dark:bg-slate-900 text-slate-500 dark:text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200"
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </span>
                    <div>
                      <div className="text-xs font-semibold leading-none mb-0.5 text-slate-800 dark:text-slate-200 group-hover:text-slate-950 dark:group-hover:text-white">
                        {item.label}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-500 group-hover:text-slate-600 dark:group-hover:text-slate-400">
                        {item.description}
                      </div>
                    </div>
                  </div>
                  {active && <ChevronRight className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />}
                </button>
              );
            })}
          </div>

          {/* Infrastructure Direct Links */}
          <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800/80">
            <div className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Infrastructure
            </div>

            <a
              href="http://localhost:5050"
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-between px-3 py-2 rounded-xl text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-900 border border-transparent hover:border-slate-200 dark:hover:border-slate-800 transition-all"
            >
              <div className="flex items-center space-x-2.5">
                <Database className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                <span className="font-medium">pgAdmin 4 (DB Console)</span>
              </div>
              <ExternalLink className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
            </a>

            <div className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800/80 text-[11px] space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  PostgreSQL 16
                </span>
                <span className="text-emerald-600 dark:text-emerald-400 font-semibold">:5432 Online</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <HardDrive className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  Next.js REST API
                </span>
                <span className="text-blue-600 dark:text-blue-400 font-semibold">:3000 Active</span>
              </div>
            </div>
          </div>

          {/* Workspace Switcher */}
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800/80">
            <Link
              href="/"
              className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-900 hover:bg-slate-200/80 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white transition-all text-xs font-semibold group shadow-xs"
            >
              <div className="flex items-center space-x-2.5">
                <ArrowRightLeft className="w-4 h-4 text-amber-500 dark:text-amber-400 group-hover:rotate-180 transition-transform duration-300" />
                <span>Switch to Advocate View</span>
              </div>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
            </Link>
          </div>
        </div>

        {/* Footer: User Profile & Actions */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800/80 bg-slate-50/80 dark:bg-slate-950/90 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-linear-to-tr from-amber-600 to-amber-400 text-slate-950 font-bold flex items-center justify-center text-xs shadow-xs">
                {user?.name ? user.name[0].toUpperCase() : "S"}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  {user?.name || "Shiv (SuperAdmin)"}
                </div>
                <div className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold">Platform Master</div>
              </div>
            </div>

            <ThemeToggle />
          </div>

          <button
            onClick={logout}
            className="w-full flex items-center justify-center space-x-2 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 hover:bg-rose-50 dark:hover:bg-rose-500/10 border border-slate-200 dark:border-slate-800 hover:border-rose-300 dark:hover:border-rose-500/30 text-slate-600 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 text-xs font-medium transition-all shadow-xs"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>
    </>
  );
}
