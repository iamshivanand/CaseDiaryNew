import { NextRequest, NextResponse } from "next/server";
import { getAuthUser, isSuperAdmin } from "@/lib/auth";
import { pgDb } from "@/db/pgClient";
import * as schema from "@/db/pgSchema";
import { eq } from "drizzle-orm";

export async function GET(req: NextRequest) {
  try {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return NextResponse.json(
        { success: false, error: "Unauthorized. Missing or invalid token." },
        { status: 401 }
      );
    }

    // Handle Demo account gracefully without querying PostgreSQL UUIDs
    if (authUser.isDemo) {
      return NextResponse.json({
        success: true,
        user: {
          id: authUser.userId,
          name: authUser.name,
          email: authUser.email,
          phone: authUser.phone || "+91 9876543210",
          role: authUser.role,
          barCouncilNumber: "D/1248/2012",
          chamberAddress: "Chamber 402, Lawyers Chambers Block, Delhi High Court",
        },
        chamber: {
          id: "demo-chamber-id",
          name: "Rajesh Sharma Law Chambers",
          plan_tier: "chamber_pro",
          max_seats: 5,
          plan_status: "active",
          role: authUser.role,
        },
        memberships: [
          {
            role: authUser.role,
            chamberId: "demo-chamber-id",
            chamberName: "Rajesh Sharma Law Chambers",
            planTier: "chamber_pro",
            maxSeats: 5,
            planStatus: "active",
          },
        ],
      });
    }

    const [user] = await pgDb
      .select({
        id: schema.users.id,
        name: schema.users.name,
        email: schema.users.email,
        phone: schema.users.phone,
        role: schema.users.role,
        barCouncilNumber: schema.users.barCouncilNumber,
        chamberAddress: schema.users.chamberAddress,
      })
      .from(schema.users)
      .where(eq(schema.users.id, authUser.userId))
      .limit(1);

    if (!user) {
      return NextResponse.json(
        { success: false, error: "User not found" },
        { status: 404 }
      );
    }

    // Get Chamber details
    const memberships = await pgDb
      .select({
        role: schema.chamber_members.role,
        chamberId: schema.chambers.id,
        chamberName: schema.chambers.name,
        planTier: schema.chambers.plan_tier,
        maxSeats: schema.chambers.max_seats,
        planStatus: schema.chambers.plan_status,
        subscriptionExpiresAt: schema.chambers.subscription_expires_at,
      })
      .from(schema.chamber_members)
      .innerJoin(
        schema.chambers,
        eq(schema.chamber_members.chamber_id, schema.chambers.id)
      )
      .where(eq(schema.chamber_members.user_id, user.id))
      .limit(1);

    const chamber = memberships[0] || null;
    let effectivePlanStatus = chamber?.planStatus || null;

    if (
      chamber &&
      effectivePlanStatus === "active" &&
      chamber.subscriptionExpiresAt &&
      new Date(chamber.subscriptionExpiresAt) < new Date()
    ) {
      effectivePlanStatus = "expired";
      await pgDb
        .update(schema.chambers)
        .set({ plan_status: "expired", updated_at: new Date() })
        .where(eq(schema.chambers.id, chamber.chamberId));
    }

    return NextResponse.json({
      success: true,
      user,
      needsChamberSetup: !isSuperAdmin(user.role) && (!chamber || effectivePlanStatus !== "active"),
      chamber: chamber
        ? {
            id: chamber.chamberId,
            name: chamber.chamberName,
            role: chamber.role,
            plan_tier: chamber.planTier,
            max_seats: chamber.maxSeats,
            plan_status: effectivePlanStatus,
            subscription_expires_at: chamber.subscriptionExpiresAt,
          }
        : null,
    });
  } catch (error: any) {
    console.error("Auth Me Error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to fetch profile" },
      { status: 500 }
    );
  }
}
