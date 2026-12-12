import { NextRequest, NextResponse } from "next/server";
import { requireSuperAdmin } from "@/lib/auth";
import { pgDb } from "@/db/pgClient";
import * as schema from "@/db/pgSchema";
import { desc, eq, sql } from "drizzle-orm";

export async function GET(req: NextRequest) {
  try {
    const authUser = requireSuperAdmin(req);
    if (!authUser) {
      return NextResponse.json(
        { success: false, error: "Access denied. Platform SuperAdmin privileges required." },
        { status: 403 }
      );
    }

    // 1. Get all chambers
    const chambersList = await pgDb
      .select({
        id: schema.chambers.id,
        name: schema.chambers.name,
        planTier: schema.chambers.plan_tier,
        planStatus: schema.chambers.plan_status,
        maxSeats: schema.chambers.max_seats,
        storageLimitMb: schema.chambers.storage_limit_mb,
        billingCycle: schema.chambers.billing_cycle,
        trialEndsAt: schema.chambers.trial_ends_at,
        subscriptionExpiresAt: schema.chambers.subscription_expires_at,
        createdAt: schema.chambers.created_at,
      })
      .from(schema.chambers)
      .orderBy(desc(schema.chambers.created_at));

    // 2. Count members per chamber
    const memberCounts = await pgDb
      .select({
        chamberId: schema.chamber_members.chamber_id,
        count: sql<number>`count(*)`,
      })
      .from(schema.chamber_members)
      .groupBy(schema.chamber_members.chamber_id);

    const countMap = new Map<string, number>();
    for (const row of memberCounts) {
      countMap.set(row.chamberId, Number(row.count) || 0);
    }

    // 3. Find owner/senior advocate for each chamber
    const seniorMembers = await pgDb
      .select({
        chamberId: schema.chamber_members.chamber_id,
        userName: schema.users.name,
        userEmail: schema.users.email,
        userPhone: schema.users.phone,
      })
      .from(schema.chamber_members)
      .leftJoin(schema.users, eq(schema.chamber_members.user_id, schema.users.id))
      .where(eq(schema.chamber_members.role, "Senior Advocate"));

    const ownerMap = new Map<string, { name: string; email: string | null; phone: string | null }>();
    for (const s of seniorMembers) {
      if (!ownerMap.has(s.chamberId) && s.userName) {
        ownerMap.set(s.chamberId, {
          name: s.userName,
          email: s.userEmail,
          phone: s.userPhone,
        });
      }
    }

    const enhancedChambers = chambersList.map((ch) => ({
      ...ch,
      usedSeats: countMap.get(ch.id) || 1,
      owner: ownerMap.get(ch.id) || null,
    }));

    return NextResponse.json({
      success: true,
      chambers: enhancedChambers,
    });
  } catch (err: any) {
    console.error("SuperAdmin Chambers GET Error:", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to fetch chambers" },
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

    const body = await req.json();
    const { chamberId, planTier, planStatus, maxSeats, storageLimitMb, extendDays } = body;

    if (!chamberId) {
      return NextResponse.json(
        { success: false, error: "chamberId is required." },
        { status: 400 }
      );
    }

    const updatePayload: Partial<typeof schema.chambers.$inferInsert> = {
      updated_at: new Date(),
    };

    if (planTier) updatePayload.plan_tier = planTier;
    if (planStatus) updatePayload.plan_status = planStatus;
    if (typeof maxSeats === "number") updatePayload.max_seats = maxSeats;
    if (typeof storageLimitMb === "number") updatePayload.storage_limit_mb = storageLimitMb;

    if (typeof extendDays === "number" && extendDays > 0) {
      const now = new Date();
      const expires = new Date(now.getTime() + extendDays * 24 * 60 * 60 * 1000);
      updatePayload.subscription_expires_at = expires;
      updatePayload.plan_status = "active";
    }

    const [updatedChamber] = await pgDb
      .update(schema.chambers)
      .set(updatePayload)
      .where(eq(schema.chambers.id, chamberId))
      .returning();

    return NextResponse.json({
      success: true,
      chamber: updatedChamber,
      message: `Chamber '${updatedChamber.name}' updated with ${updatedChamber.plan_tier.toUpperCase()} plan!`,
    });
  } catch (err: any) {
    console.error("SuperAdmin Chambers PATCH Error:", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to update chamber plan." },
      { status: 500 }
    );
  }
}
