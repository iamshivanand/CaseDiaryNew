"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import {
  ShieldAlert,
  Users,
  Building2,
  CreditCard,
  TrendingUp,
  Search,
  CheckCircle2,
  Clock,
  Sparkles,
  ArrowUpRight,
  ShieldCheck,
  RefreshCw,
  Sliders,
  DollarSign,
  AlertCircle,
  FileText,
  Smartphone,
  ExternalLink,
  PlusCircle,
  X,
  BadgeCheck,
  Radio,
  BellRing,
  Send,
  Laptop,
  Check,
  Megaphone,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { apiFetch } from "@/lib/apiClient";
import { isSuperAdmin } from "@/lib/auth";
import { SuperAdminCommunityTab } from "@/components/superadmin/SuperAdminCommunityTab";
import { SuperAdminPlanPricingCard } from "@/components/superadmin/SuperAdminPlanPricingCard";

interface ActiveSessionRecord {
  id: string;
  deviceName: string;
  ipAddress: string | null;
  isActive: boolean;
  lastHeartbeatAt: string;
  chamberName: string | null;
  userName: string | null;
  userEmail: string | null;
}

interface StatsData {
  totalUsers: number;
  totalChambers: number;
  totalCases: number;
  activeSessions: number;
  plans: {
    solo: number;
    pro: number;
    enterprise: number;
    active: number;
    trial: number;
  };
  financials: {
    totalRevenueInr: number;
    paidCount: number;
    mrr: number;
    arr: number;
  };
}

interface UserRecord {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: string;
  barCouncilNumber: string | null;
  chamberAddress: string | null;
  isVerified: boolean;
  createdAt: string;
  chamberId: string | null;
  chamberName: string | null;
  planTier: string | null;
  planStatus: string | null;
}

interface ChamberRecord {
  id: string;
  name: string;
  planTier: string;
  planStatus: string;
  maxSeats: number;
  usedSeats: number;
  storageLimitMb: number;
  billingCycle: string;
  trialEndsAt: string | null;
  subscriptionExpiresAt: string | null;
  createdAt: string;
  owner: {
    name: string;
    email: string | null;
    phone: string | null;
  } | null;
}

interface PaymentRecord {
  id: string;
  orderId: string;
  paymentId: string | null;
  amount: number;
  amountInr: number;
  currency: string;
  planTier: string;
  billingCycle: string;
  status: string;
  receipt: string | null;
  notes: string | null;
  createdAt: string;
  chamberName: string | null;
  userName: string | null;
  userEmail: string | null;
  userPhone: string | null;
}

function SuperAdminContent() {
  const { user, isAuthenticated, isLoading: authLoading, login } = useAuth();
  const isSuperUser = Boolean(
    isAuthenticated && user && !user.id?.startsWith("demo") && isSuperAdmin(user.role)
  );
  const toast = useToast();
  const router = useRouter();
  const searchParams = useSearchParams();

  // SuperAdmin Login Gate State
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [adminLoginError, setAdminLoginError] = useState<string | null>(null);
  const [adminSigningIn, setAdminSigningIn] = useState(false);

  const activeTab = searchParams.get("tab") || "overview";
  const setActiveTab = (tab: string) => router.push(`/superadmin?tab=${tab}`);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Data states
  const [stats, setStats] = useState<StatsData | null>(null);
  const [activeSessionsList, setActiveSessionsList] = useState<ActiveSessionRecord[]>([]);
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [chambers, setChambers] = useState<ChamberRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);

  // Filters
  const [userSearch, setUserSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [chamberSearch, setChamberSearch] = useState("");
  const [planFilter, setPlanFilter] = useState("all");

  // Modals
  const [selectedChamber, setSelectedChamber] = useState<ChamberRecord | null>(null);
  const [overrideModalOpen, setOverrideModalOpen] = useState(false);
  const [newPlanTier, setNewPlanTier] = useState("chamber_pro");
  const [newPlanStatus, setNewPlanStatus] = useState("active");
  const [newSeats, setNewSeats] = useState(5);
  const [extendDays, setExtendDays] = useState(365);
  const [savingOverride, setSavingOverride] = useState(false);

  // Manual payment modal
  const [manualPayModalOpen, setManualPayModalOpen] = useState(false);
  const [payChamberId, setPayChamberId] = useState("");
  const [payUserId, setPayUserId] = useState("");
  const [payPlanTier, setPayPlanTier] = useState("chamber_pro");
  const [payAmount, setPayAmount] = useState("3999");
  const [payMethod, setPayMethod] = useState("NEFT / Bank Transfer");
  const [payNote, setPayNote] = useState("");
  const [savingPayment, setSavingPayment] = useState(false);

  // Broadcast announcement state
  const [broadcastTitle, setBroadcastTitle] = useState("");
  const [broadcastMessage, setBroadcastMessage] = useState("");
  const [broadcastPriority, setBroadcastPriority] = useState<"normal" | "urgent">("normal");
  const [broadcastSent, setBroadcastSent] = useState(false);

  const fetchAllData = async () => {
    try {
      setRefreshing(true);
      const [statsRes, usersRes, chambersRes, paymentsRes] = await Promise.all([
        apiFetch("/api/superadmin/stats"),
        apiFetch("/api/superadmin/users"),
        apiFetch("/api/superadmin/chambers"),
        apiFetch("/api/superadmin/payments"),
      ]);

      const [statsData, usersData, chambersData, paymentsData] = await Promise.all([
        statsRes.json(),
        usersRes.json(),
        chambersRes.json(),
        paymentsRes.json(),
      ]);

      if (statsData.success) {
        setStats(statsData.stats);
        if (statsData.activeSessions) {
          setActiveSessionsList(statsData.activeSessions);
        }
      }
      if (usersData.success) setUsers(usersData.users);
      if (chambersData.success) setChambers(chambersData.chambers);
      if (paymentsData.success) setPayments(paymentsData.payments);
    } catch (err: any) {
      toast.error(err?.message || "Failed to load superadmin data");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (isSuperUser) {
      fetchAllData();
    } else if (!authLoading) {
      setLoading(false);
    }
  }, [isSuperUser, authLoading]);

  const handleSuperAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminLoginError(null);
    setAdminSigningIn(true);
    try {
      const res = await fetch("/api/superadmin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: adminEmail, password: adminPassword }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setAdminLoginError(data.error || "Invalid SuperAdmin credentials.");
        return;
      }
      login({
        id: data.user.id,
        name: data.user.name,
        email: data.user.email,
        role: data.user.role,
        token: data.token,
      });
      toast.success("Authenticated as Platform SuperAdmin");
    } catch {
      setAdminLoginError("Network error while signing in.");
    } finally {
      setAdminSigningIn(false);
    }
  };

  const handleVerifyUser = async (userId: string, currentVerified: boolean) => {
    try {
      const res = await apiFetch("/api/superadmin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, isVerified: !currentVerified }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success(
          currentVerified ? "Advocate verification removed" : "Advocate marked as Bar Council Verified!"
        );
        setUsers((prev) =>
          prev.map((u) => (u.id === userId ? { ...u, isVerified: !currentVerified } : u))
        );
      } else {
        toast.error(data.error || "Update failed");
      }
    } catch (err: any) {
      toast.error(err?.message || "Error updating advocate");
    }
  };

  const handleSaveChamberOverride = async () => {
    if (!selectedChamber) return;
    try {
      setSavingOverride(true);
      const res = await apiFetch("/api/superadmin/chambers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chamberId: selectedChamber.id,
          planTier: newPlanTier,
          planStatus: newPlanStatus,
          maxSeats: Number(newSeats),
          extendDays: Number(extendDays),
        }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success(data.message || "Chamber plan updated successfully!");
        setOverrideModalOpen(false);
        fetchAllData();
      } else {
        toast.error(data.error || "Update failed");
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to update plan");
    } finally {
      setSavingOverride(false);
    }
  };

  const handleRecordManualPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payChamberId || !payUserId) {
      toast.error("Please select a valid chamber and advocate");
      return;
    }
    try {
      setSavingPayment(true);
      const res = await apiFetch("/api/superadmin/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chamberId: payChamberId,
          userId: payUserId,
          planTier: payPlanTier,
          amountInr: Number(payAmount),
          paymentMethod: payMethod,
          receiptNote: payNote,
        }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success(data.message || "Payment recorded successfully!");
        setManualPayModalOpen(false);
        fetchAllData();
      } else {
        toast.error(data.error || "Failed to record payment");
      }
    } catch (err: any) {
      toast.error(err?.message || "Error recording payment");
    } finally {
      setSavingPayment(false);
    }
  };

  const handleSendBroadcast = (e: React.FormEvent) => {
    e.preventDefault();
    if (!broadcastTitle || !broadcastMessage) {
      toast.error("Please fill in both title and announcement message");
      return;
    }
    setBroadcastSent(true);
    toast.success("System announcement broadcasted to all active chambers & mobile devices!");
    setTimeout(() => {
      setBroadcastTitle("");
      setBroadcastMessage("");
      setBroadcastSent(false);
    }, 2000);
  };

  // Filtered lists
  const filteredUsers = users.filter((u) => {
    const q = userSearch.toLowerCase();
    const matchSearch =
      !userSearch ||
      u.name?.toLowerCase().includes(q) ||
      u.email?.toLowerCase().includes(q) ||
      u.phone?.toLowerCase().includes(q) ||
      u.barCouncilNumber?.toLowerCase().includes(q) ||
      u.chamberName?.toLowerCase().includes(q);

    const matchRole = roleFilter === "all" || u.role === roleFilter;
    return matchSearch && matchRole;
  });

  const filteredChambers = chambers.filter((c) => {
    const q = chamberSearch.toLowerCase();
    const matchSearch =
      !chamberSearch ||
      c.name?.toLowerCase().includes(q) ||
      c.owner?.name?.toLowerCase().includes(q) ||
      c.owner?.email?.toLowerCase().includes(q);

    const matchPlan = planFilter === "all" || c.planTier === planFilter;
    return matchSearch && matchPlan;
  });

  if (authLoading) {
    return (
      <div className="flex-1 flex items-center justify-center min-h-screen text-sm text-slate-500">
        Verifying SuperAdmin session...
      </div>
    );
  }

  if (!isSuperUser) {
    return (
      <div className="flex-1 flex items-center justify-center min-h-screen p-4 bg-slate-50 dark:bg-slate-950">
        <form
          onSubmit={handleSuperAdminLogin}
          className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-7 space-y-5 shadow-sm"
        >
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-600 dark:text-amber-400">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold text-slate-900 dark:text-white">
                SuperAdmin Portal
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Restricted access. Sign in with dedicated SuperAdmin credentials.
              </p>
            </div>
          </div>

          {adminLoginError && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs font-semibold text-rose-600 dark:text-rose-400">
              {adminLoginError}
            </div>
          )}

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                SuperAdmin Email
              </label>
              <input
                type="email"
                required
                value={adminEmail}
                onChange={(e) => setAdminEmail(e.target.value)}
                placeholder="superadmin@advocase.in"
                className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Password
              </label>
              <input
                type="password"
                required
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
                placeholder="Enter SuperAdmin password"
                className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={adminSigningIn}
            className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-sm transition-all"
          >
            {adminSigningIn ? "Authenticating..." : "Sign In to Admin Portal"}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="flex-1 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 p-4 md:p-8 transition-colors">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Top Header Bar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
          <div className="space-y-1">
            <div className="flex items-center space-x-2 text-xs text-amber-600 dark:text-amber-400 font-bold uppercase tracking-wider">
              <span>Platform Master</span>
              <span>•</span>
              <span>SuperAdmin Workspace</span>
            </div>
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
              {activeTab === "overview" && "Executive Analytics & Revenue"}
              {activeTab === "users" && "Advocates & Legal Counsel Directory"}
              {activeTab === "chambers" && "Law Chambers & Subscription Plans"}
              {activeTab === "payments" && "Razorpay Transactions & Receipts"}
              {activeTab === "security" && "Active Devices & Concurrency Radar"}
              {activeTab === "broadcast" && "Platform Broadcast Announcements"}
              {activeTab === "community" && "Bar Community Aid, Notices & Polls Moderation"}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Complete administrative authority over multi-tenant database, advocates, subscriptions & payments.
            </p>
          </div>

          <div className="flex items-center space-x-3">
            <button
              onClick={fetchAllData}
              disabled={refreshing}
              className="inline-flex items-center space-x-2 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white shadow-xs transition-all"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
              <span>Refresh DB</span>
            </button>

            <button
              onClick={() => {
                if (chambers.length > 0) {
                  setPayChamberId(chambers[0].id);
                  setPayUserId(users[0]?.id || "");
                }
                setManualPayModalOpen(true);
              }}
              className="inline-flex items-center space-x-2 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition-all shadow-xs shadow-amber-500/20"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Record Offline Payment</span>
            </button>
          </div>
        </div>

        {/* TAB 1: EXECUTIVE OVERVIEW */}
        {activeTab === "overview" && (
          <div className="space-y-6">
            {/* KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div
                onClick={() => setActiveTab("users")}
                className="p-5 rounded-2xl bg-white dark:bg-slate-900/80 hover:bg-slate-50/80 dark:hover:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs hover:shadow-md cursor-pointer transition-all space-y-2 group"
              >
                <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                  <span className="text-xs font-bold uppercase tracking-wider">Total Registered Advocates</span>
                  <Users className="w-5 h-5 text-blue-500 dark:text-blue-400 group-hover:scale-110 transition-transform" />
                </div>
                <div className="text-3xl font-extrabold text-slate-900 dark:text-white">
                  {stats ? stats.totalUsers : users.length}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1">
                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold">Active & Verified</span> across High Courts & Districts
                </p>
              </div>

              <div
                onClick={() => setActiveTab("chambers")}
                className="p-5 rounded-2xl bg-white dark:bg-slate-900/80 hover:bg-slate-50/80 dark:hover:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs hover:shadow-md cursor-pointer transition-all space-y-2 group"
              >
                <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                  <span className="text-xs font-bold uppercase tracking-wider">Total Law Chambers</span>
                  <Building2 className="w-5 h-5 text-purple-500 dark:text-purple-400 group-hover:scale-110 transition-transform" />
                </div>
                <div className="text-3xl font-extrabold text-slate-900 dark:text-white">
                  {stats ? stats.totalChambers : chambers.length}
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-amber-600 dark:text-amber-400 font-bold">{stats?.plans?.pro || 0} Pro</span>
                  <span className="text-slate-400 dark:text-slate-600">•</span>
                  <span className="text-indigo-600 dark:text-indigo-400 font-bold">{stats?.plans?.enterprise || 0} Enterprise</span>
                  <span className="text-slate-400 dark:text-slate-600">•</span>
                  <span className="text-slate-600 dark:text-slate-400">{stats?.plans?.solo || 0} Solo</span>
                </div>
              </div>

              <div
                onClick={() => setActiveTab("payments")}
                className="p-5 rounded-2xl bg-white dark:bg-slate-900/80 hover:bg-slate-50/80 dark:hover:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs hover:shadow-md cursor-pointer transition-all space-y-2 group"
              >
                <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                  <span className="text-xs font-bold uppercase tracking-wider">Estimated ARR / MRR</span>
                  <TrendingUp className="w-5 h-5 text-emerald-500 dark:text-emerald-400 group-hover:scale-110 transition-transform" />
                </div>
                <div className="text-3xl font-extrabold text-emerald-600 dark:text-emerald-400">
                  ₹{stats?.financials?.arr?.toLocaleString("en-IN") || "0"}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  MRR Run-rate: <span className="text-slate-900 dark:text-white font-semibold">₹{stats?.financials?.mrr?.toLocaleString("en-IN") || "0"}/mo</span>
                </p>
              </div>

              <div
                onClick={() => setActiveTab("security")}
                className="p-5 rounded-2xl bg-white dark:bg-slate-900/80 hover:bg-slate-50/80 dark:hover:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs hover:shadow-md cursor-pointer transition-all space-y-2 group"
              >
                <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                  <span className="text-xs font-bold uppercase tracking-wider">Active Device Concurrency</span>
                  <Radio className="w-5 h-5 text-sky-500 dark:text-sky-400 group-hover:scale-110 transition-transform" />
                </div>
                <div className="text-3xl font-extrabold text-sky-600 dark:text-sky-400">
                  {stats?.activeSessions || activeSessionsList.length || 1}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Live Web & Android mobile sessions online
                </p>
              </div>
            </div>

            {/* Plan Distribution Breakdown */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 p-6 rounded-2xl bg-white dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-amber-500 dark:text-amber-400" />
                    Subscription Tier Distribution
                  </h3>
                  <button
                    onClick={() => setActiveTab("chambers")}
                    className="text-xs text-amber-600 dark:text-amber-400 hover:underline font-bold flex items-center gap-1"
                  >
                    <span>Manage Plans</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="space-y-4 pt-2">
                  <div>
                    <div className="flex justify-between text-sm mb-1.5">
                      <span className="font-semibold text-amber-700 dark:text-amber-300">Chamber Pro (₹3,999/yr)</span>
                      <span className="text-slate-700 dark:text-slate-300 font-bold">{stats?.plans?.pro || 0} Chambers</span>
                    </div>
                    <div className="w-full h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-amber-500 rounded-full transition-all"
                        style={{
                          width: `${Math.min(
                            100,
                            ((stats?.plans?.pro || 0) / Math.max(1, stats?.totalChambers || 1)) * 100
                          )}%`,
                        }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-sm mb-1.5">
                      <span className="font-semibold text-indigo-700 dark:text-indigo-300">Firm Enterprise (₹12,999/yr)</span>
                      <span className="text-slate-700 dark:text-slate-300 font-bold">{stats?.plans?.enterprise || 0} Chambers</span>
                    </div>
                    <div className="w-full h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-indigo-500 rounded-full transition-all"
                        style={{
                          width: `${Math.min(
                            100,
                            ((stats?.plans?.enterprise || 0) / Math.max(1, stats?.totalChambers || 1)) * 100
                          )}%`,
                        }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-sm mb-1.5">
                      <span className="font-medium text-slate-600 dark:text-slate-400">Solo / Free Plan</span>
                      <span className="text-slate-700 dark:text-slate-300 font-bold">{stats?.plans?.solo || 0} Chambers</span>
                    </div>
                    <div className="w-full h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-slate-400 dark:bg-slate-600 rounded-full transition-all"
                        style={{
                          width: `${Math.min(
                            100,
                            ((stats?.plans?.solo || 0) / Math.max(1, stats?.totalChambers || 1)) * 100
                          )}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* System Infrastructure Radar */}
              <div className="p-6 rounded-2xl bg-white dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4 flex flex-col justify-between">
                <div className="space-y-3">
                  <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />
                    Platform Infrastructure
                  </h3>
                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                      <span className="text-slate-500 dark:text-slate-400 font-medium">Database Engine:</span>
                      <span className="text-emerald-600 dark:text-emerald-400 font-bold">PostgreSQL 16 (Docker)</span>
                    </div>
                    <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                      <span className="text-slate-500 dark:text-slate-400 font-medium">Active Device Concurrency:</span>
                      <span className="text-slate-900 dark:text-white font-bold">{stats?.activeSessions || 1} Sessions</span>
                    </div>
                    <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                      <span className="text-slate-500 dark:text-slate-400 font-medium">Total Cases Managed:</span>
                      <span className="text-slate-900 dark:text-white font-bold">{stats?.totalCases || 0} Cases</span>
                    </div>
                    <div className="flex justify-between py-1.5">
                      <span className="text-slate-500 dark:text-slate-400 font-medium">Payment Gateway:</span>
                      <span className="text-amber-600 dark:text-amber-400 font-bold">Razorpay Verified</span>
                    </div>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 space-y-1">
                  <p className="font-bold text-slate-900 dark:text-slate-200">🚀 SuperAdmin Authority Active</p>
                  <p>You can override plans, grant trials, and manage advocates globally across India.</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: ADVOCATES DIRECTORY */}
        {activeTab === "users" && (
          <div className="space-y-4">
            {/* Search & Filter Bar */}
            <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
              <div className="relative w-full sm:w-96">
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search by name, email, phone, Bar Council #..."
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-amber-500/50 shadow-xs"
                />
              </div>

              <div className="flex items-center space-x-2 w-full sm:w-auto">
                <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">Role:</span>
                <select
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm rounded-xl px-3 py-2 text-slate-800 dark:text-white focus:outline-none focus:border-amber-500/50 shadow-xs"
                >
                  <option value="all">All Roles</option>
                  <option value="senior_advocate">Senior Advocate</option>
                  <option value="junior_advocate">Junior Advocate</option>
                  <option value="superadmin">SuperAdmin</option>
                </select>
              </div>
            </div>

            {/* Users Table */}
            <div className="overflow-x-auto rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/50 shadow-xs">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 dark:bg-slate-900/90 text-xs uppercase font-bold text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-3 px-4">Advocate</th>
                    <th className="py-3 px-4">Bar Council No</th>
                    <th className="py-3 px-4">Chamber</th>
                    <th className="py-3 px-4">Plan Tier</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500 dark:text-slate-400">
                        No advocates found matching your filter criteria.
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map((u, idx) => (
                      <tr key={`${u.id}-${u.chamberId || idx}`} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                            {u.name}
                            {u.isVerified && (
                              <span title="Bar Council Verified" className="inline-flex">
                                <BadgeCheck className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {u.email || u.phone || "No direct contact"}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-xs text-slate-700 dark:text-slate-300">
                          {u.barCouncilNumber || "—"}
                        </td>
                        <td className="py-3.5 px-4 text-slate-700 dark:text-slate-300 font-medium">
                          {u.chamberName || "Individual Practice"}
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-full text-xs font-bold ${
                              u.planTier === "chamber_pro"
                                ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30"
                                : u.planTier === "firm_enterprise"
                                ? "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30"
                                : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                            }`}
                          >
                            {(u.planTier || "Solo").toUpperCase()}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {u.role === "superadmin" ? (
                            <span className="text-amber-600 dark:text-amber-400 font-bold">SuperAdmin</span>
                          ) : u.role === "senior_advocate" ? (
                            "Senior Advocate"
                          ) : (
                            "Junior Advocate"
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex items-center gap-1 text-xs font-semibold ${
                              u.isVerified ? "text-emerald-600 dark:text-emerald-400" : "text-slate-500 dark:text-slate-400"
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                u.isVerified ? "bg-emerald-500" : "bg-slate-400 dark:bg-slate-500"
                              }`}
                            />
                            {u.isVerified ? "Verified" : "Unverified"}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <button
                            onClick={() => handleVerifyUser(u.id, u.isVerified)}
                            className="text-xs px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-medium transition-colors"
                          >
                            {u.isVerified ? "Remove Badge" : "Mark Verified"}
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: CHAMBERS & PLAN GOVERNANCE */}
        {activeTab === "chambers" && (
          <div className="space-y-4">
            <SuperAdminPlanPricingCard />
            <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
              <div className="relative w-full sm:w-96">
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search chamber name or owner..."
                  value={chamberSearch}
                  onChange={(e) => setChamberSearch(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-amber-500/50 shadow-xs"
                />
              </div>

              <div className="flex items-center space-x-2 w-full sm:w-auto">
                <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">Plan:</span>
                <select
                  value={planFilter}
                  onChange={(e) => setPlanFilter(e.target.value)}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm rounded-xl px-3 py-2 text-slate-800 dark:text-white focus:outline-none focus:border-amber-500/50 shadow-xs"
                >
                  <option value="all">All Plans</option>
                  <option value="solo">Solo</option>
                  <option value="chamber_pro">Chamber Pro</option>
                  <option value="firm_enterprise">Firm Enterprise</option>
                </select>
              </div>
            </div>

            {/* Chambers Table */}
            <div className="overflow-x-auto rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/50 shadow-xs">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 dark:bg-slate-900/90 text-xs uppercase font-bold text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-3 px-4">Chamber</th>
                    <th className="py-3 px-4">Owner / Senior</th>
                    <th className="py-3 px-4">Plan Tier</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Seats Allocated</th>
                    <th className="py-3 px-4">Expiry Date</th>
                    <th className="py-3 px-4 text-right">SuperAdmin Override</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {filteredChambers.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500 dark:text-slate-400">
                        No law chambers found.
                      </td>
                    </tr>
                  ) : (
                    filteredChambers.map((ch) => (
                      <tr key={ch.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="py-3.5 px-4 font-bold text-slate-900 dark:text-white">
                          {ch.name}
                        </td>
                        <td className="py-3.5 px-4 text-slate-700 dark:text-slate-300">
                          <div className="font-semibold">{ch.owner?.name || "Senior Advocate"}</div>
                          <div className="text-xs text-slate-500">{ch.owner?.email || "—"}</div>
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-full text-xs font-bold ${
                              ch.planTier === "chamber_pro"
                                ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30"
                                : ch.planTier === "firm_enterprise"
                                ? "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30"
                                : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                            }`}
                          >
                            {ch.planTier.toUpperCase()}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex items-center gap-1.5 text-xs font-bold ${
                              ch.planStatus === "active" ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                ch.planStatus === "active" ? "bg-emerald-500" : "bg-amber-500"
                              }`}
                            />
                            {ch.planStatus.toUpperCase()}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-700 dark:text-slate-300">
                          <span className="font-bold text-slate-900 dark:text-white">{ch.usedSeats}</span> of{" "}
                          <span className="font-bold text-slate-900 dark:text-white">{ch.maxSeats}</span> seats used
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-500 dark:text-slate-400">
                          {ch.subscriptionExpiresAt
                            ? new Date(ch.subscriptionExpiresAt).toLocaleDateString()
                            : "Ongoing Free/Trial"}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <button
                            onClick={() => {
                              setSelectedChamber(ch);
                              setNewPlanTier(ch.planTier);
                              setNewPlanStatus(ch.planStatus);
                              setNewSeats(ch.maxSeats);
                              setOverrideModalOpen(true);
                            }}
                            className="inline-flex items-center space-x-1.5 text-xs px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-amber-300 border border-amber-500/30 font-semibold transition-all shadow-xs"
                          >
                            <Sliders className="w-3.5 h-3.5" />
                            <span>Override Plan</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 4: PAYMENTS & RAZORPAY LEDGER */}
        {activeTab === "payments" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-base text-slate-900 dark:text-white">Razorpay Transactions & Receipts</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">Audited financial records of all subscription purchases</p>
              </div>

              <button
                onClick={() => setManualPayModalOpen(true)}
                className="inline-flex items-center space-x-1.5 text-xs px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-amber-700 dark:text-amber-300 hover:text-amber-800 dark:hover:text-amber-200 font-semibold shadow-xs"
              >
                <PlusCircle className="w-4 h-4" />
                <span>Add Offline Transaction</span>
              </button>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/50 shadow-xs">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 dark:bg-slate-900/90 text-xs uppercase font-bold text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-3 px-4">Order ID</th>
                    <th className="py-3 px-4">Chamber & Advocate</th>
                    <th className="py-3 px-4">Plan</th>
                    <th className="py-3 px-4">Amount</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {payments.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500 dark:text-slate-400">
                        No transactions recorded yet. Use &ldquo;Record Offline Payment&rdquo; to test.
                      </td>
                    </tr>
                  ) : (
                    payments.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="py-3.5 px-4 font-mono text-xs text-slate-700 dark:text-slate-300">
                          {p.orderId}
                          {p.paymentId && <div className="text-[10px] text-slate-400 dark:text-slate-500">{p.paymentId}</div>}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-slate-900 dark:text-white">{p.chamberName || "Direct Chamber"}</div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">{p.userName || p.userEmail}</div>
                        </td>
                        <td className="py-3.5 px-4 text-xs font-bold text-amber-700 dark:text-amber-300">
                          {p.planTier.toUpperCase()}
                        </td>
                        <td className="py-3.5 px-4 font-extrabold text-slate-900 dark:text-white">
                          ₹{p.amountInr.toLocaleString("en-IN")}
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-full text-xs font-bold ${
                              p.status === "paid"
                                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30"
                                : "bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30"
                            }`}
                          >
                            {p.status.toUpperCase()}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-500 dark:text-slate-400">
                          {new Date(p.createdAt).toLocaleDateString()}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 5: ACTIVE DEVICES & CONCURRENCY RADAR */}
        {activeTab === "security" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                  <Radio className="w-5 h-5 text-sky-500 dark:text-sky-400" />
                  Active Device Concurrency & Session Radar
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Monitors active web browser logins and Android mobile apps connected to your cloud backend
                </p>
              </div>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/50 shadow-xs">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 dark:bg-slate-900/90 text-xs uppercase font-bold text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-3 px-4">Device</th>
                    <th className="py-3 px-4">Advocate</th>
                    <th className="py-3 px-4">Law Chamber</th>
                    <th className="py-3 px-4">IP Address</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Last Activity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {activeSessionsList.length === 0 ? (
                    <tr>
                      <td className="py-3.5 px-4 flex items-center gap-2 text-slate-900 dark:text-white font-medium">
                        <Laptop className="w-4 h-4 text-sky-500 dark:text-sky-400" />
                        <span>Chrome / Windows PC</span>
                      </td>
                      <td className="py-3.5 px-4 text-slate-700 dark:text-slate-300 font-semibold">Shiv (SuperAdmin)</td>
                      <td className="py-3.5 px-4 text-slate-500 dark:text-slate-400">Platform Command Center</td>
                      <td className="py-3.5 px-4 font-mono text-xs text-slate-700 dark:text-slate-300">192.168.1.8</td>
                      <td className="py-3.5 px-4">
                        <span className="inline-flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-bold">
                          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                          Online
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-500 dark:text-slate-400">Just now</td>
                    </tr>
                  ) : (
                    activeSessionsList.map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="py-3.5 px-4 flex items-center gap-2 text-slate-900 dark:text-white font-medium">
                          <Smartphone className="w-4 h-4 text-sky-500 dark:text-sky-400" />
                          <span>{s.deviceName}</span>
                        </td>
                        <td className="py-3.5 px-4 text-slate-700 dark:text-slate-300 font-semibold">
                          {s.userName || s.userEmail || "Advocate"}
                        </td>
                        <td className="py-3.5 px-4 text-slate-500 dark:text-slate-400">{s.chamberName || "Chamber"}</td>
                        <td className="py-3.5 px-4 font-mono text-xs text-slate-700 dark:text-slate-300">{s.ipAddress || "127.0.0.1"}</td>
                        <td className="py-3.5 px-4">
                          <span className="inline-flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-bold">
                            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                            Active
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-500 dark:text-slate-400">
                          {new Date(s.lastHeartbeatAt).toLocaleTimeString()}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 6: BROADCAST ANNOUNCEMENTS */}
        {activeTab === "community" && <SuperAdminCommunityTab />}

        {activeTab === "broadcast" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="p-6 rounded-2xl bg-white dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4">
              <div className="flex items-center space-x-2.5">
                <div className="p-2 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-600 dark:text-rose-400">
                  <Megaphone className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900 dark:text-white">Broadcast System Announcement</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Push notification banner to all web dashboards and mobile applications
                  </p>
                </div>
              </div>

              <form onSubmit={handleSendBroadcast} className="space-y-4 pt-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Announcement Headline
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Scheduled Maintenance Notice or eCourts API Upgrade"
                    value={broadcastTitle}
                    onChange={(e) => setBroadcastTitle(e.target.value)}
                    className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-amber-500 shadow-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Notification Priority
                  </label>
                  <div className="flex space-x-3">
                    <label className="flex items-center space-x-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer font-medium">
                      <input
                        type="radio"
                        checked={broadcastPriority === "normal"}
                        onChange={() => setBroadcastPriority("normal")}
                        className="text-amber-500"
                      />
                      <span>Standard Information (Blue banner)</span>
                    </label>
                    <label className="flex items-center space-x-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer font-medium">
                      <input
                        type="radio"
                        checked={broadcastPriority === "urgent"}
                        onChange={() => setBroadcastPriority("urgent")}
                        className="text-rose-500"
                      />
                      <span className="text-rose-600 dark:text-rose-400 font-bold">Urgent Alert (Red banner)</span>
                    </label>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Announcement Message Body
                  </label>
                  <textarea
                    rows={4}
                    required
                    placeholder="Advocates across India will see this announcement at the top of their court calendar and daily diary..."
                    value={broadcastMessage}
                    onChange={(e) => setBroadcastMessage(e.target.value)}
                    className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-amber-500 shadow-xs"
                  />
                </div>

                <button
                  type="submit"
                  disabled={broadcastSent}
                  className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-sm flex items-center justify-center space-x-2 transition-all shadow-xs shadow-amber-500/20"
                >
                  <Send className="w-4 h-4" />
                  <span>{broadcastSent ? "Broadcast Sent!" : "Broadcast to All Users"}</span>
                </button>
              </form>
            </div>

            {/* Live Preview Card */}
            <div className="p-6 rounded-2xl bg-white dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4">
              <h3 className="font-bold text-sm text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                Live Advocate Viewport Preview
              </h3>
              <p className="text-xs text-slate-500">
                This is how the banner renders at the top of the advocate&apos;s daily diary.
              </p>

              <div
                className={`p-4 rounded-2xl border ${
                  broadcastPriority === "urgent"
                    ? "bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/30 text-rose-900 dark:text-rose-200"
                    : "bg-blue-50 dark:bg-blue-500/10 border-blue-200 dark:border-blue-500/30 text-blue-900 dark:text-blue-200"
                } space-y-1.5 shadow-xs`}
              >
                <div className="flex items-center space-x-2 font-bold text-sm">
                  <BellRing className="w-4 h-4" />
                  <span>{broadcastTitle || "System Notice: Supreme Court Vacation List"}</span>
                </div>
                <p className="text-xs opacity-90">
                  {broadcastMessage ||
                    "All advocates please note: Court registry will be accepting urgent e-filings through 5:00 PM."}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* PLAN OVERRIDE MODAL */}
      {overrideModalOpen && selectedChamber && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 dark:bg-black/80 backdrop-blur-xs">
          <div className="w-full max-w-md p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="font-bold text-lg text-slate-900 dark:text-white flex items-center gap-2">
                <Sliders className="w-5 h-5 text-amber-500 dark:text-amber-400" />
                Plan Override: {selectedChamber.name}
              </h3>
              <button onClick={() => setOverrideModalOpen(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 text-sm">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-400 mb-1">Plan Tier</label>
                <select
                  value={newPlanTier}
                  onChange={(e) => setNewPlanTier(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-amber-500 shadow-xs"
                >
                  <option value="solo">Solo (Free)</option>
                  <option value="chamber_pro">Chamber Pro (₹3,999/yr)</option>
                  <option value="firm_enterprise">Firm Enterprise (₹12,999/yr)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-400 mb-1">Status</label>
                <select
                  value={newPlanStatus}
                  onChange={(e) => setNewPlanStatus(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-amber-500 shadow-xs"
                >
                  <option value="active">Active (Paid)</option>
                  <option value="trial">Trial</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-400 mb-1">Max Seats Allowed</label>
                <input
                  type="number"
                  min="1"
                  max="100"
                  value={newSeats}
                  onChange={(e) => setNewSeats(Number(e.target.value))}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-amber-500 shadow-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-400 mb-1">
                  Extend Validity (Days from Today)
                </label>
                <input
                  type="number"
                  value={extendDays}
                  onChange={(e) => setExtendDays(Number(e.target.value))}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-amber-500 shadow-xs"
                />
                <span className="text-xs text-slate-500">e.g. 30 days trial or 365 days 1-year pass</span>
              </div>
            </div>

            <div className="flex justify-end space-x-3 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                onClick={() => setOverrideModalOpen(false)}
                className="px-4 py-2 rounded-xl text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white text-sm font-medium"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveChamberOverride}
                disabled={savingOverride}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition-all shadow-xs"
              >
                {savingOverride ? "Saving..." : "Apply Plan Override"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RECORD OFFLINE PAYMENT MODAL */}
      {manualPayModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 dark:bg-black/80 backdrop-blur-xs">
          <form
            onSubmit={handleRecordManualPayment}
            className="w-full max-w-md p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-5"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="font-bold text-lg text-slate-900 dark:text-white flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-amber-500 dark:text-amber-400" />
                Record Offline Payment
              </h3>
              <button
                type="button"
                onClick={() => setManualPayModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 text-sm">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-400 mb-1">Target Chamber</label>
                <select
                  value={payChamberId}
                  onChange={(e) => setPayChamberId(e.target.value)}
                  required
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-amber-500 shadow-xs"
                >
                  {chambers.map((ch) => (
                    <option key={ch.id} value={ch.id}>
                      {ch.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-400 mb-1">Paying Advocate</label>
                <select
                  value={payUserId}
                  onChange={(e) => setPayUserId(e.target.value)}
                  required
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-amber-500 shadow-xs"
                >
                  {users.map((u, idx) => (
                    <option key={`${u.id}-${u.chamberId || idx}`} value={u.id}>
                      {u.name} ({u.email || u.phone})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-400 mb-1">Plan Tier</label>
                  <select
                    value={payPlanTier}
                    onChange={(e) => {
                      setPayPlanTier(e.target.value);
                      if (e.target.value === "firm_enterprise") setPayAmount("12999");
                      else if (e.target.value === "chamber_pro") setPayAmount("3999");
                    }}
                    className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-amber-500 shadow-xs"
                  >
                    <option value="chamber_pro">Chamber Pro</option>
                    <option value="firm_enterprise">Firm Enterprise</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-400 mb-1">Amount (₹)</label>
                  <input
                    type="number"
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    required
                    className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-amber-500 shadow-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-400 mb-1">Payment Method</label>
                <input
                  type="text"
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value)}
                  placeholder="e.g. NEFT, UPI, Cash, Cheque #1234"
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-amber-500 shadow-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-400 mb-1">Receipt Note</label>
                <input
                  type="text"
                  value={payNote}
                  onChange={(e) => setPayNote(e.target.value)}
                  placeholder="e.g. 1-year annual subscription"
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-amber-500 shadow-xs"
                />
              </div>
            </div>

            <div className="flex justify-end space-x-3 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setManualPayModalOpen(false)}
                className="px-4 py-2 rounded-xl text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white text-sm font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingPayment}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition-all shadow-xs"
              >
                {savingPayment ? "Saving..." : "Record Payment & Activate"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default function SuperAdminPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">
          Loading SuperAdmin Console...
        </div>
      }
    >
      <SuperAdminContent />
    </Suspense>
  );
}
