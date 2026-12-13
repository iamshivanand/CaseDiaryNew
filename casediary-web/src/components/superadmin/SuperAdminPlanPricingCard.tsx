"use client";

import React, { useEffect, useState } from "react";
import { Sparkles, Save, Loader2 } from "lucide-react";
import { apiFetch } from "@/lib/apiClient";
import { useToast } from "@/context/ToastContext";

interface PlanItem {
  id: "solo" | "chamber_pro" | "firm_enterprise";
  name: string;
  maxSeats: number;
  monthlyAmount: number;
  yearlyAmount: number;
}

export function SuperAdminPlanPricingCard() {
  const toast = useToast();
  const [plans, setPlans] = useState<PlanItem[]>([]);
  const [savingId, setSavingId] = useState<string | null>(null);

  const loadPlans = async () => {
    try {
      const res = await apiFetch("/api/superadmin/plans");
      const data = await res.json();
      if (data.success && data.plans) {
        setPlans(["solo", "chamber_pro", "firm_enterprise"].map((id) => data.plans[id]));
      }
    } catch {
      // silent
    }
  };

  useEffect(() => {
    loadPlans();
  }, []);

  const updateField = (id: string, field: keyof PlanItem, value: string | number) => {
    setPlans((prev) =>
      prev.map((p) => (p.id === id ? { ...p, [field]: value } : p))
    );
  };

  const handleSave = async (plan: PlanItem) => {
    setSavingId(plan.id);
    try {
      const res = await apiFetch("/api/superadmin/plans", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: plan.id,
          name: plan.name,
          maxSeats: Number(plan.maxSeats),
          monthlyAmount: Number(plan.monthlyAmount),
          yearlyAmount: Number(plan.yearlyAmount),
        }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success(data.message || "Plan pricing updated!");
      } else {
        toast.error(data.error || "Failed to update plan");
      }
    } catch {
      toast.error("Network error saving plan pricing");
    } finally {
      setSavingId(null);
    }
  };

  if (plans.length === 0) return null;

  return (
    <div className="p-5 rounded-2xl bg-white dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-500" />
            <span>Dynamic Subscription Plan Pricing Control</span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Changes immediately update Razorpay checkout amounts, Pricing page, and First-Time Onboarding.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {plans.map((p) => (
          <div
            key={p.id}
            className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-mono uppercase font-bold text-amber-600 dark:text-amber-400">
                {p.id}
              </span>
              <button
                onClick={() => handleSave(p)}
                disabled={savingId === p.id}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[11px]"
              >
                {savingId === p.id ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Save className="w-3 h-3" />
                )}
                <span>Save</span>
              </button>
            </div>

            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">
                Plan Name
              </label>
              <input
                value={p.name}
                onChange={(e) => updateField(p.id, "name", e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">
                  Monthly (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={p.monthlyAmount}
                  onChange={(e) => updateField(p.id, "monthlyAmount", Number(e.target.value))}
                  className="w-full px-2 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">
                  Yearly (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={p.yearlyAmount}
                  onChange={(e) => updateField(p.id, "yearlyAmount", Number(e.target.value))}
                  className="w-full px-2 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">
                  Max Seats
                </label>
                <input
                  type="number"
                  min={1}
                  value={p.maxSeats}
                  onChange={(e) => updateField(p.id, "maxSeats", Number(e.target.value))}
                  className="w-full px-2 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
