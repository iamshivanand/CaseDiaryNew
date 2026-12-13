import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/lib/auth";
import { pgDb } from "@/db/pgClient";
import * as pgSchema from "@/db/pgSchema";
import { eq } from "drizzle-orm";
import { createRazorpayOrder } from "@/lib/razorpay";
import { PlanTierId } from "@/lib/plans";
import { getLivePlanById } from "@/lib/plansServer";

export async function POST(req: NextRequest) {
  try {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return NextResponse.json(
        { success: false, error: "Authentication required to initiate chamber upgrade." },
        { status: 401 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const planTier = (body.planTier as PlanTierId) || "solo";
    const billingCycle = (body.billingCycle as "monthly" | "yearly") || "monthly";

    if (!["solo", "chamber_pro", "firm_enterprise"].includes(planTier)) {
      return NextResponse.json(
        { success: false, error: "Invalid plan selected." },
        { status: 400 }
      );
    }

    const selectedPlan = await getLivePlanById(planTier);
    const amountInPaise =
      billingCycle === "yearly" ? selectedPlan.yearlyPaise : selectedPlan.monthlyPaise;

    if (amountInPaise <= 0) {
      return NextResponse.json(
        { success: false, error: "Selected plan has zero payable amount." },
        { status: 400 }
      );
    }

    // Demo Mode fallback for immediate testing without postgres if needed
    if (authUser.isDemo) {
      const demoOrderId = `order_demo_${Date.now()}`;
      return NextResponse.json({
        success: true,
        orderId: demoOrderId,
        amount: amountInPaise,
        currency: "INR",
        keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "rzp_test_Tzx5pmI1CF2LlA",
        planTier,
        planName: selectedPlan.name,
        billingCycle,
        chamberName: "Demo Law Chamber",
        isDemo: true,
      });
    }

    // Lookup user & chamber in PostgreSQL
    const [user] = await pgDb
      .select()
      .from(pgSchema.users)
      .where(eq(pgSchema.users.id, authUser.userId))
      .limit(1);

    if (!user) {
      return NextResponse.json(
        { success: false, error: "Advocate account not found." },
        { status: 404 }
      );
    }

    let chamberId = authUser.chamberId;
    let chamberName = "Law Chamber";

    if (chamberId) {
      const [chamber] = await pgDb
        .select()
        .from(pgSchema.chambers)
        .where(eq(pgSchema.chambers.id, chamberId))
        .limit(1);

      if (chamber) {
        chamberName = chamber.name;
      }
    } else {
      // Auto-create initial chamber if missing (remains pending_payment until verified)
      const [newChamber] = await pgDb
        .insert(pgSchema.chambers)
        .values({
          name: `${user.name}'s Law Chamber`,
          plan_tier: planTier,
          plan_status: "pending_payment",
          max_seats: 1,
        })
        .returning();

      chamberId = newChamber.id;
      chamberName = newChamber.name;

      await pgDb.insert(pgSchema.chamber_members).values({
        chamber_id: chamberId,
        user_id: user.id,
        name: user.name,
        role: "Senior Advocate",
        email: user.email || undefined,
        phone: user.phone || undefined,
        status: "Active",
      });
    }

    const receipt = `rcpt_${chamberId.slice(0, 8)}_${Date.now()}`;

    // Call Razorpay Orders REST API
    const order = await createRazorpayOrder({
      amount: amountInPaise,
      currency: "INR",
      receipt,
      notes: {
        chamberId,
        userId: user.id,
        planTier,
        billingCycle,
        advocateName: user.name,
        email: user.email || "",
      },
    });

    // Record order in database
    await pgDb.insert(pgSchema.chamber_payments).values({
      chamber_id: chamberId,
      user_id: user.id,
      razorpay_order_id: order.id,
      plan_tier: planTier,
      billing_cycle: billingCycle,
      amount: order.amount,
      currency: order.currency,
      status: "created",
      receipt: order.receipt,
      notes: JSON.stringify(order.notes),
    });

    return NextResponse.json({
      success: true,
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_ID,
      planTier,
      planName: selectedPlan.name,
      billingCycle,
      chamberName,
      customer: {
        name: user.name,
        email: user.email,
        phone: user.phone,
      },
    });
  } catch (error: any) {
    console.error("Payment Order Creation Exception:", error);
    return NextResponse.json(
      {
        success: false,
        error: error.message || "Failed to generate Razorpay payment order.",
      },
      { status: 500 }
    );
  }
}
