import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/lib/auth";
import { pgDb } from "@/db/pgClient";
import * as schema from "@/db/pgSchema";
import { eq, and } from "drizzle-orm";

export async function GET(req: NextRequest) {
  try {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return NextResponse.json(
        { success: false, error: "Unauthorized. Authentication token required." },
        { status: 401 }
      );
    }

    // Demo accounts have no pending cloud requests
    if (authUser.isDemo) {
      return NextResponse.json({ success: true, requests: [] });
    }

    // Find if this user has any active pending request
    const requests = await pgDb
      .select({
        id: schema.chamber_join_requests.id,
        chamberId: schema.chamber_join_requests.chamber_id,
        chamberName: schema.chambers.name,
        seniorName: schema.users.name,
        seniorEmail: schema.users.email,
        appliedRole: schema.chamber_join_requests.applied_role,
        status: schema.chamber_join_requests.status,
        message: schema.chamber_join_requests.message,
        createdAt: schema.chamber_join_requests.created_at,
      })
      .from(schema.chamber_join_requests)
      .innerJoin(
        schema.chambers,
        eq(schema.chamber_join_requests.chamber_id, schema.chambers.id)
      )
      .innerJoin(
        schema.users,
        eq(schema.chamber_join_requests.senior_user_id, schema.users.id)
      )
      .where(
        and(
          eq(schema.chamber_join_requests.user_id, authUser.userId),
          eq(schema.chamber_join_requests.status, "pending")
        )
      )
      .limit(1);

    return NextResponse.json({
      success: true,
      pendingRequest: requests[0] || null,
    });
  } catch (error: any) {
    console.error("Error fetching join request:", error);
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return NextResponse.json(
        { success: false, error: "Unauthorized. Please sign in first." },
        { status: 401 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const {
      seniorEmail,
      appliedRole = "Associate Advocate",
      barCouncilNumber,
      phone,
      assignedCourts,
      message,
    } = body;

    const cleanEmail = (seniorEmail || "").toLowerCase().trim();
    if (!cleanEmail) {
      return NextResponse.json(
        { success: false, error: "Senior Advocate's email address is required." },
        { status: 400 }
      );
    }

    // 1. Locate the Senior Advocate by email
    const [seniorUser] = await pgDb
      .select()
      .from(schema.users)
      .where(eq(schema.users.email, cleanEmail))
      .limit(1);

    if (!seniorUser) {
      return NextResponse.json(
        {
          success: false,
          error: `No registered advocate found with email "${cleanEmail}". Please ask your Senior Advocate for their exact login email address.`,
        },
        { status: 404 }
      );
    }

    if (seniorUser.id === authUser.userId) {
      return NextResponse.json(
        { success: false, error: "You cannot request to join your own account." },
        { status: 400 }
      );
    }

    // 2. Find Senior's Chamber
    const memberships = await pgDb
      .select({
        chamberId: schema.chambers.id,
        chamberName: schema.chambers.name,
        planTier: schema.chambers.plan_tier,
        planStatus: schema.chambers.plan_status,
        maxSeats: schema.chambers.max_seats,
        role: schema.chamber_members.role,
      })
      .from(schema.chamber_members)
      .innerJoin(
        schema.chambers,
        eq(schema.chamber_members.chamber_id, schema.chambers.id)
      )
      .where(eq(schema.chamber_members.user_id, seniorUser.id))
      .limit(1);

    if (memberships.length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: `Adv. ${seniorUser.name} has not activated a digital chamber workspace yet.`,
        },
        { status: 400 }
      );
    }

    const targetChamber = memberships[0];

    if (targetChamber.planStatus !== "active") {
      return NextResponse.json(
        {
          success: false,
          error: `${targetChamber.chamberName} does not have an active paid subscription yet.`,
        },
        { status: 400 }
      );
    }

    if (targetChamber.maxSeats <= 1 || targetChamber.planTier === "solo") {
      return NextResponse.json(
        {
          success: false,
          error: `${targetChamber.chamberName} is on a 1-seat Solo plan and cannot add associates until upgraded.`,
        },
        { status: 400 }
      );
    }

    // 3. Check if user is already a member of this chamber
    const alreadyMember = await pgDb
      .select()
      .from(schema.chamber_members)
      .where(
        and(
          eq(schema.chamber_members.chamber_id, targetChamber.chamberId),
          eq(schema.chamber_members.user_id, authUser.userId)
        )
      )
      .limit(1);

    if (alreadyMember.length > 0) {
      return NextResponse.json(
        {
          success: false,
          error: `You are already an active member of ${targetChamber.chamberName}.`,
        },
        { status: 400 }
      );
    }

    // 4. Check for existing pending request
    const existingReq = await pgDb
      .select()
      .from(schema.chamber_join_requests)
      .where(
        and(
          eq(schema.chamber_join_requests.chamber_id, targetChamber.chamberId),
          eq(schema.chamber_join_requests.user_id, authUser.userId),
          eq(schema.chamber_join_requests.status, "pending")
        )
      )
      .limit(1);

    if (existingReq.length > 0) {
      return NextResponse.json(
        {
          success: false,
          error: `You already have a pending join request awaiting Adv. ${seniorUser.name}'s approval.`,
        },
        { status: 400 }
      );
    }

    // 5. Insert Join Request
    const [newRequest] = await pgDb
      .insert(schema.chamber_join_requests)
      .values({
        chamber_id: targetChamber.chamberId,
        user_id: authUser.userId,
        senior_user_id: seniorUser.id,
        applied_role: appliedRole,
        barCouncilNumber: barCouncilNumber?.trim() || null,
        phone: phone?.trim() || null,
        assigned_courts: assignedCourts?.trim() || null,
        message: message?.trim() || null,
        status: "pending",
      })
      .returning();

    return NextResponse.json({
      success: true,
      request: newRequest,
      message: `Your request to join "${targetChamber.chamberName}" has been submitted. Adv. ${seniorUser.name} can now review and admit you from their chamber dashboard.`,
    });
  } catch (error: any) {
    console.error("Error submitting join request:", error);
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return NextResponse.json(
        { success: false, error: "Unauthorized." },
        { status: 401 }
      );
    }

    // Withdraw pending request
    await pgDb
      .delete(schema.chamber_join_requests)
      .where(
        and(
          eq(schema.chamber_join_requests.user_id, authUser.userId),
          eq(schema.chamber_join_requests.status, "pending")
        )
      );

    return NextResponse.json({
      success: true,
      message: "Chamber join request withdrawn successfully.",
    });
  } catch (error: any) {
    console.error("Error withdrawing join request:", error);
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}
