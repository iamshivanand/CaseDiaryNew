"use client";

import React, { useState } from "react";
import {
  Mail,
  QrCode,
  X,
  Copy,
  Check,
  Send,
  Building,
  UserCheck,
  ShieldCheck,
  Loader2,
  AlertCircle,
  Users,
  Plus,
  Sparkles,
  Phone,
  Briefcase,
} from "lucide-react";
import { formatDate } from "@/lib/utils";
import { useLanguage } from "@/context/LanguageContext";
import { apiFetch } from "@/lib/apiClient";

interface ChamberInviteModalProps {
  isOpen: boolean;
  onClose: () => void;
  onMemberAdded?: () => void;
  chamberName?: string;
  seniorName?: string;
}

export function ChamberInviteModal({
  isOpen,
  onClose,
  onMemberAdded,
  chamberName = "Law Chamber",
  seniorName = "Senior Advocate",
}: ChamberInviteModalProps) {
  const { language } = useLanguage();
  const [modalTab, setModalTab] = useState<"email-add" | "qr-invite">("email-add");

  // Email Direct Add Form State
  const [emailForm, setEmailForm] = useState({
    name: "",
    email: "",
    role: "Associate Advocate",
    phone: "",
    barCouncilNumber: "",
    assigned_courts: "Tis Hazari Courts, Patiala House",
  });
  const [emailSubmitting, setEmailSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  // QR Invite Link State
  const [role, setRole] = useState("Associate Advocate");
  const [targetEmail, setTargetEmail] = useState("");
  const [targetPhone, setTargetPhone] = useState("");
  const [expiresInDays, setExpiresInDays] = useState("7");
  const [generating, setGenerating] = useState(false);
  const [inviteResult, setInviteResult] = useState<any | null>(null);
  const [copied, setCopied] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleEmailAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    const email = emailForm.email.trim();
    const name = emailForm.name.trim();

    if (!email) {
      setFormError("Associate email address is required.");
      return;
    }
    if (!name) {
      setFormError("Associate name is required.");
      return;
    }

    setEmailSubmitting(true);
    try {
      const res = await apiFetch("/api/team", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...emailForm,
          name,
          email: email.toLowerCase(),
        }),
      });

      const data = await res.json();
      if (data.success) {
        setFormSuccess(
          data.message || `Advocate ${name} has been added to ${chamberName}.`
        );
        onMemberAdded?.();
        setTimeout(() => {
          setEmailForm({
            name: "",
            email: "",
            role: "Associate Advocate",
            phone: "",
            barCouncilNumber: "",
            assigned_courts: "Tis Hazari Courts, Patiala House",
          });
          setFormSuccess(null);
          onClose();
        }, 1500);
      } else {
        setFormError(data.error || "Failed to add member to chamber.");
      }
    } catch (err: any) {
      setFormError("Network error adding member. Please check your connection.");
    } finally {
      setEmailSubmitting(false);
    }
  };

  const handleGenerateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    setInviteError(null);

    try {
      const res = await apiFetch("/api/team/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role,
          target_email: targetEmail.trim() || undefined,
          target_phone: targetPhone.trim() || undefined,
          expiresInDays: parseInt(expiresInDays, 10) || 7,
          max_uses: 1,
        }),
      });

      const data = await res.json();
      if (data.success) {
        setInviteResult(data.invitation);
      } else {
        setInviteError(data.error || "Failed to generate chamber invitation.");
      }
    } catch (err) {
      setInviteError("Network error generating invitation.");
    } finally {
      setGenerating(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const dispatchWhatsApp = (joinUrl: string, roleName: string) => {
    const text =
      `*OFFICIAL CHAMBER INVITATION | ADVOCASE*\n\n` +
      `Adv. ${seniorName} invites you to join *${chamberName}* as an *${roleName}*.\n\n` +
      `Tap the secure onboarding link below to access your digital briefcase:\n` +
      `${joinUrl}\n\n` +
      `_Role & Chamber are pre-locked by the Senior Advocate._`;

    const phone = targetPhone.replace(/[^0-9]/g, "");
    const url = phone
      ? `https://api.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(text)}`
      : `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
    window.open(url, "_blank");
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-xs">
      <div className="bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden max-h-[92vh] flex flex-col text-zinc-900 dark:text-zinc-100">
        
        {/* Header */}
        <div className="p-5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between shrink-0">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-500">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base sm:text-lg text-zinc-900 dark:text-white">
                {language === "en" ? "Add Associate to Chamber" : "चेंबर में एसोसिएट जोड़ें"}
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {chamberName}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab switch */}
        <div className="flex border-b border-zinc-200 dark:border-zinc-800 px-5 pt-3 space-x-4 text-xs font-semibold shrink-0">
          <button
            onClick={() => setModalTab("email-add")}
            className={`pb-3 border-b-2 transition-all flex items-center space-x-1.5 cursor-pointer ${
              modalTab === "email-add"
                ? "border-amber-500 text-amber-600 dark:text-amber-400"
                : "border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300"
            }`}
          >
            <Mail className="w-4 h-4" />
            <span>{language === "en" ? "Add by Email (Instant)" : "ईमेल द्वारा जोड़ें (त्वरित)"}</span>
          </button>

          <button
            onClick={() => setModalTab("qr-invite")}
            className={`pb-3 border-b-2 transition-all flex items-center space-x-1.5 cursor-pointer ${
              modalTab === "qr-invite"
                ? "border-amber-500 text-amber-600 dark:text-amber-400"
                : "border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300"
            }`}
          >
            <QrCode className="w-4 h-4" />
            <span>{language === "en" ? "QR Code & Link" : "QR कोड एवं लिंक"}</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          
          {/* TAB 1: Add by Email */}
          {modalTab === "email-add" && (
            <form onSubmit={handleEmailAddSubmit} className="space-y-4">
              <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-2xl text-xs text-amber-800 dark:text-amber-300 flex items-start space-x-2.5">
                <ShieldCheck className="w-4 h-4 shrink-0 text-amber-500 mt-0.5" />
                <span>
                  Adding by email instantly links the junior to your chamber. When they sign in with this email, they will have direct access to assigned cases, cause lists, and duties.
                </span>
              </div>

              {formError && (
                <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl text-xs text-rose-500 flex items-center space-x-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {formSuccess && (
                <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-xs text-emerald-500 flex items-center space-x-2">
                  <Check className="w-4 h-4 shrink-0" />
                  <span>{formSuccess}</span>
                </div>
              )}

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                    Associate's Email Address *
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-zinc-400 absolute left-3 top-2.5" />
                    <input
                      type="email"
                      required
                      value={emailForm.email}
                      onChange={(e) =>
                        setEmailForm({ ...emailForm, email: e.target.value })
                      }
                      placeholder="e.g. advocate.vikram@delhibar.org"
                      className="w-full pl-9 pr-3 py-2 rounded-xl text-xs border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                    Full Legal Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={emailForm.name}
                    onChange={(e) =>
                      setEmailForm({ ...emailForm, name: e.target.value })
                    }
                    placeholder="e.g. Adv. Vikram Mehra"
                    className="w-full px-3 py-2 rounded-xl text-xs border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-white focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                      Chamber Role
                    </label>
                    <select
                      value={emailForm.role}
                      onChange={(e) =>
                        setEmailForm({ ...emailForm, role: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-xl text-xs border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-white focus:outline-none focus:border-amber-500"
                    >
                      <option value="Associate Advocate">Associate Advocate</option>
                      <option value="Junior Advocate">Junior Advocate</option>
                      <option value="Senior Associate">Senior Associate</option>
                      <option value="Court Clerk / Munshi">Court Clerk / Munshi</option>
                      <option value="Legal Intern">Legal Intern</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                      Phone (WhatsApp)
                    </label>
                    <div className="relative">
                      <Phone className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        value={emailForm.phone}
                        onChange={(e) =>
                          setEmailForm({ ...emailForm, phone: e.target.value })
                        }
                        placeholder="+91 98765 43210"
                        className="w-full pl-8 pr-3 py-2 rounded-xl text-xs border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-white focus:outline-none focus:border-amber-500"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                      Bar Council No. (Optional)
                    </label>
                    <input
                      type="text"
                      value={emailForm.barCouncilNumber}
                      onChange={(e) =>
                        setEmailForm({
                          ...emailForm,
                          barCouncilNumber: e.target.value,
                        })
                      }
                      placeholder="e.g. D/4590/2021"
                      className="w-full px-3 py-2 rounded-xl text-xs border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                      Assigned Courts
                    </label>
                    <input
                      type="text"
                      value={emailForm.assigned_courts}
                      onChange={(e) =>
                        setEmailForm({
                          ...emailForm,
                          assigned_courts: e.target.value,
                        })
                      }
                      placeholder="e.g. Tis Hazari, High Court"
                      className="w-full px-3 py-2 rounded-xl text-xs border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end space-x-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={emailSubmitting}
                  className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs flex items-center space-x-2 shadow-xs transition-all cursor-pointer disabled:opacity-50"
                >
                  {emailSubmitting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Adding to Roster...</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add to Chamber Roster</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}

          {/* TAB 2: QR Code & Link */}
          {modalTab === "qr-invite" && (
            <div className="space-y-4">
              {!inviteResult ? (
                <form onSubmit={handleGenerateInvite} className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                      Assigned Role
                    </label>
                    <select
                      value={role}
                      onChange={(e) => setRole(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl text-xs border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-white"
                    >
                      <option value="Associate Advocate">Associate Advocate</option>
                      <option value="Junior Advocate">Junior Advocate</option>
                      <option value="Senior Associate">Senior Associate</option>
                      <option value="Court Clerk / Munshi">Court Clerk / Munshi</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                        Email Restriction (Optional)
                      </label>
                      <input
                        type="email"
                        value={targetEmail}
                        onChange={(e) => setTargetEmail(e.target.value)}
                        placeholder="associate@email.com"
                        className="w-full px-3 py-2 rounded-xl text-xs border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                        Phone (WhatsApp)
                      </label>
                      <input
                        type="text"
                        value={targetPhone}
                        onChange={(e) => setTargetPhone(e.target.value)}
                        placeholder="+91 98765 43210"
                        className="w-full px-3 py-2 rounded-xl text-xs border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-white"
                      />
                    </div>
                  </div>

                  {inviteError && (
                    <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl text-xs text-rose-500">
                      {inviteError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={generating}
                    className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs flex items-center justify-center space-x-2"
                  >
                    {generating ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <QrCode className="w-3.5 h-3.5" />
                    )}
                    <span>Generate QR Code & Link</span>
                  </button>
                </form>
              ) : (
                <div className="text-center space-y-4">
                  <div className="p-4 bg-white rounded-2xl border inline-block shadow-md">
                    <img
                      src={inviteResult.qrDataUrl}
                      alt="Chamber QR Code"
                      className="w-48 h-48 mx-auto"
                    />
                  </div>
                  <div className="flex items-center justify-center gap-2">
                    <button
                      onClick={() => copyToClipboard(inviteResult.joinUrl)}
                      className="px-4 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-semibold flex items-center space-x-1.5"
                    >
                      {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copied ? "Copied Link" : "Copy Link"}</span>
                    </button>
                    <button
                      onClick={() => dispatchWhatsApp(inviteResult.joinUrl, inviteResult.role)}
                      className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center space-x-1.5"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Send WhatsApp</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

        </div>

      </div>
    </div>
  );
}
