export interface PlanConfig {
  id: "solo" | "chamber_pro" | "firm_enterprise";
  name: string;
  nameHindi: string;
  maxSeats: number;
  monthlyAmount: number; // in INR
  yearlyAmount: number; // in INR
  monthlyPaise: number;
  yearlyPaise: number;
  features: string[];
}

export const PLANS: Record<"solo" | "chamber_pro" | "firm_enterprise", PlanConfig> = {
  solo: {
    id: "solo",
    name: "Solo Starter",
    nameHindi: "सोलो स्टार्टर",
    maxSeats: 1,
    monthlyAmount: 0,
    yearlyAmount: 0,
    monthlyPaise: 0,
    yearlyPaise: 0,
    features: [
      "Up to 10 Active Cases",
      "Daily Court Cause List View",
      "Free Public Bare Acts & Calculators",
      "Mobile App Offline Diary Sync",
    ],
  },
  chamber_pro: {
    id: "chamber_pro",
    name: "Pro Advocate",
    nameHindi: "प्रो एडवोकेट",
    maxSeats: 5,
    monthlyAmount: 499,
    yearlyAmount: 3999,
    monthlyPaise: 49900,
    yearlyPaise: 399900,
    features: [
      "Unlimited Active Cases & Documents",
      "eCourts Auto-Sync for Daily Cause Lists",
      "TipTap Legal Drafting Studio",
      "WhatsApp Client Updates",
      "Word (.doc) & Courtroom Print PDF Exports",
      "Automated Statutory Limitation Alerts",
      "Up to 5 Chamber Associates & Juniors",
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
      "Everything in Pro Advocate",
      "Multi-Counsel Case Delegation & Workflow",
      "Real-Time Chamber Pass-Over Board",
      "Chamber Letterhead & Watermark Branding",
      "Firm Financial Ledger & Fee Audit Trail",
      "Priority WhatsApp & Phone Chamber Support",
      "Up to 50 Associates & Firm Counsels",
    ],
  },
};
