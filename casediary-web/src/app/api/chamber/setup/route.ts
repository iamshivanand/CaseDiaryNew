import { NextRequest, NextResponse } from "next/server";
import { getAuthUser, isSuperAdmin, signAuthToken } from "@/lib/auth";
import { pgDb } from "@/db/pgClient";
import * as schema from "@/db/pgSchema";
import { eq } from "drizzle-orm";

export async function POST(req: NextRequest) {
  try {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return NextResponse.json(
        { success: false, error: "Unauthorized. Authentication required." },
        { status: 401 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const {
      chamberName,
      planTier = "solo",
      billingCycle = "yearly",
    } = body;

    const [user] = await pgDb
      .select()
      .from(schema.users)
      .where(eq(schema.users.id, authUser.userId))
      .limit(1);

    if (!user) {
      return NextResponse.json(
        { success: false, error: "User profile not found." },
        { status: 404 }
      );
    }

    // Check if user already owns or is in a chamber
    const existingMembership = await pgDb
      .select({
        chamberId: schema.chambers.id,
        chamberName: schema.chambers.name,
      })
      .from(schema.chamber_members)
      .innerJoin(
        schema.chambers,
        eq(schema.chamber_members.chamber_id, schema.chambers.id)
      )
      .where(eq(schema.chamber_members.user_id, user.id))
      .limit(1);

    if (existingMembership.length > 0) {
      return NextResponse.json({
        success: true,
        message: "Chamber workspace is already active.",
        chamber: existingMembership[0],
      });
    }

    // Determine seat capacity and storage based on plan tier
    const tier = (planTier || "solo").toLowerCase();
    let maxSeats = 1;
    let storageMb = 5120; // 5 GB

    if (tier === "chamber_pro" || tier === "pro") {
      maxSeats = 5;
      storageMb = 15360; // 15 GB
    } else if (tier === "firm_enterprise" || tier === "enterprise") {
      maxSeats = 25;
      storageMb = 51200; // 50 GB
    }

    const finalChamberName = (chamberName || "").trim() || `${user.name}'s Law Chamber`;

    // 1. Create Chamber in PostgreSQL (remains pending_payment until Razorpay verifies)
    const [newChamber] = await pgDb
      .insert(schema.chambers)
      .values({
        name: finalChamberName,
        plan_tier: tier,
        plan_status: "pending_payment",
        max_seats: maxSeats,
        storage_limit_mb: storageMb,
        billing_cycle: billingCycle,
      })
      .returning();

    // 2. Add User as Senior Advocate & Managing Partner in chamber_members
    await pgDb.insert(schema.chamber_members).values({
      chamber_id: newChamber.id,
      user_id: user.id,
      name: user.name,
      role: "Senior Advocate",
      email: user.email,
      phone: user.phone,
      barCouncilNumber: user.barCouncilNumber,
      status: "Active",
    });

    // 3. Update User Role (preserve superadmin if already superadmin)
    const nextRole = isSuperAdmin(user.role) ? user.role : "senior_advocate";
    if (!isSuperAdmin(user.role)) {
      await pgDb
        .update(schema.users)
        .set({ role: nextRole })
        .where(eq(schema.users.id, user.id));
    }

    // 4. Issue new JWT token with Chamber ID
    const authToken = signAuthToken({
      userId: user.id,
      email: user.email || undefined,
      phone: user.phone || undefined,
      name: user.name,
      role: nextRole,
      chamberId: newChamber.id,
      planTier: newChamber.plan_tier,
    });

    const response = NextResponse.json({
      success: true,
      message: `Chamber "${newChamber.name}" created successfully on ${newChamber.plan_tier.toUpperCase()} plan.`,
      chamber: {
        id: newChamber.id,
        name: newChamber.name,
        role: "Senior Advocate",
        plan_tier: newChamber.plan_tier,
        max_seats: newChamber.max_seats,
        plan_status: newChamber.plan_status,
      },
      token: authToken,
    });

    response.cookies.set("advocase_token", authToken, {
      path: "/",
      maxAge: 2592000,
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
    });

    response.cookies.set("advocase_session", "true", {
      path: "/",
      maxAge: 2592000,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
    });

    return response;
  } catch (error: any) {
    console.error("Chamber Setup Error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to set up chamber workspace" },
      { status: 500 }
    );
  }
}
