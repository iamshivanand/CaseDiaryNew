"use client";

import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Download, Smartphone } from "lucide-react";
import { PLAY_STORE_URL } from "@/lib/plans";

interface PlayStorePromoBannerProps {
  variant?: "dark" | "light";
  language?: "en" | "hi";
}

export function PlayStorePromoBanner({
  variant = "light",
  language = "en",
}: PlayStorePromoBannerProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>("");

  useEffect(() => {
    QRCode.toDataURL(PLAY_STORE_URL, {
      width: 140,
      margin: 1,
      color: { dark: "#0f172a", light: "#ffffff" },
    })
      .then(setQrDataUrl)
      .catch(() => {});
  }, []);

  const isDark = variant === "dark";

  return (
    <div
      className={
        isDark
          ? "p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          : "rounded-2xl bg-gradient-to-r from-emerald-50 to-teal-50 dark:from-emerald-950/30 dark:to-teal-950/20 border border-emerald-200 dark:border-emerald-800/60 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      }
    >
      <div className="space-y-1 flex-1">
        <div
          className={
            isDark
              ? "text-xs font-bold text-emerald-400 flex items-center gap-1.5"
              : "text-sm font-bold text-emerald-900 dark:text-emerald-300 flex items-center gap-1.5"
          }
        >
          <Smartphone className="w-4 h-4 shrink-0" />
          <span>
            {language === "en"
              ? "Want to use CaseDiary for Free?"
              : "क्या आप केसडायरी का निःशुल्क उपयोग करना चाहते हैं?"}
          </span>
        </div>
        <p
          className={
            isDark
              ? "text-xs text-emerald-200"
              : "text-xs text-emerald-700 dark:text-emerald-400"
          }
        >
          {language === "en"
            ? "Scan the QR code or click below to download the official Advocase Android App from Google Play for free offline case diary, court calendar & bare acts."
            : "निःशुल्क ऑफलाइन केस डायरी, कोर्ट कैलेंडर और बेयर एक्ट्स के लिए QR कोड स्कैन करें या नीचे क्लिक करके Google Play से एडवोकेस एंड्रॉइड ऐप डाउनलोड करें।"}
        </p>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        {qrDataUrl && (
          <div className="bg-white p-1.5 rounded-xl border border-emerald-200 shadow-xs text-center">
            <img
              src={qrDataUrl}
              alt="Scan to download CaseDiary on Google Play"
              className="w-16 h-16 rounded-lg"
            />
            <div className="text-[9px] font-bold text-slate-700 mt-0.5">
              Scan Play Store
            </div>
          </div>
        )}

        <a
          href={PLAY_STORE_URL}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-xs"
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>
            {language === "en"
              ? "Download on Google Play"
              : "Google Play से डाउनलोड करें"}
          </span>
        </a>
      </div>
    </div>
  );
}
