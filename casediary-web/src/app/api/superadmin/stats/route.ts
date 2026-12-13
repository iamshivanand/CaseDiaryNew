import { NextRequest, NextResponse } from "next/server";
import { requireSuperAdmin } from "@/lib/auth";
import { getLivePlans } from "@/lib/plansServer";
import { pgDb } from "@/db/pgClient";
import * as schema from "@/db/pgSchema";
import { sql, desc, eq } from "drizzle-orm";

export async function GET(req: NextRequest) {
  try {
    const authUser = requireSuperAdmin(req);
    if (!authUser) {
      return NextResponse.json(
        { success: false, error: "Access denied. Platform SuperAdmin privileges required." },
        { status: 403 }
      );
    }

    // 1. Total counts
    const [userCountResult] = await pgDb.select({ count: sql<number>`count(*)` }).from(schema.users);
    const [chamberCountResult] = await pgDb.select({ count: sql<number>`count(*)` }).from(schema.chambers);
    const [caseCountResult] = await pgDb
      .select({ count: sql<number>`count(*)` })
      .from(schema.cases)
      .where(eq(schema.cases.is_deleted, false));

    // 2. Plan Tier Breakdown
    const planTierCounts = await pgDb
      .select({
        planTier: schema.chambers.plan_tier,
        status: schema.chambers.plan_status,
        count: sql<number>`count(*)`,
      })
      .from(schema.chambers)
      .groupBy(schema.chambers.plan_tier, schema.chambers.plan_status);

    let soloCount = 0;
    let proCount = 0;
    let enterpriseCount = 0;
    let activeCount = 0;
    let trialCount = 0;
    let activeSoloCount = 0;
    let activeProCount = 0;
    let activeEnterpriseCount = 0;

    for (const row of planTierCounts) {
      const c = Number(row.count) || 0;
      if (row.planTier === "chamber_pro") proCount += c;
      else if (row.planTier === "firm_enterprise") enterpriseCount += c;
      else soloCount += c;

      if (row.status === "active") {
        activeCount += c;
        if (row.planTier === "chamber_pro") activeProCount += c;
        else if (row.planTier === "firm_enterprise") activeEnterpriseCount += c;
        else activeSoloCount += c;
      } else if (row.status === "trial") {
        trialCount += c;
      }
    }

    // 3. Payment & Revenue Metrics
    const [paymentAgg] = await pgDb
      .select({
        totalRevenuePaise: sql<number>`coalesce(sum(${schema.chamber_payments.amount}), 0)`,
        paidOrdersCount: sql<number>`count(*)`,
      })
      .from(schema.chamber_payments)
      .where(eq(schema.chamber_payments.status, "paid"));

    const totalRevenueInr = Math.round((Number(paymentAgg?.totalRevenuePaise) || 0) / 100);
    const paidCount = Number(paymentAgg?.paidOrdersCount) || 0;

    // Calculate approximate MRR & ARR strictly from active paid chambers using live DB plans
    const livePlans = await getLivePlans();
    const soloArr = activeSoloCount * livePlans.solo.yearlyAmount;
    const proArr = activeProCount * livePlans.chamber_pro.yearlyAmount;
    const entArr = activeEnterpriseCount * livePlans.firm_enterprise.yearlyAmount;
    const estArr = soloArr + proArr + entArr;
    const estMrr = Math.round(estArr / 12);

    // 4. Active Sessions Radar
    const [sessionCountResult] = await pgDb
      .select({ count: sql<number>`count(*)` })
      .from(schema.chamber_active_sessions)
      .where(eq(schema.chamber_active_sessions.is_active, true));

    const activeSessionsList = await pgDb
      .select({
        id: schema.chamber_active_sessions.id,
        deviceName: schema.chamber_active_sessions.device_name,
        ipAddress: schema.chamber_active_sessions.ip_address,
        isActive: schema.chamber_active_sessions.is_active,
        lastHeartbeatAt: schema.chamber_active_sessions.last_heartbeat_at,
        chamberName: schema.chambers.name,
        userName: schema.users.name,
        userEmail: schema.users.email,
      })
      .from(schema.chamber_active_sessions)
      .leftJoin(schema.chambers, eq(schema.chamber_active_sessions.chamber_id, schema.chambers.id))
      .leftJoin(schema.users, eq(schema.chamber_active_sessions.user_id, schema.users.id))
      .orderBy(desc(schema.chamber_active_sessions.last_heartbeat_at))
      .limit(20);

    // 5. Recent 8 Payments
    const recentPayments = await pgDb
      .select({
        id: schema.chamber_payments.id,
        orderId: schema.chamber_payments.razorpay_order_id,
        paymentId: schema.chamber_payments.razorpay_payment_id,
        amount: schema.chamber_payments.amount,
        planTier: schema.chamber_payments.plan_tier,
        status: schema.chamber_payments.status,
        createdAt: schema.chamber_payments.created_at,
        chamberName: schema.chambers.name,
        userName: schema.users.name,
        userEmail: schema.users.email,
      })
      .from(schema.chamber_payments)
      .leftJoin(schema.chambers, eq(schema.chamber_payments.chamber_id, schema.chambers.id))
      .leftJoin(schema.users, eq(schema.chamber_payments.user_id, schema.users.id))
      .orderBy(desc(schema.chamber_payments.created_at))
      .limit(8);

    // 6. Recent 8 Users
    const recentUsers = await pgDb
      .select({
        id: schema.users.id,
        name: schema.users.name,
        email: schema.users.email,
        phone: schema.users.phone,
        role: schema.users.role,
        barCouncilNumber: schema.users.barCouncilNumber,
        isVerified: schema.users.is_verified,
        createdAt: schema.users.created_at,
      })
      .from(schema.users)
      .orderBy(desc(schema.users.created_at))
      .limit(8);

    return NextResponse.json({
      success: true,
      stats: {
        totalUsers: Number(userCountResult?.count) || 0,
        totalChambers: Number(chamberCountResult?.count) || 0,
        totalCases: Number(caseCountResult?.count) || 0,
        activeSessions: Number(sessionCountResult?.count) || 0,
        plans: {
          solo: soloCount,
          pro: proCount,
          enterprise: enterpriseCount,
          active: activeCount,
          trial: trialCount,
        },
        financials: {
          totalRevenueInr,
          paidCount,
          mrr: estMrr,
          arr: estArr,
        },
      },
      recentPayments: recentPayments.map((p) => ({
        ...p,
        amountInr: Math.round(p.amount / 100),
      })),
      recentUsers,
      activeSessions: activeSessionsList,
    });
  } catch (err: any) {
    console.error("SuperAdmin Stats API Error:", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to load superadmin statistics" },
      { status: 500 }
    );
  }
}
