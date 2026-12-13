import { NextRequest, NextResponse } from "next/server";
import { requireSuperAdmin } from "@/lib/auth";
import { pgDb } from "@/db/pgClient";
import * as pgSchema from "@/db/pgSchema";
import { eq } from "drizzle-orm";
import { getLivePlans } from "@/lib/plansServer";
import { PlanTierId } from "@/lib/plans";

export async function GET(req: NextRequest) {
  const authUser = requireSuperAdmin(req);
  if (!authUser) {
    return NextResponse.json(
      { success: false, error: "Access denied. Platform SuperAdmin privileges required." },
      { status: 403 }
    );
  }
  const plans = await getLivePlans();
  return NextResponse.json({ success: true, plans });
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

    const body = await req.json().catch(() => ({}));
    const { id, name, maxSeats, monthlyAmount, yearlyAmount } = body as {
      id: PlanTierId;
      name?: string;
      maxSeats?: number;
      monthlyAmount?: number;
      yearlyAmount?: number;
    };

    if (!id || !["solo", "chamber_pro", "firm_enterprise"].includes(id)) {
      return NextResponse.json(
        { success: false, error: "Valid plan id (solo, chamber_pro, firm_enterprise) is required." },
        { status: 400 }
      );
    }

    // Ensure table is seeded
    await getLivePlans();

    const updates: Partial<typeof pgSchema.subscription_plans.$inferInsert> = {
      updated_at: new Date(),
    };
    if (name && name.trim()) updates.name = name.trim();
    if (typeof maxSeats === "number" && maxSeats >= 1) updates.max_seats = Math.round(maxSeats);
    if (typeof monthlyAmount === "number" && monthlyAmount >= 0) {
      updates.monthly_amount = Math.round(monthlyAmount);
    }
    if (typeof yearlyAmount === "number" && yearlyAmount >= 0) {
      updates.yearly_amount = Math.round(yearlyAmount);
    }

    await pgDb
      .update(pgSchema.subscription_plans)
      .set(updates)
      .where(eq(pgSchema.subscription_plans.id, id));

    const plans = await getLivePlans();
    return NextResponse.json({
      success: true,
      message: `Updated ${plans[id].name} pricing in database.`,
      plans,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to update plan pricing." },
      { status: 500 }
    );
  }
}
