"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ShieldCheck,
  Sparkles,
  Users,
  CheckCircle2,
  Building,
  Zap,
  ArrowRight,
  ArrowLeft,
  UserCheck,
  UserPlus,
  Mail,
  Loader2,
  AlertCircle,
  Clock,
  RotateCcw,
  X,
  Phone,
  Briefcase,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { isSuperAdmin } from "@/lib/auth";
import { PLANS, PlanConfig, PlanTierId } from "@/lib/plans";
import { PlayStorePromoBanner } from "@/components/PlayStorePromoBanner";
import { useRazorpayCheckout } from "@/lib/useRazorpayCheckout";
import { apiFetch } from "@/lib/apiClient";

export function ChamberOnboardingModal() {
  const router = useRouter();
  const { user, isAuthenticated, login, logout, refreshProfile } = useAuth();
  const { language } = useLanguage();
  const { startCheckout, isProcessing } = useRazorpayCheckout();

  const [onboardingTab, setOnboardingTab] = useState<"create" | "join">(() => {
    if (typeof window !== "undefined") {
      try {
        const d = JSON.parse(localStorage.getItem("advocase_onboarding_draft") || "{}");
        if (d.onboardingTab === "join") return "join";
      } catch {}
    }
    return "create";
  });
  const [livePlans, setLivePlans] = useState<Record<PlanTierId, PlanConfig>>(PLANS);
  const [billingCycle, setBillingCycle] = useState<"monthly" | "yearly">(() => {
    if (typeof window !== "undefined") {
      try {
        const d = JSON.parse(localStorage.getItem("advocase_onboarding_draft") || "{}");
        if (d.billingCycle === "yearly") return "yearly";
      } catch {}
    }
    return "monthly";
  });

  // Create Chamber State
  const [selectedPlan, setSelectedPlan] = useState<"solo" | "chamber_pro" | "firm_enterprise">(() => {
    if (typeof window !== "undefined") {
      try {
        const d = JSON.parse(localStorage.getItem("advocase_onboarding_draft") || "{}");
        if (["solo", "chamber_pro", "firm_enterprise"].includes(d.selectedPlan)) return d.selectedPlan;
      } catch {}
    }
    return "solo";
  });
  const [chamberName, setChamberName] = useState(() => {
    if (typeof window !== "undefined") {
      try {
        const d = JSON.parse(localStorage.getItem("advocase_onboarding_draft") || "{}");
        if (typeof d.chamberName === "string") return d.chamberName;
      } catch {}
    }
    return "";
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    localStorage.setItem(
      "advocase_onboarding_draft",
      JSON.stringify({ onboardingTab, billingCycle, selectedPlan, chamberName })
    );
  }, [onboardingTab, billingCycle, selectedPlan, chamberName]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Join Chamber State
  const [joinForm, setJoinForm] = useState({
    seniorEmail: "",
    appliedRole: "Associate Advocate",
    barCouncilNumber: "",
    phone: "",
    assignedCourts: "Tis Hazari Courts, High Court",
    message: "",
  });
  const [joinSubmitting, setJoinSubmitting] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joinSuccess, setJoinSuccess] = useState<string | null>(null);

  // Pending Request State
  const [pendingRequest, setPendingRequest] = useState<any | null>(null);
  const [checkingPending, setCheckingPending] = useState(true);

  // Initialize chamber name from user name when available
  useEffect(() => {
    if (user?.name && !chamberName) {
      setChamberName(`${user.name}'s Law Chambers`);
    }
    if (user?.barCouncilNumber && !joinForm.barCouncilNumber) {
      setJoinForm((prev) => ({ ...prev, barCouncilNumber: user.barCouncilNumber || "" }));
    }
  }, [user?.name, user?.barCouncilNumber]);

  // Check for existing pending join request on load
  const fetchPendingRequest = async () => {
    try {
      const res = await apiFetch("/api/chamber/join-request");
      const data = await res.json();
      if (data.success && data.pendingRequest) {
        setPendingRequest(data.pendingRequest);
        setOnboardingTab("join");
      } else {
        setPendingRequest(null);
      }
    } catch (e) {
      console.warn("Could not check pending join requests:", e);
    } finally {
      setCheckingPending(false);
    }
  };

  useEffect(() => {
    fetch("/api/plans")
      .then((r) => r.json())
      .then((data) => {
        if (data.success && data.plans) setLivePlans(data.plans);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      fetchPendingRequest();
    }
  }, [isAuthenticated]);

  // Show only if authenticated, not SuperAdmin, not Demo, and user does not yet have an active paid chamber plan
  const isDemoUser =
    Boolean(user?.id?.startsWith("demo")) || user?.chamber?.id === "demo-chamber-id";
  const shouldShow =
    isAuthenticated &&
    !isSuperAdmin(user?.role) &&
    !isDemoUser &&
    (user?.needsChamberSetup === true ||
      !user?.chamber ||
      user?.chamber?.plan_status !== "active");

  if (!shouldShow) return null;

  const handleActivateChamber = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      // 1. Ensure chamber record exists (starts on solo until Razorpay payment completes)
      const res = await apiFetch("/api/chamber/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chamberName: chamberName.trim() || `${user?.name || "Advocate"}'s Law Chambers`,
          planTier: "solo",
          billingCycle,
        }),
      });

      const data = await res.json();
      if (res.status === 401) {
        logout();
        router.push("/auth/login");
        return;
      }
      if (!data.success) {
        setErrorMessage(data.error || "Failed to initialize chamber workspace. Please try again.");
        return;
      }

      const refreshedToken = data.token || data.user?.token;
      if (refreshedToken && typeof window !== "undefined") {
        localStorage.setItem("advocase_token", refreshedToken);
      }

      // 2. Launch Razorpay Test Checkout for the selected plan (₹99 Solo / Pro / Enterprise)
      await startCheckout({
        planTier: selectedPlan,
        billingCycle,
        onSuccess: async () => {
          localStorage.removeItem("advocase_onboarding_draft");
          if (data.user) login(data.user);
          await refreshProfile();
        },
      });
    } catch (err: any) {
      setErrorMessage("Network error during chamber activation. Please check your connection.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleJoinChamber = async (e: React.FormEvent) => {
    e.preventDefault();
    setJoinError(null);
    setJoinSuccess(null);

    if (!joinForm.seniorEmail.trim()) {
      setJoinError("Senior Advocate's email is required.");
      return;
    }

    setJoinSubmitting(true);
    try {
      const res = await apiFetch("/api/chamber/join-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(joinForm),
      });

      const data = await res.json();
      if (data.success) {
        setJoinSuccess(data.message);
        await fetchPendingRequest();
      } else {
        setJoinError(data.error || "Failed to submit chamber join request.");
      }
    } catch (err: any) {
      setJoinError("Network error submitting request. Please try again.");
    } finally {
      setJoinSubmitting(false);
    }
  };

  const handleWithdrawRequest = async () => {
    if (!confirm("Are you sure you want to withdraw this chamber join request?")) return;
    try {
      const res = await apiFetch("/api/chamber/join-request", { method: "DELETE" });
      const data = await res.json();
      if (data.success) {
        setPendingRequest(null);
        setJoinSuccess(null);
      }
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-md overflow-y-auto">
      <div className="relative w-full max-w-4xl bg-zinc-950 border border-zinc-800 rounded-3xl shadow-2xl overflow-hidden my-auto flex flex-col text-white">
        
        {/* Glow Header Accent */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-3/4 h-32 bg-amber-500/15 blur-3xl pointer-events-none rounded-full" />

        {/* Top Back / Navigation Bar */}
        <div className="relative z-10 flex items-center justify-between px-6 pt-5 pb-1 text-xs">
          <button
            type="button"
            onClick={() => {
              if (onboardingTab === "join" && !pendingRequest) {
                setOnboardingTab("create");
              } else {
                logout();
                router.push("/auth/login");
              }
            }}
            className="inline-flex items-center gap-1.5 text-zinc-400 hover:text-white font-semibold transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>
              {onboardingTab === "join" && !pendingRequest
                ? "Back to Plan Selection"
                : "Back to Sign In / Switch Account"}
            </span>
          </button>

          <Link
            href="/bare-acts"
            className="text-amber-400 hover:text-amber-300 font-semibold transition-colors"
          >
            Browse Free Tools →
          </Link>
        </div>

        {/* Top Header */}
        <div className="relative px-6 pt-3 pb-4 text-center space-y-2 border-b border-zinc-900">
          <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/25 text-amber-400 text-xs font-semibold tracking-wide uppercase">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Advocase Digital Legal Workspace</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
            {onboardingTab === "create"
              ? language === "en" ? "Setup Your Chamber Workspace" : "अपना कानूनी चेंबर सेटअप करें"
              : language === "en" ? "Join a Senior's Chamber" : "सीनियर अधिवक्ता के चेंबर से जुड़ें"}
          </h2>
          <p className="text-xs sm:text-sm text-zinc-400 max-w-xl mx-auto">
            {onboardingTab === "create"
              ? "Start as Chamber Head / Senior Advocate with your dedicated cloud workspace."
              : "Apply to your Senior Advocate's chamber to access shared cases, courtroom duties, and daily cause lists."}
          </p>

          {/* Flow Mode Switcher */}
          {!pendingRequest && (
            <div className="pt-3 flex justify-center">
              <div className="inline-flex p-1 rounded-2xl bg-zinc-900 border border-zinc-800 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setOnboardingTab("create")}
                  className={`px-4 py-2 rounded-xl transition-all cursor-pointer flex items-center space-x-2 ${
                    onboardingTab === "create"
                      ? "bg-amber-500 text-zinc-950 shadow-sm"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  <Building className="w-3.5 h-3.5" />
                  <span>I am a Senior Advocate (Create Chamber)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setOnboardingTab("join")}
                  className={`px-4 py-2 rounded-xl transition-all cursor-pointer flex items-center space-x-2 ${
                    onboardingTab === "join"
                      ? "bg-amber-500 text-zinc-950 shadow-sm"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>I am a Junior / Associate (Join Chamber)</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* TAB 1: PENDING JOIN REQUEST STATUS */}
        {pendingRequest ? (
          <div className="p-8 space-y-6 text-center max-w-lg mx-auto">
            <div className="w-16 h-16 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center mx-auto">
              <Clock className="w-8 h-8 animate-pulse" />
            </div>

            <div className="space-y-2">
              <h3 className="text-xl font-bold text-white">Join Request Pending Approval</h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                You have requested to join <strong>{pendingRequest.chamberName}</strong> as an <strong>{pendingRequest.appliedRole}</strong> under <strong>Adv. {pendingRequest.seniorName}</strong> ({pendingRequest.seniorEmail}).
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-zinc-900/80 border border-zinc-800 text-left text-xs space-y-2">
              <div className="flex justify-between text-zinc-400">
                <span>Chamber Name:</span>
                <span className="font-semibold text-white">{pendingRequest.chamberName}</span>
              </div>
              <div className="flex justify-between text-zinc-400">
                <span>Senior Advocate:</span>
                <span className="font-semibold text-white">{pendingRequest.seniorName}</span>
              </div>
              <div className="flex justify-between text-zinc-400">
                <span>Role Applied:</span>
                <span className="font-semibold text-amber-400">{pendingRequest.appliedRole}</span>
              </div>
              <div className="flex justify-between text-zinc-400">
                <span>Status:</span>
                <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400 font-bold uppercase text-[10px]">
                  Pending Senior Review
                </span>
              </div>
            </div>

            <div className="flex items-center justify-center space-x-3 pt-2">
              <button
                type="button"
                onClick={handleWithdrawRequest}
                className="px-4 py-2.5 rounded-xl border border-zinc-700 hover:bg-zinc-800 text-zinc-400 text-xs font-semibold transition-colors cursor-pointer"
              >
                Withdraw Request
              </button>
              <button
                type="button"
                onClick={refreshProfile}
                className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs flex items-center space-x-2 transition-all cursor-pointer shadow-sm"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Check Approval Status</span>
              </button>
            </div>
          </div>
        ) : onboardingTab === "join" ? (
          
          /* TAB 2: REQUEST TO JOIN SENIOR'S CHAMBER */
          <form onSubmit={handleJoinChamber} className="p-6 space-y-5 flex-1 overflow-y-auto">
            <div className="p-4 bg-amber-500/10 border border-amber-500/20 rounded-2xl text-xs text-amber-300 flex items-start space-x-3">
              <ShieldCheck className="w-4 h-4 shrink-0 text-amber-400 mt-0.5" />
              <span>
                Enter your Senior Advocate's login email. They will receive your request on their Chamber Team Dashboard where they can review your profile, confirm your role, and admit you in 1-click.
              </span>
            </div>

            {joinError && (
              <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl text-xs text-rose-400 flex items-center space-x-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{joinError}</span>
              </div>
            )}

            {joinSuccess && (
              <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-xs text-emerald-400 flex items-center space-x-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{joinSuccess}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-zinc-300 mb-1">
                  Senior Advocate's Email Address *
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-zinc-400 absolute left-3 top-2.5" />
                  <input
                    type="email"
                    required
                    value={joinForm.seniorEmail}
                    onChange={(e) => setJoinForm({ ...joinForm, seniorEmail: e.target.value })}
                    placeholder="e.g. adv.rajesh.sharma@delhibar.org"
                    className="w-full pl-9 pr-3 py-2 rounded-xl text-xs bg-zinc-900 border border-zinc-700 text-white placeholder-zinc-500 focus:outline-none focus:border-amber-400"
                  />
                </div>
                <p className="text-[11px] text-zinc-500 mt-1">
                  Ask your Senior Advocate for the exact email they used to sign in to Advocase.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-zinc-300 mb-1">
                  Role You Are Applying For
                </label>
                <select
                  value={joinForm.appliedRole}
                  onChange={(e) => setJoinForm({ ...joinForm, appliedRole: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl text-xs bg-zinc-900 border border-zinc-700 text-white focus:outline-none focus:border-amber-400"
                >
                  <option value="Associate Advocate">Associate Advocate</option>
                  <option value="Junior Advocate">Junior Advocate</option>
                  <option value="Senior Associate">Senior Associate</option>
                  <option value="Court Clerk / Munshi">Court Clerk / Munshi</option>
                  <option value="Legal Intern">Legal Intern</option>
                </select>
                <p className="text-[10px] text-zinc-500 mt-0.5">
                  Your Senior will confirm or adjust your role upon approval.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-zinc-300 mb-1">
                  Bar Council Enrollment No.
                </label>
                <input
                  type="text"
                  value={joinForm.barCouncilNumber}
                  onChange={(e) => setJoinForm({ ...joinForm, barCouncilNumber: e.target.value })}
                  placeholder="e.g. D/4590/2021"
                  className="w-full px-3 py-2 rounded-xl text-xs bg-zinc-900 border border-zinc-700 text-white placeholder-zinc-500 focus:outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-zinc-300 mb-1">
                  Phone (WhatsApp for Court Duty Sheets)
                </label>
                <div className="relative">
                  <Phone className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={joinForm.phone}
                    onChange={(e) => setJoinForm({ ...joinForm, phone: e.target.value })}
                    placeholder="+91 98765 43210"
                    className="w-full pl-8 pr-3 py-2 rounded-xl text-xs bg-zinc-900 border border-zinc-700 text-white placeholder-zinc-500 focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-zinc-300 mb-1">
                  Assigned Courts
                </label>
                <input
                  type="text"
                  value={joinForm.assignedCourts}
                  onChange={(e) => setJoinForm({ ...joinForm, assignedCourts: e.target.value })}
                  placeholder="e.g. Tis Hazari, Patiala House"
                  className="w-full px-3 py-2 rounded-xl text-xs bg-zinc-900 border border-zinc-700 text-white placeholder-zinc-500 focus:outline-none focus:border-amber-400"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-zinc-300 mb-1">
                  Brief Note for Senior Advocate (Optional)
                </label>
                <textarea
                  rows={2}
                  value={joinForm.message}
                  onChange={(e) => setJoinForm({ ...joinForm, message: e.target.value })}
                  placeholder="e.g. Assisting you with civil suits and bail matters at Tis Hazari Courts."
                  className="w-full px-3 py-2 rounded-xl text-xs bg-zinc-900 border border-zinc-700 text-white placeholder-zinc-500 focus:outline-none focus:border-amber-400 resize-none"
                />
              </div>
            </div>

            <div className="pt-2 flex items-center justify-end space-x-3">
              <button
                type="submit"
                disabled={joinSubmitting}
                className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs flex items-center space-x-2 shadow-xs transition-all cursor-pointer disabled:opacity-50"
              >
                {joinSubmitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Sending Join Request...</span>
                  </>
                ) : (
                  <>
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Send Join Request to Senior</span>
                  </>
                )}
              </button>
            </div>
          </form>

        ) : (

          /* TAB 3: CREATE NEW CHAMBER (SENIOR ADVOCATE) */
          <form onSubmit={handleActivateChamber} className="p-6 space-y-6 flex-1 overflow-y-auto">
            {/* Chamber Name Field */}
            <div className="bg-zinc-900/60 p-4 rounded-2xl border border-zinc-800/80 space-y-2">
              <label className="block text-xs font-bold text-zinc-300 flex items-center space-x-2">
                <Building className="w-4 h-4 text-amber-400" />
                <span>{language === "en" ? "Official Chamber / Firm Name" : "आधिकारिक चेंबर अथवा फर्म का नाम"}</span>
              </label>
              <input
                type="text"
                required
                value={chamberName}
                onChange={(e) => setChamberName(e.target.value)}
                placeholder="e.g. Sharma & Associates Law Chambers"
                className="w-full px-4 py-2.5 rounded-xl text-sm bg-zinc-950 border border-zinc-700 text-white placeholder-zinc-500 focus:outline-none focus:border-amber-400 transition-colors"
              />
              <p className="text-[11px] text-zinc-500">
                This name will appear on all client WhatsApp updates, case briefs, and junior duty sheets.
              </p>
            </div>

            {/* Billing Cycle Toggle */}
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-xs font-bold text-zinc-300">
                Select Chamber Subscription (Razorpay Test Mode)
              </span>
              <div className="inline-flex bg-zinc-900 p-1 rounded-xl border border-zinc-800 text-xs">
                <button
                  type="button"
                  onClick={() => setBillingCycle("monthly")}
                  className={`px-3 py-1 rounded-lg font-bold ${
                    billingCycle === "monthly" ? "bg-amber-500 text-zinc-950" : "text-zinc-400"
                  }`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setBillingCycle("yearly")}
                  className={`px-3 py-1 rounded-lg font-bold ${
                    billingCycle === "yearly" ? "bg-amber-500 text-zinc-950" : "text-zinc-400"
                  }`}
                >
                  Annual
                </button>
              </div>
            </div>

            {/* Pricing Tiers Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              
              {/* 1. Solo Advocate Plan */}
              <div
                onClick={() => setSelectedPlan("solo")}
                className={`relative cursor-pointer p-5 rounded-2xl border transition-all flex flex-col justify-between ${
                  selectedPlan === "solo"
                    ? "bg-zinc-900/90 border-amber-500 ring-2 ring-amber-500/20"
                    : "bg-zinc-900/30 border-zinc-800 hover:border-zinc-700"
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-zinc-300">
                      {livePlans.solo.name}
                    </span>
                    <div className={`w-4 h-4 rounded-full border flex items-center justify-center ${selectedPlan === "solo" ? "border-amber-400 bg-amber-400" : "border-zinc-600"}`}>
                      {selectedPlan === "solo" && <div className="w-1.5 h-1.5 rounded-full bg-zinc-950" />}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-baseline space-x-1.5">
                      <span className="text-2xl font-extrabold text-white">
                        ₹{billingCycle === "monthly" ? livePlans.solo.monthlyAmount : livePlans.solo.yearlyAmount}
                      </span>
                      <span className="text-xs text-zinc-400">
                        / {billingCycle === "monthly" ? "mo" : "yr"}
                      </span>
                    </div>
                    <div className="text-[11px] text-amber-300 font-medium">
                      Full Web Portal access for solo practitioners
                    </div>
                  </div>

                  <div className="pt-2 border-t border-zinc-800 space-y-2 text-xs text-zinc-300">
                    <div className="flex items-center space-x-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                      <span><strong>1 Advocate Seat</strong> (Personal)</span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                      <span>5 GB Cloud Storage</span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                      <span>Offline SQLite Sync</span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                      <span>Digital Case Diary & Bare Acts</span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-zinc-800/60 text-[10px] text-zinc-500">
                  Ideal for solo advocates starting out.
                </div>
              </div>

              {/* 2. Pro Advocate Plan (FEATURED) */}
              <div
                onClick={() => setSelectedPlan("chamber_pro")}
                className={`relative cursor-pointer p-5 rounded-2xl border transition-all flex flex-col justify-between ${
                  selectedPlan === "chamber_pro"
                    ? "bg-gradient-to-b from-amber-950/40 via-zinc-900 to-zinc-900 border-amber-500 ring-2 ring-amber-500/30 shadow-lg shadow-amber-500/10"
                    : "bg-zinc-900/50 border-amber-500/30 hover:border-amber-500/60"
                }`}
              >
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-0.5 rounded-full bg-amber-500 text-zinc-950 text-[10px] font-extrabold tracking-wider uppercase shadow-xs">
                  Most Popular for Chambers
                </div>

                <div className="space-y-3 pt-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-amber-400 flex items-center space-x-1.5">
                      <Zap className="w-3.5 h-3.5 text-amber-400" />
                      <span>Pro Advocate</span>
                    </span>
                    <div className={`w-4 h-4 rounded-full border flex items-center justify-center ${selectedPlan === "chamber_pro" ? "border-amber-400 bg-amber-400" : "border-zinc-600"}`}>
                      {selectedPlan === "chamber_pro" && <div className="w-1.5 h-1.5 rounded-full bg-zinc-950" />}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-baseline space-x-1.5">
                      <span className="text-2xl font-extrabold text-white">
                        ₹{billingCycle === "monthly" ? livePlans.chamber_pro.monthlyAmount : livePlans.chamber_pro.yearlyAmount}
                      </span>
                      <span className="text-xs text-zinc-400">
                        / {billingCycle === "monthly" ? "mo" : "yr"}
                      </span>
                    </div>
                    <div className="text-[11px] text-amber-300 font-medium">
                      Up to {livePlans.chamber_pro.maxSeats} unique chamber seats
                    </div>
                  </div>

                  <div className="pt-2 border-t border-zinc-800/80 space-y-2 text-xs text-zinc-200">
                    <div className="flex items-center space-x-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span><strong>5 Chamber Seats</strong> (Senior + 4 Juniors)</span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span><strong>15 GB Cloud Storage</strong></span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span><strong>eCourts Auto-Sync & Cause Lists</strong></span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span><strong>TipTap Legal Drafting Studio</strong></span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span>WhatsApp Junior & Client Updates</span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span>Statutory Limitation Alerts</span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-zinc-800/60 text-[10px] text-amber-400/90 font-medium">
                  Includes 14-day risk-free chamber trial.
                </div>
              </div>

              {/* 3. Chamber Enterprise Plan */}
              <div
                onClick={() => setSelectedPlan("firm_enterprise")}
                className={`relative cursor-pointer p-5 rounded-2xl border transition-all flex flex-col justify-between ${
                  selectedPlan === "firm_enterprise"
                    ? "bg-zinc-900/90 border-blue-500 ring-2 ring-blue-500/20"
                    : "bg-zinc-900/30 border-zinc-800 hover:border-zinc-700"
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-blue-400 flex items-center space-x-1.5">
                      <Users className="w-3.5 h-3.5 text-blue-400" />
                      <span>Firm Enterprise</span>
                    </span>
                    <div className={`w-4 h-4 rounded-full border flex items-center justify-center ${selectedPlan === "firm_enterprise" ? "border-blue-400 bg-blue-400" : "border-zinc-600"}`}>
                      {selectedPlan === "firm_enterprise" && <div className="w-1.5 h-1.5 rounded-full bg-zinc-950" />}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-baseline space-x-1.5">
                      <span className="text-2xl font-extrabold text-white">
                        ₹{billingCycle === "monthly" ? livePlans.firm_enterprise.monthlyAmount : livePlans.firm_enterprise.yearlyAmount}
                      </span>
                      <span className="text-xs text-zinc-400">
                        / {billingCycle === "monthly" ? "mo" : "yr"}
                      </span>
                    </div>
                    <div className="text-[11px] text-blue-300 font-medium">
                      Up to {livePlans.firm_enterprise.maxSeats} unique firm seats
                    </div>
                  </div>

                  <div className="pt-2 border-t border-zinc-800 space-y-2 text-xs text-zinc-300">
                    <div className="flex items-center space-x-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                      <span><strong>25 Chamber Seats</strong> (Partners & Juniors)</span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                      <span>50 GB Cloud Storage</span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                      <span>Custom Role Permissions</span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                      <span>Multi-Court Branching</span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                      <span>Dedicated Migration Concierge</span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-zinc-800/60 text-[10px] text-zinc-500">
                  For established law firms & senior standing counsels.
                </div>
              </div>

            </div>

            {/* Free Android App Promo Banner with QR */}
            <PlayStorePromoBanner variant="dark" language={language} />

            {errorMessage && (
              <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl text-xs text-rose-400">
                {errorMessage}
              </div>
            )}

            {/* Action Row */}
            <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center space-x-2 text-xs text-zinc-400">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span>Secured by Razorpay Test Checkout</span>
              </div>

              <button
                type="submit"
                disabled={isSubmitting || isProcessing}
                className="px-6 py-3 rounded-2xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-extrabold text-sm flex items-center justify-center space-x-2 shadow-lg shadow-amber-500/20 transition-all cursor-pointer disabled:opacity-50"
              >
                {isSubmitting || isProcessing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Opening Razorpay Checkout...</span>
                  </>
                ) : (
                  <>
                    <span>
                      Pay ₹{billingCycle === "monthly" ? livePlans[selectedPlan].monthlyAmount : livePlans[selectedPlan].yearlyAmount} &amp; Activate {livePlans[selectedPlan].name}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          </form>
        )}

      </div>
    </div>
  );
}
