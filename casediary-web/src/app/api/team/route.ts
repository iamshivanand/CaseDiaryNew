import { NextRequest, NextResponse } from "next/server";
import { getAuthUser, isSeniorAdvocate } from "@/lib/auth";
import { pgDb } from "@/db/pgClient";
import * as pgSchema from "@/db/pgSchema";
import { eq, and, sql as drizzleSql } from "drizzle-orm";
import { db as sqliteDb } from "@/db";
import * as sqliteSchema from "@/db/schema";
import { getTodayDateString } from "@/lib/utils";

export async function GET(req: NextRequest) {
  try {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return NextResponse.json(
        { success: false, error: "Unauthorized. Authentication required." },
        { status: 401 }
      );
    }
    const todayStr = getTodayDateString();

    // 1. CLOUD POSTGRES (Authenticated Chamber)
    if (authUser && authUser.chamberId && authUser.chamberId !== "demo-chamber-id") {
      const members = await pgDb
        .select()
        .from(pgSchema.chamber_members)
        .where(eq(pgSchema.chamber_members.chamber_id, authUser.chamberId));

      const [chamber] = await pgDb
        .select()
        .from(pgSchema.chambers)
        .where(eq(pgSchema.chambers.id, authUser.chamberId))
        .limit(1);

      return NextResponse.json({
        success: true,
        source: "cloud_postgres",
        members,
        chamberPlan: chamber
          ? {
              tier: chamber.plan_tier,
              status: chamber.plan_status,
              maxSeats: chamber.max_seats,
              usedSeats: new Set(members.map((m) => m.user_id)).size,
              storageMb: chamber.storage_limit_mb,
            }
          : null,
      });
    }

    // 2. LOCAL SQLITE FALLBACK
    const members = sqliteDb.select().from(sqliteSchema.ChamberMembers).all();
    const enrichedMembers = members.map((m) => {
      const activeCasesCount =
        sqliteDb
          .select({ count: drizzleSql<number>`count(*)` })
          .from(sqliteSchema.Cases)
          .where(eq(sqliteSchema.Cases.assigned_member_id, m.id))
          .get()?.count || 0;

      const todayDutiesCount =
        sqliteDb
          .select({ count: drizzleSql<number>`count(*)` })
          .from(sqliteSchema.CaseAssignments)
          .where(
            drizzleSql`${sqliteSchema.CaseAssignments.member_id} = ${m.id} AND ${sqliteSchema.CaseAssignments.duty_date} = ${todayStr}`
          )
          .get()?.count || 0;

      return {
        ...m,
        activeCasesCount,
        todayDutiesCount,
      };
    });

    return NextResponse.json({
      success: true,
      source: "local_sqlite",
      members: enrichedMembers,
      chamberPlan: {
        tier: "chamber_pro",
        maxSeats: 5,
        usedSeats: members.length,
      },
    });
  } catch (error: any) {
    console.error("Error fetching team members:", error);
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const authUser = getAuthUser(request);
    const body = await request.json();

    if (!authUser) {
      return NextResponse.json(
        { success: false, error: "Unauthorized. Authentication token required." },
        { status: 401 }
      );
    }

    if (!isSeniorAdvocate(authUser)) {
      return NextResponse.json(
        {
          success: false,
          error: "Permission Denied: Only Senior Advocates / Chamber Heads have permission to add or invite members to the chamber roster.",
        },
        { status: 403 }
      );
    }

    if (!body.name) {
      return NextResponse.json(
        { success: false, error: "Member name is required" },
        { status: 400 }
      );
    }

    // 1. CLOUD POSTGRES (Enforce Chamber Plan Limits & Link to schema.users)
    if (authUser && authUser.chamberId && authUser.chamberId !== "demo-chamber-id") {
      const [chamber] = await pgDb
        .select()
        .from(pgSchema.chambers)
        .where(eq(pgSchema.chambers.id, authUser.chamberId))
        .limit(1);

      if (!chamber || chamber.plan_status !== "active") {
        return NextResponse.json(
          {
            success: false,
            error: "Your chamber subscription is not active. Please complete payment before adding associates.",
            isPlanLimit: true,
          },
          { status: 403 }
        );
      }

      const [{ count: activeMemberCount }] = await pgDb
        .select({ count: drizzleSql<number>`count(distinct ${pgSchema.chamber_members.user_id})` })
        .from(pgSchema.chamber_members)
        .where(
          and(
            eq(pgSchema.chamber_members.chamber_id, authUser.chamberId),
            eq(pgSchema.chamber_members.status, "Active")
          )
        );

      if (Number(activeMemberCount || 0) >= chamber.max_seats) {
        return NextResponse.json(
          {
            success: false,
            error: `Chamber seat limit reached (${chamber.max_seats} seats on ${chamber.plan_tier.toUpperCase()} plan). Upgrade to Chamber Pro for up to 5 seats or Firm Enterprise for 25 seats.`,
            isPlanLimit: true,
          },
          { status: 403 }
        );
      }

      const rawEmail = (body.email || "").toLowerCase().trim();
      if (!rawEmail) {
        return NextResponse.json(
          { success: false, error: "Associate email address is required to add them to your chamber." },
          { status: 400 }
        );
      }

      // Find or create the user record for this junior advocate / team member
      let targetUserId: string;
      const existingUsers = await pgDb
        .select()
        .from(pgSchema.users)
        .where(eq(pgSchema.users.email, rawEmail))
        .limit(1);

      if (existingUsers.length > 0) {
        targetUserId = existingUsers[0].id;
      } else {
        // Auto-provision user account for the invited junior
        const juniorRole = body.role === "Court Clerk / Munshi" ? "clerk" : "junior_advocate";
        const [createdUser] = await pgDb
          .insert(pgSchema.users)
          .values({
            name: body.name.trim(),
            email: rawEmail,
            phone: body.phone?.trim() || null,
            barCouncilNumber: body.barCouncilNumber?.trim() || null,
            role: juniorRole,
            is_verified: true,
          })
          .returning();
        targetUserId = createdUser.id;
      }

      // Check if already in this chamber
      const alreadyMember = await pgDb
        .select()
        .from(pgSchema.chamber_members)
        .where(
          and(
            eq(pgSchema.chamber_members.chamber_id, authUser.chamberId),
            eq(pgSchema.chamber_members.user_id, targetUserId)
          )
        )
        .limit(1);

      if (alreadyMember.length > 0) {
        return NextResponse.json(
          { success: false, error: "This associate is already a member of your chamber roster." },
          { status: 400 }
        );
      }

      // Insert into chamber_members
      const [newMember] = await pgDb
        .insert(pgSchema.chamber_members)
        .values({
          chamber_id: authUser.chamberId,
          user_id: targetUserId,
          name: body.name.trim(),
          role: body.role || "Junior Advocate",
          barCouncilNumber: body.barCouncilNumber?.trim() || null,
          phone: body.phone?.trim() || null,
          email: rawEmail,
          assigned_courts: body.assigned_courts || "",
          status: body.status || "Active",
        })
        .returning();

      return NextResponse.json({
        success: true,
        source: "cloud_postgres",
        member: newMember,
        message: `Associate ${newMember.name} (${rawEmail}) added successfully to your chamber roster.`,
      });
    }

    // 2. LOCAL SQLITE FALLBACK
    const newMember = sqliteDb
      .insert(sqliteSchema.ChamberMembers)
      .values({
        user_id: 1,
        name: body.name,
        role: body.role || "Junior Advocate",
        barCouncilNumber: body.barCouncilNumber || null,
        phone: body.phone || null,
        email: body.email || null,
        assigned_courts: body.assigned_courts || "",
        status: body.status || "Active",
      })
      .returning()
      .get();

    return NextResponse.json({
      success: true,
      source: "local_sqlite",
      member: newMember,
      message: "Chamber member added successfully",
    });
  } catch (error: any) {
    console.error("Error creating team member:", error);
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}
