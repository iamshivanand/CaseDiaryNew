import { NextRequest, NextResponse } from "next/server";
import { requireSuperAdmin } from "@/lib/auth";
import { pgDb } from "@/db/pgClient";
import * as pgSchema from "@/db/pgSchema";
import { desc, eq, sql } from "drizzle-orm";
import { enrichCommunityPosts } from "@/lib/community";

export async function GET(req: NextRequest) {
  try {
    const authUser = requireSuperAdmin(req);
    if (!authUser) {
      return NextResponse.json(
        { success: false, error: "Access denied. Platform SuperAdmin privileges required." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const statusFilter = searchParams.get("status");

    const rows = statusFilter
      ? await pgDb
          .select()
          .from(pgSchema.community_posts)
          .where(eq(pgSchema.community_posts.status, statusFilter))
          .orderBy(desc(pgSchema.community_posts.created_at))
      : await pgDb
          .select()
          .from(pgSchema.community_posts)
          .orderBy(desc(pgSchema.community_posts.created_at));

    const posts = await enrichCommunityPosts(rows, authUser.userId);

    const pendingUpiContributions = await pgDb
      .select({
        id: pgSchema.community_contributions.id,
        postId: pgSchema.community_contributions.post_id,
        postTitle: pgSchema.community_posts.title,
        amountInr: pgSchema.community_contributions.amount_inr,
        utrReference: pgSchema.community_contributions.utr_reference,
        isAnonymous: pgSchema.community_contributions.is_anonymous,
        contributorName: pgSchema.users.name,
        createdAt: pgSchema.community_contributions.created_at,
      })
      .from(pgSchema.community_contributions)
      .innerJoin(
        pgSchema.community_posts,
        eq(pgSchema.community_contributions.post_id, pgSchema.community_posts.id)
      )
      .leftJoin(
        pgSchema.users,
        eq(pgSchema.community_contributions.contributor_user_id, pgSchema.users.id)
      )
      .where(eq(pgSchema.community_contributions.status, "pending_verification"))
      .orderBy(desc(pgSchema.community_contributions.created_at));

    return NextResponse.json({
      success: true,
      posts,
      pendingUpiContributions,
    });
  } catch (err: any) {
    console.error("GET /api/superadmin/community error:", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to load moderation queue." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const authUser = requireSuperAdmin(req);
    if (!authUser) {
      return NextResponse.json(
        { success: false, error: "Access denied. Platform SuperAdmin privileges required." },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const {
      postId,
      contributionId,
      action, // "approve" | "reject" | "close" | "toggle_pin" | "toggle_urgent" | "verify_upi" | "reject_upi"
      rejectionReason,
      isPinned,
      isUrgent,
    } = body;

    if (contributionId && (action === "verify_upi" || action === "reject_upi")) {
      const [contrib] = await pgDb
        .select()
        .from(pgSchema.community_contributions)
        .where(eq(pgSchema.community_contributions.id, contributionId))
        .limit(1);

      if (!contrib) {
        return NextResponse.json(
          { success: false, error: "Contribution not found." },
          { status: 404 }
        );
      }

      if (action === "verify_upi") {
        if (contrib.status === "verified") {
          return NextResponse.json({
            success: true,
            message: "UPI contribution is already verified.",
          });
        }

        await pgDb
          .update(pgSchema.community_contributions)
          .set({ status: "verified" })
          .where(eq(pgSchema.community_contributions.id, contributionId));

        await pgDb
          .update(pgSchema.community_posts)
          .set({
            raised_amount_inr: sql`${pgSchema.community_posts.raised_amount_inr} + ${contrib.amount_inr}`,
            updated_at: new Date(),
          })
          .where(eq(pgSchema.community_posts.id, contrib.post_id));

        return NextResponse.json({
          success: true,
          message: `Verified ₹${contrib.amount_inr} UPI contribution.`,
        });
      }

      if (action === "reject_upi") {
        if (contrib.status === "verified") {
          return NextResponse.json(
            { success: false, error: "Cannot reject an already-verified contribution." },
            { status: 409 }
          );
        }

        await pgDb
          .update(pgSchema.community_contributions)
          .set({ status: "failed" })
          .where(eq(pgSchema.community_contributions.id, contributionId));

        return NextResponse.json({
          success: true,
          message: "UPI pledge marked as failed/invalid.",
        });
      }
    }

    if (!postId) {
      return NextResponse.json(
        { success: false, error: "postId is required." },
        { status: 400 }
      );
    }

    const [existing] = await pgDb
      .select()
      .from(pgSchema.community_posts)
      .where(eq(pgSchema.community_posts.id, postId))
      .limit(1);

    if (!existing) {
      return NextResponse.json(
        { success: false, error: "Community post not found." },
        { status: 404 }
      );
    }

    const updates: Partial<typeof pgSchema.community_posts.$inferInsert> = {
      updated_at: new Date(),
    };

    if (action === "approve") {
      updates.status = "approved";
      updates.reviewed_by = authUser.userId === "dev-superadmin" ? null : authUser.userId;
      updates.reviewed_at = new Date();
      updates.rejection_reason = null;
      if (typeof isPinned === "boolean") updates.is_pinned = isPinned;
      if (typeof isUrgent === "boolean") updates.is_urgent = isUrgent;
    } else if (action === "reject") {
      updates.status = "rejected";
      updates.is_pinned = false;
      updates.is_urgent = false;
      updates.reviewed_by = authUser.userId === "dev-superadmin" ? null : authUser.userId;
      updates.reviewed_at = new Date();
      updates.rejection_reason = rejectionReason || "Declined by Bar Admin";
    } else if (action === "close") {
      updates.status = "closed";
      updates.is_pinned = false;
    } else if (action === "toggle_pin") {
      updates.is_pinned = !existing.is_pinned;
    } else if (action === "toggle_urgent") {
      updates.is_urgent = !existing.is_urgent;
    }

    await pgDb
      .update(pgSchema.community_posts)
      .set(updates)
      .where(eq(pgSchema.community_posts.id, postId));

    return NextResponse.json({
      success: true,
      message: `Community post updated (${action}).`,
    });
  } catch (err: any) {
    console.error("PATCH /api/superadmin/community error:", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to moderate post." },
      { status: 500 }
    );
  }
}
