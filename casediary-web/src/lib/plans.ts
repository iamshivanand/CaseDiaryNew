export type PlanTierId = "solo" | "chamber_pro" | "firm_enterprise";

export interface PlanConfig {
  id: PlanTierId;
  name: string;
  nameHindi: string;
  maxSeats: number;
  monthlyAmount: number; // in INR
  yearlyAmount: number; // in INR
  monthlyPaise: number;
  yearlyPaise: number;
  features: string[];
}

export const PLAY_STORE_URL =
  "https://play.google.com/store/apps/details?id=com.iamshiv.CaseDiary";

export const PLANS: Record<PlanTierId, PlanConfig> = {
  solo: {
    id: "solo",
    name: "Solo Advocate",
    nameHindi: "सोलो अधिवक्ता",
    maxSeats: 1,
    monthlyAmount: 99,
    yearlyAmount: 999,
    monthlyPaise: 9900,
    yearlyPaise: 99900,
    features: [
      "Full Web Portal & Cloud Sync Access",
      "Unlimited Active Cases & Hearing Diary",
      "Daily Court Cause List View",
      "Free Public Bare Acts & Calculators",
      "Mobile App Offline Diary Sync",
    ],
  },
  chamber_pro: {
    id: "chamber_pro",
    name: "Pro Chamber",
    nameHindi: "प्रो चेंबर",
    maxSeats: 5,
    monthlyAmount: 499,
    yearlyAmount: 3999,
    monthlyPaise: 49900,
    yearlyPaise: 399900,
    features: [
      "Everything in Solo Advocate",
      "Up to 5 Unique Chamber Associates & Juniors",
      "QR & Link Team Invite Onboarding",
      "TipTap Legal Drafting Studio & Word Export",
      "WhatsApp Client Updates & Limitation Alerts",
    ],
  },
  firm_enterprise: {
    id: "firm_enterprise",
    name: "Chamber Enterprise",
    nameHindi: "चेंबर एंटरप्राइज",
    maxSeats: 50,
    monthlyAmount: 1499,
    yearlyAmount: 11999,
    monthlyPaise: 149900,
    yearlyPaise: 1199900,
    features: [
      "Everything in Pro Chamber",
      "Up to 50 Unique Associates & Firm Counsels",
      "Multi-Counsel Case Delegation & Duty Board",
      "Chamber Letterhead & Watermark Branding",
      "Firm Financial Ledger & Fee Audit Trail",
    ],
  },
};
