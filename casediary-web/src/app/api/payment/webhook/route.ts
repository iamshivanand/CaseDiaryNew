import { NextRequest, NextResponse } from "next/server";
import { pgDb } from "@/db/pgClient";
import * as pgSchema from "@/db/pgSchema";
import { eq, sql } from "drizzle-orm";
import { verifyRazorpayWebhookSignature } from "@/lib/razorpay";
import { PlanTierId } from "@/lib/plans";
import { getLivePlanById } from "@/lib/plansServer";

export async function POST(req: NextRequest) {
  try {
    const signature = req.headers.get("x-razorpay-signature");
    if (!signature) {
      return NextResponse.json(
        { success: false, error: "Missing x-razorpay-signature header." },
        { status: 400 }
      );
    }

    const rawBody = await req.text();
    const isValid = verifyRazorpayWebhookSignature(rawBody, signature);
    if (!isValid) {
      return NextResponse.json(
        { success: false, error: "Invalid webhook signature." },
        { status: 401 }
      );
    }

    const event = JSON.parse(rawBody);
    const eventType: string = event.event || "";
    const paymentEntity = event.payload?.payment?.entity;
    const orderId: string | undefined =
      paymentEntity?.order_id || event.payload?.order?.entity?.id;
    const paymentId: string | undefined = paymentEntity?.id;

    if (!orderId) {
      return NextResponse.json({ success: true, ignored: true });
    }

    if (eventType === "payment.failed") {
      await pgDb
        .update(pgSchema.chamber_payments)
        .set({
          razorpay_payment_id: paymentId || null,
          status: "failed",
          updated_at: new Date(),
        })
        .where(eq(pgSchema.chamber_payments.razorpay_order_id, orderId));

      await pgDb
        .update(pgSchema.community_contributions)
        .set({
          razorpay_payment_id: paymentId || null,
          status: "failed",
        })
        .where(eq(pgSchema.community_contributions.razorpay_order_id, orderId));

      return NextResponse.json({ success: true, status: "failed" });
    }

    if (eventType === "payment.captured" || eventType === "order.paid") {
      const [existingPayment] = await pgDb
        .select()
        .from(pgSchema.chamber_payments)
        .where(eq(pgSchema.chamber_payments.razorpay_order_id, orderId))
        .limit(1);

      if (!existingPayment) {
        // Check if this Razorpay order belongs to a Community Monetary Aid contribution
        const [contrib] = await pgDb
          .select()
          .from(pgSchema.community_contributions)
          .where(eq(pgSchema.community_contributions.razorpay_order_id, orderId))
          .limit(1);

        if (!contrib) {
          return NextResponse.json({ success: true, ignored: true });
        }

        if (contrib.status !== "verified") {
          await pgDb
            .update(pgSchema.community_contributions)
            .set({
              razorpay_payment_id: paymentId || contrib.razorpay_payment_id,
              status: "verified",
            })
            .where(eq(pgSchema.community_contributions.id, contrib.id));

          await pgDb
            .update(pgSchema.community_posts)
            .set({
              raised_amount_inr: sql`${pgSchema.community_posts.raised_amount_inr} + ${contrib.amount_inr}`,
              updated_at: new Date(),
            })
            .where(eq(pgSchema.community_posts.id, contrib.post_id));
        }

        return NextResponse.json({ success: true, status: "community_verified" });
      }

      if (existingPayment.status !== "paid") {
        await pgDb
          .update(pgSchema.chamber_payments)
          .set({
            razorpay_payment_id: paymentId || existingPayment.razorpay_payment_id,
            status: "paid",
            updated_at: new Date(),
          })
          .where(eq(pgSchema.chamber_payments.razorpay_order_id, orderId));

        const now = new Date();
        const expiryDate = new Date();
        if (existingPayment.billing_cycle === "yearly") {
          expiryDate.setFullYear(now.getFullYear() + 1);
        } else {
          expiryDate.setDate(now.getDate() + 30);
        }

        const tier = (
          ["solo", "chamber_pro", "firm_enterprise"].includes(existingPayment.plan_tier)
            ? existingPayment.plan_tier
            : "solo"
        ) as PlanTierId;
        const selectedPlan = await getLivePlanById(tier);

        await pgDb
          .update(pgSchema.chambers)
          .set({
            plan_tier: existingPayment.plan_tier,
            plan_status: "active",
            max_seats: selectedPlan.maxSeats,
            billing_cycle: existingPayment.billing_cycle,
            subscription_expires_at: expiryDate,
            updated_at: new Date(),
          })
          .where(eq(pgSchema.chambers.id, existingPayment.chamber_id));
      }

      return NextResponse.json({ success: true, status: "paid" });
    }

    return NextResponse.json({ success: true, ignored: true });
  } catch (error: any) {
    console.error("Razorpay Webhook Error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Webhook processing failed." },
      { status: 500 }
    );
  }
}
