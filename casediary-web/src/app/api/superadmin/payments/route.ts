import { NextRequest, NextResponse } from "next/server";
import { requireSuperAdmin } from "@/lib/auth";
import { pgDb } from "@/db/pgClient";
import * as schema from "@/db/pgSchema";
import { desc, eq } from "drizzle-orm";
import { PlanTierId } from "@/lib/plans";
import { getLivePlanById } from "@/lib/plansServer";

export async function GET(req: NextRequest) {
  try {
    const authUser = requireSuperAdmin(req);
    if (!authUser) {
      return NextResponse.json(
        { success: false, error: "Access denied. Platform SuperAdmin privileges required." },
        { status: 403 }
      );
    }

    const payments = await pgDb
      .select({
        id: schema.chamber_payments.id,
        orderId: schema.chamber_payments.razorpay_order_id,
        paymentId: schema.chamber_payments.razorpay_payment_id,
        amount: schema.chamber_payments.amount,
        currency: schema.chamber_payments.currency,
        planTier: schema.chamber_payments.plan_tier,
        billingCycle: schema.chamber_payments.billing_cycle,
        status: schema.chamber_payments.status,
        receipt: schema.chamber_payments.receipt,
        notes: schema.chamber_payments.notes,
        createdAt: schema.chamber_payments.created_at,
        chamberId: schema.chambers.id,
        chamberName: schema.chambers.name,
        userId: schema.users.id,
        userName: schema.users.name,
        userEmail: schema.users.email,
        userPhone: schema.users.phone,
      })
      .from(schema.chamber_payments)
      .leftJoin(schema.chambers, eq(schema.chamber_payments.chamber_id, schema.chambers.id))
      .leftJoin(schema.users, eq(schema.chamber_payments.user_id, schema.users.id))
      .orderBy(desc(schema.chamber_payments.created_at));

    return NextResponse.json({
      success: true,
      payments: payments.map((p) => ({
        ...p,
        amountInr: Math.round(p.amount / 100),
      })),
      total: payments.length,
    });
  } catch (err: any) {
    console.error("SuperAdmin Payments GET Error:", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to fetch payments ledger" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const authUser = requireSuperAdmin(req);
    if (!authUser) {
      return NextResponse.json(
        { success: false, error: "Access denied. Platform SuperAdmin privileges required." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const { chamberId, userId, planTier, amountInr, paymentMethod, receiptNote } = body;

    if (!chamberId || !userId || !planTier || !amountInr) {
      return NextResponse.json(
        { success: false, error: "chamberId, userId, planTier, and amountInr are required." },
        { status: 400 }
      );
    }

    const amountPaise = Math.round(Number(amountInr) * 100);
    const orderId = `manual_ord_${Date.now()}`;
    const paymentId = `manual_pay_${paymentMethod || "neft"}_${Date.now()}`;

    // 1. Insert manual payment record
    const [paymentRecord] = await pgDb
      .insert(schema.chamber_payments)
      .values({
        chamber_id: chamberId,
        user_id: userId,
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
        plan_tier: planTier,
        billing_cycle: "yearly",
        amount: amountPaise,
        status: "paid",
        receipt: `REC-${Date.now().toString().slice(-6)}`,
        notes: receiptNote || `Recorded by SuperAdmin (${paymentMethod || "Manual Offline Transfer"})`,
      })
      .returning();

    // 2. Activate chamber subscription for 1 year using live plan seat configuration
    const expiresAt = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);
    const tier = (
      ["solo", "chamber_pro", "firm_enterprise"].includes(planTier)
        ? planTier
        : "solo"
    ) as PlanTierId;
    const selectedPlan = await getLivePlanById(tier);

    await pgDb
      .update(schema.chambers)
      .set({
        plan_tier: tier,
        plan_status: "active",
        max_seats: selectedPlan.maxSeats,
        subscription_expires_at: expiresAt,
        updated_at: new Date(),
      })
      .where(eq(schema.chambers.id, chamberId));

    return NextResponse.json({
      success: true,
      payment: paymentRecord,
      message: `Offline payment of ₹${amountInr} recorded and chamber plan activated for 1 year!`,
    });
  } catch (err: any) {
    console.error("SuperAdmin Payments POST Error:", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to record manual payment." },
      { status: 500 }
    );
  }
}
