import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/lib/auth";
import { pgDb } from "@/db/pgClient";
import * as pgSchema from "@/db/pgSchema";
import { and, eq, inArray } from "drizzle-orm";
import { enrichCommunityPosts } from "@/lib/community";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return NextResponse.json(
        { success: false, error: "Authentication required to vote." },
        { status: 401 }
      );
    }

    const { id: postId } = await params;
    const body = await req.json().catch(() => ({}));
    const optionIds: string[] = Array.isArray(body.optionIds)
      ? body.optionIds.map(String)
      : body.optionId
      ? [String(body.optionId)]
      : [];

    if (optionIds.length === 0) {
      return NextResponse.json(
        { success: false, error: "Select at least one poll option." },
        { status: 400 }
      );
    }

    if (authUser.isDemo) {
      return NextResponse.json({
        success: true,
        isDemo: true,
        votedOptionIds: optionIds,
        message: "Demo vote recorded in preview.",
      });
    }

    const [post] = await pgDb
      .select()
      .from(pgSchema.community_posts)
      .where(eq(pgSchema.community_posts.id, postId))
      .limit(1);

    if (!post || post.post_type !== "poll" || post.status !== "approved") {
      return NextResponse.json(
        { success: false, error: "Poll not found or not active." },
        { status: 404 }
      );
    }

    if (post.expires_at && post.expires_at < new Date()) {
      return NextResponse.json(
        { success: false, error: "This poll has already closed." },
        { status: 400 }
      );
    }

    const chosenIds = post.allow_multi_select ? Array.from(new Set(optionIds)) : [optionIds[0]];

    const validOptions = await pgDb
      .select()
      .from(pgSchema.community_poll_options)
      .where(
        and(
          eq(pgSchema.community_poll_options.post_id, postId),
          inArray(pgSchema.community_poll_options.id, chosenIds)
        )
      );

    if (validOptions.length !== chosenIds.length) {
      return NextResponse.json(
        { success: false, error: "Invalid poll option selected." },
        { status: 400 }
      );
    }

    // One vote submission per advocate per poll
    const existingVotes = await pgDb
      .select()
      .from(pgSchema.community_poll_votes)
      .where(
        and(
          eq(pgSchema.community_poll_votes.post_id, postId),
          eq(pgSchema.community_poll_votes.user_id, authUser.userId)
        )
      );

    if (existingVotes.length > 0) {
      return NextResponse.json(
        { success: false, error: "You have already voted in this poll." },
        { status: 409 }
      );
    }

    await pgDb.insert(pgSchema.community_poll_votes).values(
      chosenIds.map((optionId) => ({
        post_id: postId,
        option_id: optionId,
        user_id: authUser.userId,
      }))
    );

    const [updated] = await enrichCommunityPosts([post], authUser.userId);

    return NextResponse.json({
      success: true,
      post: updated,
      message: "Your vote has been recorded.",
    });
  } catch (err: any) {
    console.error("POST /api/community/[id]/vote error:", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to submit vote." },
      { status: 500 }
    );
  }
}
