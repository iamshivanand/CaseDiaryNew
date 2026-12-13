"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { useLanguage } from "@/context/LanguageContext";
import { apiFetch } from "@/lib/apiClient";

export function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === "undefined") {
      resolve(false);
      return;
    }
    if ((window as any).Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => {
      console.error("Failed to load Razorpay Checkout script");
      resolve(false);
    };
    document.body.appendChild(script);
  });
}

export function useRazorpayCheckout() {
  const router = useRouter();
  const { user, isAuthenticated, refreshProfile } = useAuth();
  const toast = useToast();
  const { language } = useLanguage();
  const [isProcessing, setIsProcessing] = useState(false);

  const startCheckout = async (options: {
    planTier: "solo" | "chamber_pro" | "firm_enterprise";
    billingCycle: "monthly" | "yearly";
    onSuccess?: () => void;
  }) => {
    const { planTier, billingCycle, onSuccess } = options;

    if (!isAuthenticated || !user) {
      toast.info(
        language === "en" ? "Sign In Required" : "लॉगिन आवश्यक है",
        language === "en"
          ? "Please sign in or register your advocate chamber to upgrade."
          : "अपग्रेड करने हेतु कृपया अपने अधिवक्ता खाते में लॉगिन करें।"
      );
      router.push(`/auth/login?redirect=/pricing`);
      return;
    }

    try {
      setIsProcessing(true);

      // 1. Create Order on Backend (using apiFetch so Bearer token + cookie are both sent)
      const res = await apiFetch("/api/payment/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planTier, billingCycle }),
      });

      const orderData = await res.json();
      if (!res.ok || !orderData.success) {
        throw new Error(orderData.error || "Failed to initialize payment gateway order.");
      }

      // 2. Load Razorpay Checkout Script
      const scriptLoaded = await loadRazorpayScript();
      if (!scriptLoaded) {
        throw new Error(
          language === "en"
            ? "Could not load Razorpay payment engine. Please check internet connection."
            : "रेज़रपे भुगतान इंजन लोड नहीं हो सका। कृपया इंटरनेट जांचें।"
        );
      }

      // 3. Configure Razorpay Standard Options
      const rzpOptions = {
        key: orderData.keyId,
        amount: orderData.amount,
        currency: orderData.currency || "INR",
        name: "Advocase | Digital Court Diary",
        description: `${orderData.planName} (${billingCycle.toUpperCase()})`,
        image: "/logo.png",
        order_id: orderData.orderId,
        prefill: {
          name: orderData.customer?.name || user.name || "",
          email: orderData.customer?.email || user.email || "",
          contact: orderData.customer?.phone || user.phone || "",
        },
        notes: {
          chamberName: orderData.chamberName,
          planTier,
          billingCycle,
        },
        theme: {
          color: "#1e3a8a", // Courtroom Blue
        },
        modal: {
          ondismiss: () => {
            setIsProcessing(false);
            toast.info(
              language === "en" ? "Payment Dismissed" : "भुगतान रद्द किया गया",
              language === "en"
                ? "Transaction was cancelled. No charges were made."
                : "लेन-देन रद्द कर दिया गया। कोई शुल्क नहीं काटा गया।"
            );
          },
        },
        handler: async (response: {
          razorpay_payment_id: string;
          razorpay_order_id: string;
          razorpay_signature: string;
        }) => {
          try {
            toast.info(
              language === "en" ? "Verifying Payment..." : "भुगतान सत्यापित हो रहा है...",
              language === "en" ? "Confirming with banking network." : "बैंक नेटवर्क से पुष्टि की जा रही है।"
            );

            // 4. Verify Payment on Backend
            const verifyRes = await apiFetch("/api/payment/verify", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
                planTier,
                billingCycle,
              }),
            });

            const verifyData = await verifyRes.json();
            if (!verifyRes.ok || !verifyData.success) {
              throw new Error(verifyData.error || "Payment signature verification failed.");
            }

            // 5. Success: Refresh session profile and update state
            await refreshProfile();

            toast.success(
              language === "en" ? "Chamber Upgraded!" : "चेंबर अपग्रेड सफल!",
              verifyData.message || (language === "en" ? "Your premium subscription is now active." : "आपकी प्रीमियम सदस्यता सक्रिय हो गई है।")
            );

            if (onSuccess) {
              onSuccess();
            } else {
              router.push("/team");
            }
          } catch (err: any) {
            console.error("Verification failed:", err);
            toast.error(
              language === "en" ? "Verification Failed" : "सत्यापन विफल",
              err.message || (language === "en" ? "Payment was captured but verification failed. Please contact support." : "भुगतान कट गया किन्तु सत्यापन नहीं हुआ।")
            );
          } finally {
            setIsProcessing(false);
          }
        },
      };

      const razorpayInstance = new (window as any).Razorpay(rzpOptions);
      razorpayInstance.on("payment.failed", (response: any) => {
        setIsProcessing(false);
        console.warn("Razorpay Payment Failure:", response?.error || response);
        toast.error(
          language === "en" ? "Payment Failed" : "भुगतान विफल",
          response.error?.description || "Bank declined the transaction. Please try another payment method."
        );
      });

      razorpayInstance.open();
    } catch (err: any) {
      setIsProcessing(false);
      console.error("Checkout launch error:", err);
      toast.error(
        language === "en" ? "Payment Error" : "भुगतान त्रुटि",
        err.message || "Failed to start checkout."
      );
    }
  };

  return {
    startCheckout,
    isProcessing,
  };
}
