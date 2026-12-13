import { NextRequest, NextResponse } from "next/server";
import { getAuthUser, isSeniorAdvocate } from "@/lib/auth";
import { pgDb } from "@/db/pgClient";
import * as schema from "@/db/pgSchema";
import { eq, and, desc } from "drizzle-orm";

export async function GET(req: NextRequest) {
  try {
    const authUser = getAuthUser(req);
    if (!authUser || !authUser.chamberId) {
      return NextResponse.json(
        { success: false, error: "Unauthorized. Authentication token required." },
        { status: 401 }
      );
    }

    if (authUser.chamberId === "demo-chamber-id" || authUser.isDemo) {
      return NextResponse.json({ success: true, requests: [] });
    }

    if (!isSeniorAdvocate(authUser)) {
      return NextResponse.json(
        { success: false, error: "Permission Denied: Only Senior Advocates can view chamber join requests." },
        { status: 403 }
      );
    }

    const pendingRequests = await pgDb
      .select({
        id: schema.chamber_join_requests.id,
        user_id: schema.chamber_join_requests.user_id,
        applied_role: schema.chamber_join_requests.applied_role,
        barCouncilNumber: schema.chamber_join_requests.barCouncilNumber,
        phone: schema.chamber_join_requests.phone,
        assigned_courts: schema.chamber_join_requests.assigned_courts,
        message: schema.chamber_join_requests.message,
        status: schema.chamber_join_requests.status,
        created_at: schema.chamber_join_requests.created_at,
        applicantName: schema.users.name,
        applicantEmail: schema.users.email,
        applicantAvatar: schema.users.avatar_url,
      })
      .from(schema.chamber_join_requests)
      .innerJoin(
        schema.users,
        eq(schema.chamber_join_requests.user_id, schema.users.id)
      )
      .where(
        and(
          eq(schema.chamber_join_requests.chamber_id, authUser.chamberId),
          eq(schema.chamber_join_requests.status, "pending")
        )
      )
      .orderBy(desc(schema.chamber_join_requests.created_at));

    return NextResponse.json({
      success: true,
      requests: pendingRequests,
    });
  } catch (error: any) {
    console.error("Error fetching team requests:", error);
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}
