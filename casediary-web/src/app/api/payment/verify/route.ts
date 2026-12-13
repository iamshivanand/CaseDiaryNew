import { NextRequest, NextResponse } from "next/server";
import { getAuthUser, signAuthToken } from "@/lib/auth";
import { pgDb } from "@/db/pgClient";
import * as pgSchema from "@/db/pgSchema";
import { eq, and } from "drizzle-orm";
import { verifyRazorpaySignature } from "@/lib/razorpay";
import { PLANS, PlanTierId } from "@/lib/plans";
import { getLivePlanById } from "@/lib/plansServer";

export async function POST(req: NextRequest) {
  try {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return NextResponse.json(
        { success: false, error: "Authentication required to verify payment." },
        { status: 401 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      planTier: bodyPlanTier = "chamber_pro",
      billingCycle: bodyBillingCycle = "yearly",
    } = body;

    if (!razorpay_order_id || !razorpay_payment_id) {
      return NextResponse.json(
        { success: false, error: "Missing Razorpay order or payment transaction parameters." },
        { status: 400 }
      );
    }

    // 1. Demo Mode bypass for testing
    if (authUser.isDemo || razorpay_order_id.startsWith("order_demo_")) {
      return NextResponse.json({
        success: true,
        message: `Demo chamber successfully upgraded to ${PLANS[bodyPlanTier as "chamber_pro"]?.name || "Pro"}!`,
        planTier: bodyPlanTier,
        billingCycle: bodyBillingCycle,
        isDemo: true,
      });
    }

    // 2. Strict HMAC SHA256 Signature Verification
    const isAuthentic = verifyRazorpaySignature({
      orderId: razorpay_order_id,
      paymentId: razorpay_payment_id,
      signature: razorpay_signature,
    });

    if (!isAuthentic) {
      console.error("Razorpay Signature Tampering Detected:", {
        orderId: razorpay_order_id,
        paymentId: razorpay_payment_id,
      });
      return NextResponse.json(
        { success: false, error: "Payment verification failed: Invalid transaction signature." },
        { status: 400 }
      );
    }

    // 3. Look up authoritative payment order in DB (never trust client-supplied planTier/billingCycle)
    const [paymentRecord] = await pgDb
      .select()
      .from(pgSchema.chamber_payments)
      .where(eq(pgSchema.chamber_payments.razorpay_order_id, razorpay_order_id))
      .limit(1);

    if (!paymentRecord) {
      return NextResponse.json(
        { success: false, error: "Payment order record not found." },
        { status: 404 }
      );
    }

    if (authUser.chamberId && paymentRecord.chamber_id && paymentRecord.chamber_id !== authUser.chamberId) {
      return NextResponse.json(
        { success: false, error: "Forbidden: Payment order does not belong to your chamber." },
        { status: 403 }
      );
    }

    const planTier = (
      ["solo", "chamber_pro", "firm_enterprise"].includes(paymentRecord.plan_tier)
        ? paymentRecord.plan_tier
        : "solo"
    ) as PlanTierId;
    const billingCycle = paymentRecord.billing_cycle === "yearly" ? "yearly" : "monthly";
    const selectedPlan = await getLivePlanById(planTier);

    if (paymentRecord.status === "paid") {
      return NextResponse.json({
        success: true,
        message: `Payment already verified for ${selectedPlan.name}.`,
        planTier,
        billingCycle,
      });
    }

    // 4. Mark payment as paid in database
    await pgDb
      .update(pgSchema.chamber_payments)
      .set({
        razorpay_payment_id,
        razorpay_signature,
        status: "paid",
        updated_at: new Date(),
      })
      .where(eq(pgSchema.chamber_payments.id, paymentRecord.id));

    // 5. Calculate subscription expiry
    const now = new Date();
    const expiryDate = new Date();
    if (billingCycle === "yearly") {
      expiryDate.setFullYear(now.getFullYear() + 1);
    } else {
      expiryDate.setDate(now.getDate() + 30);
    }

    // 6. Upgrade the Chamber
    const chamberId = paymentRecord.chamber_id || authUser.chamberId;
    if (chamberId) {
      await pgDb
        .update(pgSchema.chambers)
        .set({
          plan_tier: planTier,
          plan_status: "active",
          max_seats: selectedPlan.maxSeats,
          billing_cycle: billingCycle,
          subscription_expires_at: expiryDate,
          updated_at: new Date(),
        })
        .where(eq(pgSchema.chambers.id, chamberId));
    }

    // 7. Generate refreshed session token with updated planTier
    const refreshedToken = signAuthToken({
      userId: authUser.userId,
      email: authUser.email,
      phone: authUser.phone,
      name: authUser.name,
      role: authUser.role,
      chamberId: chamberId || authUser.chamberId,
      planTier: planTier,
    });

    const response = NextResponse.json({
      success: true,
      message: `Payment successful! Your chamber is now upgraded to ${selectedPlan.name}.`,
      planTier,
      billingCycle,
      subscriptionExpiresAt: expiryDate.toISOString(),
    });

    // Update HttpOnly auth cookie
    response.cookies.set("advocase_token", refreshedToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 30 * 24 * 60 * 60,
      path: "/",
    });

    return response;
  } catch (error: any) {
    console.error("Payment Verification Exception:", error);
    return NextResponse.json(
      {
        success: false,
        error: error.message || "Failed to complete payment verification.",
      },
      { status: 500 }
    );
  }
}
