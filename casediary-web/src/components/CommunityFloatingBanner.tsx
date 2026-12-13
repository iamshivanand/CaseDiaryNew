"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Megaphone, HeartHandshake, BarChart3, ArrowRight, X, Sparkles } from "lucide-react";
import { apiFetch } from "@/lib/apiClient";
import { formatINR } from "@/lib/utils";

interface PinnedPost {
  id: string;
  postType: string;
  category: string;
  title: string;
  description: string;
  isUrgent: boolean;
  targetAmountInr: number | null;
  raisedAmountInr: number;
}

export function CommunityFloatingBanner() {
  const [posts, setPosts] = useState<PinnedPost[]>([]);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    let active = true;
    apiFetch("/api/community?pinned=true")
      .then((r) => r.json())
      .then((data) => {
        if (active && data.success && Array.isArray(data.posts)) {
          setPosts(data.posts.slice(0, 2));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  if (dismissed || posts.length === 0) return null;

  const primary = posts[0];
  const Icon =
    primary.postType === "monetary_aid"
      ? HeartHandshake
      : primary.postType === "poll"
      ? BarChart3
      : Megaphone;

  return (
    <div className="relative rounded-2xl border border-amber-300/70 dark:border-amber-700/60 bg-gradient-to-r from-amber-50 via-orange-50/70 to-rose-50/60 dark:from-amber-950/40 dark:via-slate-900 dark:to-rose-950/30 p-4 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pr-7">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5">
            <Icon className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-500 text-slate-950">
                <Sparkles className="w-3 h-3" />
                {primary.isUrgent ? "Urgent Bar Notice" : "Pinned Community Notice"}
              </span>
              <span className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                {primary.category}
              </span>
              {posts.length > 1 && (
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  +{posts.length - 1} more on board
                </span>
              )}
            </div>
            <h3 className="font-bold text-slate-900 dark:text-white text-sm sm:text-base mt-1">
              {primary.title}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-1 mt-0.5">
              {primary.description}
              {primary.postType === "monetary_aid" && primary.targetAmountInr
                ? ` • Raised ${formatINR(primary.raisedAmountInr)} of ${formatINR(primary.targetAmountInr)}`
                : ""}
            </p>
          </div>
        </div>

        <Link
          href="/community"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs sm:text-sm transition-all shrink-0 shadow-xs"
        >
          <span>{primary.postType === "monetary_aid" ? "View & Contribute" : "Open Board"}</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>

      <button
        onClick={() => setDismissed(true)}
        aria-label="Dismiss pinned notice"
        className="absolute top-3 right-3 p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-white/60 dark:hover:bg-slate-800/60"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
