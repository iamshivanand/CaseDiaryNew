import { NextRequest, NextResponse } from "next/server";
import { getAuthUser, isSeniorAdvocate } from "@/lib/auth";
import { pgDb } from "@/db/pgClient";
import * as schema from "@/db/pgSchema";
import { eq, and } from "drizzle-orm";

interface Params {
  params: Promise<{ id: string }>;
}

export async function POST(req: NextRequest, { params }: Params) {
  try {
    const authUser = getAuthUser(req);
    if (!authUser || !authUser.chamberId || authUser.chamberId === "demo-chamber-id" || authUser.isDemo) {
      return NextResponse.json(
        { success: false, error: "Unauthorized. Active paid chamber session required." },
        { status: 401 }
      );
    }

    if (!isSeniorAdvocate(authUser)) {
      return NextResponse.json(
        { success: false, error: "Permission Denied: Only Senior Advocates can decline chamber requests." },
        { status: 403 }
      );
    }

    const { id } = await params;

    const [updated] = await pgDb
      .update(schema.chamber_join_requests)
      .set({
        status: "declined",
        updated_at: new Date(),
      })
      .where(
        and(
          eq(schema.chamber_join_requests.id, id),
          eq(schema.chamber_join_requests.chamber_id, authUser.chamberId),
          eq(schema.chamber_join_requests.status, "pending")
        )
      )
      .returning();

    if (!updated) {
      return NextResponse.json(
        { success: false, error: "Pending request not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Chamber join request declined.",
    });
  } catch (error: any) {
    console.error("Error declining join request:", error);
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}
