"use client";

import React, { useEffect, useState } from "react";
import {
  HeartHandshake,
  Megaphone,
  BarChart3,
  PlusCircle,
  Search,
  BadgeCheck,
  FileText,
  Pin,
  AlertTriangle,
  Copy,
  Check,
  X,
  Upload,
  Loader2,
  QrCode,
  CreditCard,
  Clock,
  CheckCircle2,
} from "lucide-react";
import { ChamberAuthGuard } from "@/components/ChamberAuthGuard";
import { apiFetch } from "@/lib/apiClient";
import { formatINR } from "@/lib/utils";
import { useToast } from "@/context/ToastContext";

declare global {
  interface Window {
    Razorpay?: any;
  }
}

export default function CommunityPage() {
  const toast = useToast();
  const [posts, setPosts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<
    "all" | "monetary_aid" | "notice" | "poll" | "mine"
  >("all");
  const [search, setSearch] = useState("");

  // Submit Modal State
  const [submitOpen, setSubmitOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [form, setForm] = useState({
    postType: "monetary_aid" as "monetary_aid" | "notice" | "poll",
    category: "Medical",
    title: "",
    description: "",
    targetAmountInr: "",
    upiId: "",
    attachmentUrl: "",
    attachmentName: "",
    expiresAt: "",
    allowMultiSelect: false,
    pollOptions: ["", ""],
  });

  // Contribute Modal State
  const [contribPost, setContribPost] = useState<any | null>(null);
  const [contribTab, setContribTab] = useState<"razorpay" | "upi">("razorpay");
  const [contribAmount, setContribAmount] = useState("500");
  const [utrRef, setUtrRef] = useState("");
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [contribLoading, setContribLoading] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState(false);

  // Poll selection state for multi-select polls
  const [multiSelections, setMultiSelections] = useState<Record<string, string[]>>({});
  const [votingPostId, setVotingPostId] = useState<string | null>(null);

  const loadPosts = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (activeTab === "mine") {
        params.set("mine", "true");
      } else if (activeTab !== "all") {
        params.set("type", activeTab);
      }
      if (search.trim()) params.set("search", search.trim());

      const res = await apiFetch(`/api/community?${params.toString()}`);
      const data = await res.json();
      if (data.success) {
        setPosts(data.posts || []);
      }
    } catch {
      toast.error("Failed to load community noticeboard");
    } finally {
      setLoading(false);
    }
  };

  const openProofFile = async (url: string) => {
    try {
      const res = await apiFetch(url);
      if (!res.ok) {
        toast.error("Unable to load supporting document");
        return;
      }
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      window.open(objUrl, "_blank", "noopener,noreferrer");
    } catch {
      toast.error("Failed to open supporting document");
    }
  };

  useEffect(() => {
    loadPosts();
  }, [activeTab]);

  const handleUploadProof = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingFile(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await apiFetch("/api/community/upload", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (data.success) {
        setForm((prev) => ({
          ...prev,
          attachmentUrl: data.attachmentUrl,
          attachmentName: data.attachmentName,
        }));
        toast.success("Supporting document attached");
      } else {
        toast.error(data.error || "Upload failed");
      }
    } catch {
      toast.error("Error uploading file");
    } finally {
      setUploadingFile(false);
    }
  };

  const handleSubmitPost = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiFetch("/api/community", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          targetAmountInr: form.targetAmountInr ? Number(form.targetAmountInr) : null,
          expiresAt: form.expiresAt || null,
        }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success(data.message || "Submitted for Admin approval!");
        setSubmitOpen(false);
        setForm({
          postType: "monetary_aid",
          category: "Medical",
          title: "",
          description: "",
          targetAmountInr: "",
          upiId: "",
          attachmentUrl: "",
          attachmentName: "",
          expiresAt: "",
          allowMultiSelect: false,
          pollOptions: ["", ""],
        });
        setActiveTab("mine");
        loadPosts();
      } else {
        toast.error(data.error || "Submission failed");
      }
    } catch {
      toast.error("Failed to submit request");
    } finally {
      setSubmitting(false);
    }
  };

  const handleVote = async (postId: string, optionIds: string[]) => {
    if (optionIds.length === 0) return;
    setVotingPostId(postId);
    try {
      const res = await apiFetch(`/api/community/${postId}/vote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ optionIds }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success("Vote recorded");
        if (data.post) {
          setPosts((prev) => prev.map((p) => (p.id === postId ? data.post : p)));
        } else {
          loadPosts();
        }
      } else {
        toast.error(data.error || "Could not record vote");
      }
    } catch {
      toast.error("Failed to submit vote");
    } finally {
      setVotingPostId(null);
    }
  };

  const loadRazorpayScript = (): Promise<boolean> =>
    new Promise((resolve) => {
      if (window.Razorpay) return resolve(true);
      const s = document.createElement("script");
      s.src = "https://checkout.razorpay.com/v1/checkout.js";
      s.onload = () => resolve(true);
      s.onerror = () => resolve(false);
      document.body.appendChild(s);
    });

  const handleRazorpayContribute = async () => {
    if (!contribPost) return;
    setContribLoading(true);
    try {
      const orderRes = await apiFetch(`/api/community/${contribPost.id}/contribute`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "razorpay_order",
          amountInr: Number(contribAmount),
          isAnonymous,
        }),
      });
      const orderData = await orderRes.json();
      if (!orderData.success) {
        toast.error(orderData.error || "Could not initiate payment");
        return;
      }

      if (orderData.isDemo) {
        toast.success("Demo contribution recorded!");
        setContribPost(null);
        return;
      }

      const loaded = await loadRazorpayScript();
      if (!loaded) {
        toast.error("Razorpay checkout failed to load");
        return;
      }

      const rzp = new window.Razorpay({
        key: orderData.keyId,
        amount: orderData.amount,
        currency: orderData.currency || "INR",
        name: "Advocase Bar Welfare",
        description: contribPost.title,
        order_id: orderData.orderId,
        handler: async (resp: any) => {
          const verifyRes = await apiFetch(`/api/community/${contribPost.id}/contribute`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              mode: "razorpay_verify",
              razorpay_order_id: resp.razorpay_order_id,
              razorpay_payment_id: resp.razorpay_payment_id,
              razorpay_signature: resp.razorpay_signature,
            }),
          });
          const verifyData = await verifyRes.json();
          if (verifyData.success) {
            toast.success(verifyData.message || "Contribution verified!");
            setContribPost(null);
            loadPosts();
          } else {
            toast.error(verifyData.error || "Verification failed");
          }
        },
        theme: { color: "#f59e0b" },
      });
      rzp.open();
    } catch {
      toast.error("Payment initiation failed");
    } finally {
      setContribLoading(false);
    }
  };

  const handleUpiPledge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contribPost) return;
    setContribLoading(true);
    try {
      const res = await apiFetch(`/api/community/${contribPost.id}/contribute`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "upi_pledge",
          amountInr: Number(contribAmount),
          utrReference: utrRef,
          isAnonymous,
        }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success(data.message || "UPI pledge submitted!");
        setContribPost(null);
        setUtrRef("");
        loadPosts();
      } else {
        toast.error(data.error || "Failed to record UPI pledge");
      }
    } catch {
      toast.error("Error submitting UPI pledge");
    } finally {
      setContribLoading(false);
    }
  };

  return (
    <ChamberAuthGuard featureName="Advocate Community & Aid Noticeboard">
      <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div>
            <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400 text-xs font-bold uppercase tracking-wider">
              <HeartHandshake className="w-4 h-4" />
              <span>Bar Welfare & Community Noticeboard</span>
            </div>
            <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
              Advocate Aid, Notices & Polls
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Verified relief requests, important Bar notices, and community polls moderated by Admin.
            </p>
          </div>
          <button
            onClick={() => setSubmitOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition-all shadow-xs shrink-0"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Submit Aid / Notice / Poll</span>
          </button>
        </div>

        {/* Filters & Search */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {[
              { id: "all", label: "All Approved" },
              { id: "monetary_aid", label: "Monetary Aid" },
              { id: "notice", label: "Notices" },
              { id: "poll", label: "Polls" },
              { id: "mine", label: "My Submissions" },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                  activeTab === tab.id
                    ? "bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950"
                    : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && loadPosts()}
              placeholder="Search notices or aid..."
              className="w-full pl-9 pr-3 py-2 rounded-xl text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white"
            />
          </div>
        </div>

        {/* Feed */}
        {loading ? (
          <div className="flex items-center justify-center py-16 text-slate-500">
            <Loader2 className="w-6 h-6 animate-spin mr-2 text-amber-500" />
            <span>Loading Community Noticeboard...</span>
          </div>
        ) : posts.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-12 text-center">
            <Megaphone className="w-10 h-10 text-slate-300 dark:text-slate-700 mx-auto mb-3" />
            <h3 className="font-bold text-slate-900 dark:text-white">No posts found</h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              {activeTab === "mine"
                ? "You have not submitted any requests yet."
                : "Approved notices, aid requests, and polls will appear here."}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {posts.map((post) => {
              const pct =
                post.targetAmountInr && post.targetAmountInr > 0
                  ? Math.min(100, Math.round((post.raisedAmountInr / post.targetAmountInr) * 100))
                  : 0;
              const hasVoted = (post.userVotedOptionIds || []).length > 0;
              const selectedMulti = multiSelections[post.id] || [];

              return (
                <div
                  key={post.id}
                  className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between space-y-4 shadow-xs"
                >
                  <div className="space-y-3">
                    {/* Badges */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            post.postType === "monetary_aid"
                              ? "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                              : post.postType === "poll"
                              ? "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400"
                              : "bg-sky-500/10 text-sky-600 dark:text-sky-400"
                          }`}
                        >
                          {post.postType === "monetary_aid"
                            ? "Monetary Aid"
                            : post.postType === "poll"
                            ? "Poll"
                            : "Notice"}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          {post.category}
                        </span>
                        {post.isPinned && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400">
                            <Pin className="w-3 h-3" /> Pinned
                          </span>
                        )}
                        {post.isUrgent && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-500 text-white">
                            <AlertTriangle className="w-3 h-3" /> Urgent
                          </span>
                        )}
                      </div>

                      {activeTab === "mine" && (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                            post.status === "approved"
                              ? "bg-emerald-500/15 text-emerald-600"
                              : post.status === "rejected"
                              ? "bg-rose-500/15 text-rose-600"
                              : "bg-amber-500/15 text-amber-600"
                          }`}
                        >
                          {post.status}
                        </span>
                      )}
                    </div>

                    <div>
                      <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                        {post.title}
                      </h2>
                      <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 whitespace-pre-line">
                        {post.description}
                      </p>
                      {post.rejectionReason && (
                        <p className="text-xs text-rose-600 dark:text-rose-400 mt-2 font-medium">
                          Admin Note: {post.rejectionReason}
                        </p>
                      )}
                    </div>

                    {/* Author & Proof */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 pt-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-slate-700 dark:text-slate-200">
                          {post.author?.name}
                        </span>
                        {post.author?.isVerified && (
                          <span title="Bar Council Verified" className="inline-flex">
                            <BadgeCheck className="w-4 h-4 text-emerald-500" />
                          </span>
                        )}
                        {post.author?.barCouncilNumber && (
                          <span className="font-mono">({post.author.barCouncilNumber})</span>
                        )}
                      </div>
                      {post.attachmentUrl && (
                        <button
                          type="button"
                          onClick={() => openProofFile(post.attachmentUrl)}
                          className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-semibold hover:underline cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>{post.attachmentName || "View Proof"}</span>
                        </button>
                      )}
                    </div>

                    {/* Monetary Aid Progress */}
                    {post.postType === "monetary_aid" && post.targetAmountInr && (
                      <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-2">
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span className="text-emerald-600 dark:text-emerald-400">
                            Raised: {formatINR(post.raisedAmountInr)}
                          </span>
                          <span className="text-slate-600 dark:text-slate-300">
                            Goal: {formatINR(post.targetAmountInr)} ({pct}%)
                          </span>
                        </div>
                        <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-amber-500 to-emerald-500 rounded-full transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        {post.recentContributions?.length > 0 && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                            Recent:{" "}
                            {post.recentContributions
                              .slice(0, 3)
                              .map((c: any) => `${c.contributorName} (${formatINR(c.amountInr)})`)
                              .join(" • ")}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Poll Options */}
                    {post.postType === "poll" && post.pollOptions?.length > 0 && (
                      <div className="space-y-2 pt-1">
                        {post.pollOptions.map((opt: any) => {
                          const isVoted = (post.userVotedOptionIds || []).includes(opt.id);
                          const isChecked = selectedMulti.includes(opt.id);
                          return (
                            <button
                              key={opt.id}
                              disabled={hasVoted || votingPostId === post.id || post.status !== "approved"}
                              onClick={() => {
                                if (post.allowMultiSelect) {
                                  setMultiSelections((prev) => {
                                    const cur = prev[post.id] || [];
                                    return {
                                      ...prev,
                                      [post.id]: cur.includes(opt.id)
                                        ? cur.filter((x) => x !== opt.id)
                                        : [...cur, opt.id],
                                    };
                                  });
                                } else {
                                  handleVote(post.id, [opt.id]);
                                }
                              }}
                              className={`w-full text-left relative overflow-hidden rounded-xl border p-3 transition-all ${
                                isVoted || isChecked
                                  ? "border-amber-500 bg-amber-500/10"
                                  : "border-slate-200 dark:border-slate-700 hover:border-amber-400"
                              }`}
                            >
                              {hasVoted && (
                                <div
                                  className="absolute inset-y-0 left-0 bg-amber-500/15 transition-all"
                                  style={{ width: `${opt.percentage}%` }}
                                />
                              )}
                              <div className="relative flex items-center justify-between text-xs font-semibold text-slate-800 dark:text-slate-100">
                                <span className="flex items-center gap-2">
                                  {isVoted && <CheckCircle2 className="w-3.5 h-3.5 text-amber-500" />}
                                  <span>{opt.label}</span>
                                </span>
                                {hasVoted && (
                                  <span className="font-bold">
                                    {opt.percentage}% ({opt.votes})
                                  </span>
                                )}
                              </div>
                            </button>
                          );
                        })}

                        <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                          <span>
                            {post.totalVotes} total votes •{" "}
                            {post.allowMultiSelect ? "Multi-select" : "Single choice"}
                          </span>
                          {post.allowMultiSelect && !hasVoted && selectedMulti.length > 0 && (
                            <button
                              onClick={() => handleVote(post.id, selectedMulti)}
                              className="px-3 py-1 rounded-lg bg-amber-500 text-slate-950 font-bold"
                            >
                              Submit Vote
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Footer CTA */}
                  {post.postType === "monetary_aid" && post.status === "approved" && (
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                      <span className="text-xs text-slate-500 flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        {post.expiresAt
                          ? `Ends ${new Date(post.expiresAt).toLocaleDateString()}`
                          : "Open Relief Fund"}
                      </span>
                      <button
                        onClick={() => {
                          setContribPost(post);
                          setContribTab("razorpay");
                        }}
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition-all"
                      >
                        Contribute Now
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Submit Request Modal */}
        {submitOpen && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  Submit Community Request
                </h2>
                <button onClick={() => setSubmitOpen(false)}>
                  <X className="w-5 h-5 text-slate-400" />
                </button>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                All advocate submissions are reviewed by Admin before floating to all members.
              </p>

              <form onSubmit={handleSubmitPost} className="space-y-4">
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: "monetary_aid", label: "Monetary Aid" },
                    { id: "notice", label: "Notice" },
                    { id: "poll", label: "Poll" },
                  ].map((t) => (
                    <button
                      type="button"
                      key={t.id}
                      onClick={() =>
                        setForm((p) => ({
                          ...p,
                          postType: t.id as any,
                          category:
                            t.id === "monetary_aid"
                              ? "Medical"
                              : t.id === "poll"
                              ? "General Poll"
                              : "Bar Notice",
                        }))
                      }
                      className={`py-2 rounded-xl text-xs font-bold border ${
                        form.postType === t.id
                          ? "bg-amber-500 text-slate-950 border-amber-500"
                          : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Category</label>
                    <select
                      value={form.category}
                      onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                    >
                      <option value="Medical">Medical</option>
                      <option value="Hardship">Hardship</option>
                      <option value="Bereavement">Bereavement</option>
                      <option value="Bar Notice">Bar Notice</option>
                      <option value="Court Update">Court Update</option>
                      <option value="General Poll">General Poll</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Expiry Date (Optional)</label>
                    <input
                      type="date"
                      value={form.expiresAt}
                      onChange={(e) => setForm((p) => ({ ...p, expiresAt: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Title</label>
                  <input
                    required
                    value={form.title}
                    onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                    placeholder="Clear summary of the request, notice, or poll..."
                    className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Description</label>
                  <textarea
                    required
                    rows={3}
                    value={form.description}
                    onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                    placeholder="Provide complete context for Admin verification & fellow advocates..."
                    className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                </div>

                {form.postType === "monetary_aid" && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold mb-1">Target Amount (INR)</label>
                      <input
                        type="number"
                        required
                        min={100}
                        value={form.targetAmountInr}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, targetAmountInr: e.target.value }))
                        }
                        placeholder="e.g. 100000"
                        className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">UPI ID (Optional)</label>
                      <input
                        value={form.upiId}
                        onChange={(e) => setForm((p) => ({ ...p, upiId: e.target.value }))}
                        placeholder="advocate@okaxis"
                        className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                      />
                    </div>
                  </div>
                )}

                {form.postType === "poll" && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold">Poll Options</label>
                      <label className="flex items-center gap-1.5 text-xs">
                        <input
                          type="checkbox"
                          checked={form.allowMultiSelect}
                          onChange={(e) =>
                            setForm((p) => ({ ...p, allowMultiSelect: e.target.checked }))
                          }
                        />
                        <span>Allow multi-select</span>
                      </label>
                    </div>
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
                    {form.pollOptions.length < 6 && (
                      <button
                        type="button"
                        onClick={() =>
                          setForm((p) => ({ ...p, pollOptions: [...p.pollOptions, ""] }))
                        }
                        className="text-xs font-bold text-amber-600 dark:text-amber-400"
                      >
                        + Add Option
                      </button>
                    )}
                  </div>
                )}

                {form.postType !== "poll" && (
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Supporting Document (PDF / Image Proof)
                    </label>
                    <label className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 text-xs font-semibold">
                      {uploadingFile ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Upload className="w-4 h-4 text-amber-500" />
                      )}
                      <span>
                        {form.attachmentName || "Upload Medical Bill / Bar Letter / Notice PDF"}
                      </span>
                      <input
                        type="file"
                        accept=".pdf,.jpg,.jpeg,.png,.webp"
                        className="hidden"
                        onChange={handleUploadProof}
                      />
                    </label>
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setSubmitOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-500"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs"
                  >
                    {submitting ? "Submitting..." : "Submit for Admin Review"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Contribute Modal */}
        {contribPost && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  Contribute to Relief Fund
                </h2>
                <button onClick={() => setContribPost(null)}>
                  <X className="w-5 h-5 text-slate-400" />
                </button>
              </div>
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                {contribPost.title}
              </p>

              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setContribTab("razorpay")}
                  className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold border ${
                    contribTab === "razorpay"
                      ? "bg-amber-500 text-slate-950 border-amber-500"
                      : "border-slate-200 dark:border-slate-700"
                  }`}
                >
                  <CreditCard className="w-3.5 h-3.5" /> Razorpay
                </button>
                <button
                  onClick={() => setContribTab("upi")}
                  className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold border ${
                    contribTab === "upi"
                      ? "bg-amber-500 text-slate-950 border-amber-500"
                      : "border-slate-200 dark:border-slate-700"
                  }`}
                >
                  <QrCode className="w-3.5 h-3.5" /> Direct UPI / QR
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Amount (INR)</label>
                <div className="flex gap-2 mb-2">
                  {["500", "1000", "2500", "5000"].map((amt) => (
                    <button
                      type="button"
                      key={amt}
                      onClick={() => setContribAmount(amt)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${
                        contribAmount === amt
                          ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                          : "border-slate-200 dark:border-slate-700"
                      }`}
                    >
                      ₹{amt}
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  min={50}
                  value={contribAmount}
                  onChange={(e) => setContribAmount(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={isAnonymous}
                  onChange={(e) => setIsAnonymous(e.target.checked)}
                />
                <span>Contribute anonymously (hide my name from public list)</span>
              </label>

              {contribTab === "razorpay" ? (
                <button
                  onClick={handleRazorpayContribute}
                  disabled={contribLoading}
                  className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm"
                >
                  {contribLoading ? "Processing..." : `Pay ₹${contribAmount} via Razorpay`}
                </button>
              ) : (
                <form onSubmit={handleUpiPledge} className="space-y-3">
                  {contribPost.upiId && (
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 space-y-2 text-center">
                      {contribPost.upiQrUrl && (
                        <img
                          src={contribPost.upiQrUrl}
                          alt="UPI QR"
                          className="w-36 h-36 mx-auto rounded-lg bg-white p-1"
                        />
                      )}
                      <div className="flex items-center justify-center gap-2 text-xs font-mono">
                        <span>{contribPost.upiId}</span>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(contribPost.upiId);
                            setCopiedUpi(true);
                            setTimeout(() => setCopiedUpi(false), 1500);
                          }}
                          className="text-amber-600"
                        >
                          {copiedUpi ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                  )}
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      UPI Transaction / UTR Reference
                    </label>
                    <input
                      required
                      minLength={6}
                      value={utrRef}
                      onChange={(e) => setUtrRef(e.target.value)}
                      placeholder="Enter 12-digit UTR after paying via UPI"
                      className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={contribLoading}
                    className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm"
                  >
                    {contribLoading ? "Submitting..." : "Submit UPI Pledge for Verification"}
                  </button>
                </form>
              )}
            </div>
          </div>
        )}
      </div>
    </ChamberAuthGuard>
  );
}
