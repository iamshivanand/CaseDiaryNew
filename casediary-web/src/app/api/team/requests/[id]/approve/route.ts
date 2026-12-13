import { NextRequest, NextResponse } from "next/server";
import { getAuthUser, isSeniorAdvocate } from "@/lib/auth";
import { pgDb } from "@/db/pgClient";
import * as schema from "@/db/pgSchema";
import { eq, and, sql } from "drizzle-orm";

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
        { success: false, error: "Permission Denied: Only Senior Advocates can approve chamber requests." },
        { status: 403 }
      );
    }

    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const { role, assigned_courts } = body;

    // 1. Fetch Request
    const [joinRequest] = await pgDb
      .select({
        id: schema.chamber_join_requests.id,
        chamber_id: schema.chamber_join_requests.chamber_id,
        user_id: schema.chamber_join_requests.user_id,
        applied_role: schema.chamber_join_requests.applied_role,
        barCouncilNumber: schema.chamber_join_requests.barCouncilNumber,
        phone: schema.chamber_join_requests.phone,
        assigned_courts: schema.chamber_join_requests.assigned_courts,
        status: schema.chamber_join_requests.status,
        applicantName: schema.users.name,
        applicantEmail: schema.users.email,
      })
      .from(schema.chamber_join_requests)
      .innerJoin(
        schema.users,
        eq(schema.chamber_join_requests.user_id, schema.users.id)
      )
      .where(
        and(
          eq(schema.chamber_join_requests.id, id),
          eq(schema.chamber_join_requests.chamber_id, authUser.chamberId),
          eq(schema.chamber_join_requests.status, "pending")
        )
      )
      .limit(1);

    if (!joinRequest) {
      return NextResponse.json(
        { success: false, error: "Pending join request not found." },
        { status: 404 }
      );
    }

    // 2. Check Chamber Seat Limits
    const [chamber] = await pgDb
      .select()
      .from(schema.chambers)
      .where(eq(schema.chambers.id, authUser.chamberId))
      .limit(1);

    if (!chamber || chamber.plan_status !== "active") {
      return NextResponse.json(
        {
          success: false,
          error: "Your chamber subscription is not active. Please complete payment before approving associates.",
          isPlanLimit: true,
        },
        { status: 403 }
      );
    }

    const [{ count: uniqueMemberCount }] = await pgDb
      .select({ count: sql<number>`count(distinct ${schema.chamber_members.user_id})` })
      .from(schema.chamber_members)
      .where(
        and(
          eq(schema.chamber_members.chamber_id, authUser.chamberId),
          eq(schema.chamber_members.status, "Active")
        )
      );

    if (Number(uniqueMemberCount || 0) >= chamber.max_seats) {
      return NextResponse.json(
        {
          success: false,
          error: `Chamber seat limit reached (${chamber.max_seats} seats on ${chamber.plan_tier.toUpperCase()} plan). Upgrade your chamber plan to approve more associates.`,
          isPlanLimit: true,
        },
        { status: 403 }
      );
    }

    // 3. Prevent duplicate membership
    const alreadyMember = await pgDb
      .select()
      .from(schema.chamber_members)
      .where(
        and(
          eq(schema.chamber_members.chamber_id, authUser.chamberId),
          eq(schema.chamber_members.user_id, joinRequest.user_id)
        )
      )
      .limit(1);

    const finalRole = (role || joinRequest.applied_role || "Associate Advocate").trim();
    const finalCourts = (assigned_courts !== undefined ? assigned_courts : joinRequest.assigned_courts) || "";

    if (alreadyMember.length === 0) {
      // 4. Insert into chamber_members
      await pgDb.insert(schema.chamber_members).values({
        chamber_id: authUser.chamberId,
        user_id: joinRequest.user_id,
        name: joinRequest.applicantName,
        email: joinRequest.applicantEmail,
        phone: joinRequest.phone || null,
        barCouncilNumber: joinRequest.barCouncilNumber || null,
        role: finalRole,
        assigned_courts: finalCourts,
        status: "Active",
      });
    }

    // 5. Update user role in users table if needed (cannot be senior_advocate)
    const userRole = finalRole === "Court Clerk / Munshi" ? "clerk" : "junior_advocate";
    await pgDb
      .update(schema.users)
      .set({
        role: userRole,
        barCouncilNumber: joinRequest.barCouncilNumber || undefined,
        updated_at: new Date(),
      })
      .where(eq(schema.users.id, joinRequest.user_id));

    // 6. Mark join request as approved
    await pgDb
      .update(schema.chamber_join_requests)
      .set({
        status: "approved",
        updated_at: new Date(),
      })
      .where(eq(schema.chamber_join_requests.id, id));

    return NextResponse.json({
      success: true,
      message: `Advocate ${joinRequest.applicantName} has been admitted to your chamber as "${finalRole}".`,
    });
  } catch (error: any) {
    console.error("Error approving join request:", error);
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}
