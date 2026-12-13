import { NextRequest, NextResponse } from "next/server";
import { getAuthUser, isSuperAdmin } from "@/lib/auth";
import { pgDb } from "@/db/pgClient";
import * as pgSchema from "@/db/pgSchema";
import { and, desc, eq, gt, ilike, isNull, or } from "drizzle-orm";
import { enrichCommunityPosts } from "@/lib/community";
import { generateQRCodeDataUrl } from "@/lib/qrcode";

export async function GET(req: NextRequest) {
  try {
    const authUser = getAuthUser(req);
    const { searchParams } = new URL(req.url);
    const typeFilter = searchParams.get("type"); // "monetary_aid" | "notice" | "poll"
    const pinnedOnly = searchParams.get("pinned") === "true";
    const mineOnly = searchParams.get("mine") === "true";
    const search = searchParams.get("search")?.trim();

    const now = new Date();
    const conditions: any[] = [];

    if (mineOnly) {
      if (!authUser) {
        return NextResponse.json(
          { success: false, error: "Authentication required." },
          { status: 401 }
        );
      }
      if (authUser.isDemo) {
        return NextResponse.json({
          success: true,
          source: "demo_sandbox",
          posts: [],
        });
      }
      conditions.push(eq(pgSchema.community_posts.author_user_id, authUser.userId));
    } else {
      conditions.push(eq(pgSchema.community_posts.status, "approved"));
      conditions.push(
        or(
          isNull(pgSchema.community_posts.expires_at),
          gt(pgSchema.community_posts.expires_at, now)
        )
      );
    }

    if (typeFilter && ["monetary_aid", "notice", "poll"].includes(typeFilter)) {
      conditions.push(eq(pgSchema.community_posts.post_type, typeFilter));
    }

    if (pinnedOnly) {
      conditions.push(
        or(
          eq(pgSchema.community_posts.is_pinned, true),
          eq(pgSchema.community_posts.is_urgent, true)
        )
      );
    }

    if (search) {
      const pattern = `%${search}%`;
      conditions.push(
        or(
          ilike(pgSchema.community_posts.title, pattern),
          ilike(pgSchema.community_posts.description, pattern),
          ilike(pgSchema.community_posts.category, pattern)
        )
      );
    }

    const rows = await pgDb
      .select()
      .from(pgSchema.community_posts)
      .where(and(...conditions))
      .orderBy(
        desc(pgSchema.community_posts.is_pinned),
        desc(pgSchema.community_posts.is_urgent),
        desc(pgSchema.community_posts.created_at)
      )
      .limit(50);

    const posts = await enrichCommunityPosts(rows, authUser?.userId);

    return NextResponse.json({
      success: true,
      source: "cloud_postgres",
      posts,
    });
  } catch (err: any) {
    console.error("GET /api/community error:", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to load community feed." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return NextResponse.json(
        { success: false, error: "Authentication required to submit a community post." },
        { status: 401 }
      );
    }

    if (authUser.isDemo) {
      return NextResponse.json({
        success: true,
        isDemo: true,
        message: "Demo mode: submission previewed (not persisted).",
      });
    }

    const body = await req.json().catch(() => ({}));
    const {
      postType = "notice",
      category = "Bar Notice",
      title,
      description,
      targetAmountInr,
      upiId,
      attachmentUrl,
      attachmentName,
      allowMultiSelect = false,
      expiresAt,
      pollOptions = [],
      publishImmediately = false,
      isPinned = false,
      isUrgent = false,
    } = body;

    if (!title?.trim() || !description?.trim()) {
      return NextResponse.json(
        { success: false, error: "Title and description are required." },
        { status: 400 }
      );
    }

    if (!["monetary_aid", "notice", "poll"].includes(postType)) {
      return NextResponse.json(
        { success: false, error: "Invalid postType." },
        { status: 400 }
      );
    }

    if (postType === "monetary_aid" && (!targetAmountInr || Number(targetAmountInr) <= 0)) {
      return NextResponse.json(
        { success: false, error: "Valid targetAmountInr is required for monetary aid requests." },
        { status: 400 }
      );
    }

    if (postType === "poll" && (!Array.isArray(pollOptions) || pollOptions.filter((o: string) => o?.trim()).length < 2)) {
      return NextResponse.json(
        { success: false, error: "Polls require at least 2 options." },
        { status: 400 }
      );
    }

    const canDirectPublish = isSuperAdmin(authUser) && Boolean(publishImmediately);
    const initialStatus = canDirectPublish ? "approved" : "pending";

    let upiQrUrl: string | null = null;
    if (upiId && typeof upiId === "string" && upiId.trim()) {
      const upiUri = `upi://pay?pa=${encodeURIComponent(upiId.trim())}&pn=${encodeURIComponent(authUser.name)}&cu=INR`;
      upiQrUrl = await generateQRCodeDataUrl(upiUri);
    }

    const [created] = await pgDb
      .insert(pgSchema.community_posts)
      .values({
        author_user_id: authUser.userId,
        chamber_id:
          authUser.chamberId && authUser.chamberId !== "demo-chamber-id"
            ? authUser.chamberId
            : null,
        post_type: postType,
        category: String(category).trim(),
        title: String(title).trim(),
        description: String(description).trim(),
        status: initialStatus,
        is_pinned: canDirectPublish ? Boolean(isPinned) : false,
        is_urgent: canDirectPublish ? Boolean(isUrgent) : false,
        target_amount_inr: postType === "monetary_aid" ? Math.round(Number(targetAmountInr)) : null,
        raised_amount_inr: 0,
        upi_id: upiId ? String(upiId).trim() : null,
        upi_qr_url: upiQrUrl,
        attachment_url: attachmentUrl || null,
        attachment_name: attachmentName || null,
        allow_multi_select: postType === "poll" ? Boolean(allowMultiSelect) : false,
        expires_at: expiresAt ? new Date(expiresAt) : null,
        reviewed_by: canDirectPublish ? authUser.userId : null,
        reviewed_at: canDirectPublish ? new Date() : null,
      })
      .returning();

    if (postType === "poll" && Array.isArray(pollOptions)) {
      const cleanOptions = pollOptions
        .map((label: string) => String(label || "").trim())
        .filter(Boolean)
        .slice(0, 10);

      if (cleanOptions.length >= 2) {
        await pgDb.insert(pgSchema.community_poll_options).values(
          cleanOptions.map((label, idx) => ({
            post_id: created.id,
            label,
            sort_order: idx,
          }))
        );
      }
    }

    return NextResponse.json({
      success: true,
      post: created,
      message: canDirectPublish
        ? "Published directly to the Community Noticeboard."
        : "Submitted! Your request will float to all advocates once approved by Admin.",
    });
  } catch (err: any) {
    console.error("POST /api/community error:", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to submit community post." },
      { status: 500 }
    );
  }
}
