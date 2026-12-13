"use client";

import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  XCircle,
  Pin,
  AlertTriangle,
  PlusCircle,
  FileText,
  Loader2,
  HeartHandshake,
  RefreshCw,
} from "lucide-react";
import { apiFetch } from "@/lib/apiClient";
import { formatINR } from "@/lib/utils";
import { useToast } from "@/context/ToastContext";

export function SuperAdminCommunityTab() {
  const toast = useToast();
  const [posts, setPosts] = useState<any[]>([]);
  const [pendingUpi, setPendingUpi] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>("pending");

  // Direct Admin Publish Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({
    postType: "notice" as "notice" | "poll" | "monetary_aid",
    category: "Bar Notice",
    title: "",
    description: "",
    targetAmountInr: "",
    upiId: "",
    isPinned: true,
    isUrgent: false,
    allowMultiSelect: false,
    pollOptions: ["", ""],
  });

  const loadQueue = async () => {
    setLoading(true);
    try {
      const qs = statusFilter !== "all" ? `?status=${statusFilter}` : "";
      const res = await apiFetch(`/api/superadmin/community${qs}`);
      const data = await res.json();
      if (data.success) {
        setPosts(data.posts || []);
        setPendingUpi(data.pendingUpiContributions || []);
      } else {
        toast.error(data.error || "Failed to load community queue");
      }
    } catch {
      toast.error("Error loading moderation queue");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadQueue();
  }, [statusFilter]);

  const moderatePost = async (
    postId: string,
    action: "approve" | "reject" | "close" | "toggle_pin" | "toggle_urgent",
    extra: Record<string, any> = {}
  ) => {
    try {
      const res = await apiFetch("/api/superadmin/community", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ postId, action, ...extra }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success(data.message || "Updated");
        loadQueue();
      } else {
        toast.error(data.error || "Action failed");
      }
    } catch {
      toast.error("Moderation request failed");
    }
  };

  const moderateUpi = async (contributionId: string, action: "verify_upi" | "reject_upi") => {
    try {
      const res = await apiFetch("/api/superadmin/community", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contributionId, action }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success(data.message || "Updated UPI pledge");
        loadQueue();
      } else {
        toast.error(data.error || "Failed");
      }
    } catch {
      toast.error("Failed to verify UPI pledge");
    }
  };

  const handleDirectPublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await apiFetch("/api/community", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          targetAmountInr: form.targetAmountInr ? Number(form.targetAmountInr) : null,
          publishImmediately: true,
        }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success("Published directly to all advocates!");
        setCreateOpen(false);
        setForm({
          postType: "notice",
          category: "Bar Notice",
          title: "",
          description: "",
          targetAmountInr: "",
          upiId: "",
          isPinned: true,
          isUrgent: false,
          allowMultiSelect: false,
          pollOptions: ["", ""],
        });
        setStatusFilter("approved");
        loadQueue();
      } else {
        toast.error(data.error || "Failed to publish");
      }
    } catch {
      toast.error("Error publishing post");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {["pending", "approved", "rejected", "closed", "all"].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold capitalize border ${
                statusFilter === st
                  ? "bg-amber-500 text-slate-950 border-amber-500"
                  : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
              }`}
            >
              {st}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={loadQueue}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
            title="Refresh"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Publish Direct Notice / Poll</span>
          </button>
        </div>
      </div>

      {/* Pending UPI Pledges */}
      {pendingUpi.length > 0 && (
        <div className="rounded-2xl border border-emerald-300/60 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/20 p-4 space-y-3">
          <h3 className="text-sm font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
            <HeartHandshake className="w-4 h-4" />
            <span>Pending Direct UPI / UTR Pledges ({pendingUpi.length})</span>
          </h3>
          <div className="space-y-2">
            {pendingUpi.map((c) => (
              <div
                key={c.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs"
              >
                <div>
                  <span className="font-bold text-slate-900 dark:text-white">
                    {formatINR(c.amountInr)}
                  </span>{" "}
                  from{" "}
                  <span className="font-semibold">
                    {c.isAnonymous ? "Anonymous" : c.contributorName || "Advocate"}
                  </span>{" "}
                  • UTR: <span className="font-mono font-bold">{c.utrReference}</span>
                  <div className="text-slate-500">{c.postTitle}</div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => moderateUpi(c.id, "verify_upi")}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold"
                  >
                    Verify & Credit
                  </button>
                  <button
                    onClick={() => moderateUpi(c.id, "reject_upi")}
                    className="px-3 py-1.5 rounded-lg bg-rose-600/10 text-rose-600 font-bold"
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Posts List */}
      {loading ? (
        <div className="py-12 flex items-center justify-center text-slate-500 text-sm">
          <Loader2 className="w-5 h-5 animate-spin mr-2 text-amber-500" />
          Loading moderation queue...
        </div>
      ) : posts.length === 0 ? (
        <div className="p-10 text-center rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm text-slate-500">
          No community posts in &ldquo;{statusFilter}&rdquo; state.
        </div>
      ) : (
        <div className="space-y-3">
          {posts.map((p) => (
            <div
              key={p.id}
              className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-slate-100 dark:bg-slate-800">
                    {p.postType}
                  </span>
                  <span className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                    {p.category}
                  </span>
                  {p.isPinned && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-600">
                      Pinned
                    </span>
                  )}
                  {p.isUrgent && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500 text-white">
                      Urgent
                    </span>
                  )}
                </div>
                <h4 className="font-bold text-slate-900 dark:text-white text-sm">{p.title}</h4>
                <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                  {p.description}
                </p>
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                  <span>By: {p.author?.name}</span>
                  {p.targetAmountInr && (
                    <span>
                      Goal: {formatINR(p.targetAmountInr)} (Raised: {formatINR(p.raisedAmountInr)})
                    </span>
                  )}
                  {p.upiId && <span className="font-mono">UPI: {p.upiId}</span>}
                  {p.attachmentUrl && (
                    <a
                      href={p.attachmentUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-amber-600 font-semibold hover:underline"
                    >
                      <FileText className="w-3 h-3" /> {p.attachmentName || "Proof"}
                    </a>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {p.status !== "approved" && (
                  <button
                    onClick={() => moderatePost(p.id, "approve")}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                  </button>
                )}
                <button
                  onClick={() => moderatePost(p.id, "toggle_pin")}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold border ${
                    p.isPinned
                      ? "bg-amber-500 text-slate-950 border-amber-500"
                      : "border-slate-200 dark:border-slate-700"
                  }`}
                >
                  <Pin className="w-3.5 h-3.5" /> {p.isPinned ? "Unpin" : "Pin"}
                </button>
                <button
                  onClick={() => moderatePost(p.id, "toggle_urgent")}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold border ${
                    p.isUrgent
                      ? "bg-rose-600 text-white border-rose-600"
                      : "border-slate-200 dark:border-slate-700"
                  }`}
                >
                  <AlertTriangle className="w-3.5 h-3.5" /> Urgent
                </button>
                {p.status !== "rejected" && (
                  <button
                    onClick={() => moderatePost(p.id, "reject")}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-600/10 text-rose-600 text-xs font-bold"
                  >
                    <XCircle className="w-3.5 h-3.5" /> Reject
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Direct Publish Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleDirectPublish}
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-6 space-y-4"
          >
            <h3 className="font-bold text-lg">Publish Direct Admin Post</h3>
            <div className="grid grid-cols-3 gap-2">
              {["notice", "poll", "monetary_aid"].map((t) => (
                <button
                  type="button"
                  key={t}
                  onClick={() => setForm((p) => ({ ...p, postType: t as any }))}
                  className={`py-2 rounded-xl text-xs font-bold border ${
                    form.postType === t
                      ? "bg-amber-500 text-slate-950 border-amber-500"
                      : "border-slate-200 dark:border-slate-700"
                  }`}
                >
                  {t === "monetary_aid" ? "Aid" : t}
                </button>
              ))}
            </div>
            <input
              required
              value={form.title}
              onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
              placeholder="Title"
              className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            />
            <textarea
              required
              rows={3}
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="Description"
              className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            />
            {form.postType === "monetary_aid" && (
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  required
                  value={form.targetAmountInr}
                  onChange={(e) => setForm((p) => ({ ...p, targetAmountInr: e.target.value }))}
                  placeholder="Target INR"
                  className="px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
                <input
                  value={form.upiId}
                  onChange={(e) => setForm((p) => ({ ...p, upiId: e.target.value }))}
                  placeholder="UPI ID"
                  className="px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>
            )}
            {form.postType === "poll" && (
              <div className="space-y-2">
                {form.pollOptions.map((opt, idx) => (
                  <input
                    key={idx}
                    required={idx < 2}
                    value={opt}
                    onChange={(e) => {
                      const next = [...form.pollOptions];
                      next[idx] = e.target.value;
                      setForm((p) => ({ ...p, pollOptions: next }));
                    }}
                    placeholder={`Option ${idx + 1}`}
                    className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                ))}
              </div>
            )}
            <div className="flex items-center gap-4 text-xs">
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={form.isPinned}
                  onChange={(e) => setForm((p) => ({ ...p, isPinned: e.target.checked }))}
                />
                <span>Pin to Dashboard</span>
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={form.isUrgent}
                  onChange={(e) => setForm((p) => ({ ...p, isUrgent: e.target.checked }))}
                />
                <span>Mark Urgent</span>
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating}
                className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs"
              >
                {creating ? "Publishing..." : "Publish Now"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
