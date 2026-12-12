import { NextRequest, NextResponse } from "next/server";
import { getAuthUser, signAuthToken } from "@/lib/auth";
import { pgDb } from "@/db/pgClient";
import * as pgSchema from "@/db/pgSchema";
import { eq, and } from "drizzle-orm";
import { verifyRazorpaySignature } from "@/lib/razorpay";
import { PLANS } from "@/lib/plans";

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
      planTier = "chamber_pro",
      billingCycle = "yearly",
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
        message: `Demo chamber successfully upgraded to ${PLANS[planTier as "chamber_pro"]?.name || "Pro"}!`,
        planTier,
        billingCycle,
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

    // 3. Mark payment as paid in database
    await pgDb
      .update(pgSchema.chamber_payments)
      .set({
        razorpay_payment_id,
        razorpay_signature,
        status: "paid",
        updated_at: new Date(),
      })
      .where(eq(pgSchema.chamber_payments.razorpay_order_id, razorpay_order_id));

    // 4. Calculate subscription expiry
    const now = new Date();
    const expiryDate = new Date();
    if (billingCycle === "yearly") {
      expiryDate.setFullYear(now.getFullYear() + 1);
    } else {
      expiryDate.setDate(now.getDate() + 30);
    }

    const selectedPlan = PLANS[planTier as "chamber_pro" | "firm_enterprise"] || PLANS.chamber_pro;

    // 5. Upgrade the Chamber
    const chamberId = authUser.chamberId;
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

    // 6. Generate refreshed session token with updated planTier
    const refreshedToken = signAuthToken({
      userId: authUser.userId,
      email: authUser.email,
      phone: authUser.phone,
      name: authUser.name,
      role: authUser.role,
      chamberId: authUser.chamberId,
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
