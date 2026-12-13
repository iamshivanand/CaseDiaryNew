import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/lib/auth";
import { pgDb } from "@/db/pgClient";
import * as pgSchema from "@/db/pgSchema";
import { and, eq, sql } from "drizzle-orm";
import { createRazorpayOrder, verifyRazorpaySignature } from "@/lib/razorpay";
import { enrichCommunityPosts } from "@/lib/community";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return NextResponse.json(
        { success: false, error: "Authentication required to contribute." },
        { status: 401 }
      );
    }

    const { id: postId } = await params;
    const body = await req.json().catch(() => ({}));
    const {
      mode = "upi_pledge", // "razorpay_order" | "razorpay_verify" | "upi_pledge"
      amountInr,
      isAnonymous = false,
      utrReference,
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
    } = body;

    if (authUser.isDemo) {
      if (mode === "razorpay_order") {
        return NextResponse.json({
          success: true,
          isDemo: true,
          orderId: `order_demo_aid_${Date.now()}`,
          amount: Math.round(Number(amountInr || 500) * 100),
          currency: "INR",
          keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "rzp_test_Tzx5pmI1CF2LlA",
        });
      }
      return NextResponse.json({
        success: true,
        isDemo: true,
        message: "Demo contribution recorded in preview.",
      });
    }

    const [post] = await pgDb
      .select()
      .from(pgSchema.community_posts)
      .where(
        and(
          eq(pgSchema.community_posts.id, postId),
          eq(pgSchema.community_posts.post_type, "monetary_aid"),
          eq(pgSchema.community_posts.status, "approved")
        )
      )
      .limit(1);

    if (!post) {
      return NextResponse.json(
        { success: false, error: "Active monetary aid request not found." },
        { status: 404 }
      );
    }

    if (mode === "razorpay_order") {
      const amount = Math.round(Number(amountInr));
      if (!amount || amount < 50) {
        return NextResponse.json(
          { success: false, error: "Minimum contribution amount is ₹50." },
          { status: 400 }
        );
      }

      const order = await createRazorpayOrder({
        amount: amount * 100,
        currency: "INR",
        receipt: `aid_${postId.slice(0, 8)}_${Date.now()}`,
        notes: {
          community_post_id: postId,
          contributor_user_id: authUser.userId,
          is_anonymous: String(Boolean(isAnonymous)),
        },
      });

      await pgDb.insert(pgSchema.community_contributions).values({
        post_id: postId,
        contributor_user_id: authUser.userId,
        payment_method: "razorpay",
        amount_inr: amount,
        is_anonymous: Boolean(isAnonymous),
        razorpay_order_id: order.id,
        status: "pending_verification",
      });

      return NextResponse.json({
        success: true,
        orderId: order.id,
        amount: order.amount,
        currency: order.currency,
        keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_ID,
      });
    }

    if (mode === "razorpay_verify") {
      if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
        return NextResponse.json(
          { success: false, error: "Missing Razorpay verification parameters." },
          { status: 400 }
        );
      }

      const isAuthentic = verifyRazorpaySignature({
        orderId: razorpay_order_id,
        paymentId: razorpay_payment_id,
        signature: razorpay_signature,
      });

      if (!isAuthentic) {
        return NextResponse.json(
          { success: false, error: "Invalid Razorpay payment signature." },
          { status: 400 }
        );
      }

      const [existing] = await pgDb
        .select()
        .from(pgSchema.community_contributions)
        .where(
          and(
            eq(pgSchema.community_contributions.razorpay_order_id, razorpay_order_id),
            eq(pgSchema.community_contributions.post_id, postId),
            eq(pgSchema.community_contributions.contributor_user_id, authUser.userId)
          )
        )
        .limit(1);

      if (!existing) {
        return NextResponse.json(
          { success: false, error: "Contribution order not found for this post." },
          { status: 404 }
        );
      }

      if (existing && existing.status !== "verified") {
        await pgDb
          .update(pgSchema.community_contributions)
          .set({
            razorpay_payment_id,
            status: "verified",
          })
          .where(eq(pgSchema.community_contributions.id, existing.id));

        await pgDb
          .update(pgSchema.community_posts)
          .set({
            raised_amount_inr: sql`${pgSchema.community_posts.raised_amount_inr} + ${existing.amount_inr}`,
            updated_at: new Date(),
          })
          .where(eq(pgSchema.community_posts.id, postId));
      }

      const [updatedPost] = await pgDb
        .select()
        .from(pgSchema.community_posts)
        .where(eq(pgSchema.community_posts.id, postId))
        .limit(1);

      const [enriched] = updatedPost ? await enrichCommunityPosts([updatedPost], authUser.userId) : [null];

      return NextResponse.json({
        success: true,
        post: enriched,
        message: "Thank you! Your contribution has been verified and added.",
      });
    }

    // Default: Direct UPI / QR pledge with UTR reference
    const amount = Math.round(Number(amountInr));
    if (!amount || amount <= 0) {
      return NextResponse.json(
        { success: false, error: "Valid contribution amount is required." },
        { status: 400 }
      );
    }

    if (!utrReference || String(utrReference).trim().length < 6) {
      return NextResponse.json(
        { success: false, error: "Please enter a valid UPI / UTR reference number (min 6 characters)." },
        { status: 400 }
      );
    }

    await pgDb.insert(pgSchema.community_contributions).values({
      post_id: postId,
      contributor_user_id: authUser.userId,
      payment_method: "upi_direct",
      amount_inr: amount,
      is_anonymous: Boolean(isAnonymous),
      utr_reference: String(utrReference).trim(),
      status: "pending_verification",
    });

    const [enriched] = await enrichCommunityPosts([post], authUser.userId);

    return NextResponse.json({
      success: true,
      post: enriched,
      message: "UPI pledge submitted! Admin will verify the UTR and update the raised total.",
    });
  } catch (err: any) {
    console.error("POST /api/community/[id]/contribute error:", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to process contribution." },
      { status: 500 }
    );
  }
}
