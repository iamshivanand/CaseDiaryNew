import { NextRequest, NextResponse } from "next/server";
import { pgDb } from "@/db/pgClient";
import * as pgSchema from "@/db/pgSchema";
import { eq } from "drizzle-orm";
import { verifyRazorpayWebhookSignature } from "@/lib/razorpay";
import { PLANS } from "@/lib/plans";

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

      return NextResponse.json({ success: true, status: "failed" });
    }

    if (eventType === "payment.captured" || eventType === "order.paid") {
      const [existingPayment] = await pgDb
        .select()
        .from(pgSchema.chamber_payments)
        .where(eq(pgSchema.chamber_payments.razorpay_order_id, orderId))
        .limit(1);

      if (!existingPayment) {
        return NextResponse.json({ success: true, ignored: true });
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

        const selectedPlan =
          PLANS[existingPayment.plan_tier as "chamber_pro" | "firm_enterprise"] ||
          PLANS.chamber_pro;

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
