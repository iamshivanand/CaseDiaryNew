import { NextRequest, NextResponse } from "next/server";
import { requireSuperAdmin } from "@/lib/auth";
import { pgDb } from "@/db/pgClient";
import * as schema from "@/db/pgSchema";
import { desc, eq, ilike, or } from "drizzle-orm";

export async function GET(req: NextRequest) {
  try {
    const authUser = requireSuperAdmin(req);
    if (!authUser) {
      return NextResponse.json(
        { success: false, error: "Access denied. Platform SuperAdmin privileges required." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const search = searchParams.get("search")?.trim();
    const roleFilter = searchParams.get("role")?.trim();

    // Query all users joined with their chamber memberships and chamber details
    const allUsers = await pgDb
      .select({
        id: schema.users.id,
        name: schema.users.name,
        email: schema.users.email,
        phone: schema.users.phone,
        role: schema.users.role,
        barCouncilNumber: schema.users.barCouncilNumber,
        chamberAddress: schema.users.chamberAddress,
        isVerified: schema.users.is_verified,
        createdAt: schema.users.created_at,
        chamberId: schema.chamber_members.chamber_id,
        chamberName: schema.chambers.name,
        planTier: schema.chambers.plan_tier,
        planStatus: schema.chambers.plan_status,
      })
      .from(schema.users)
      .leftJoin(schema.chamber_members, eq(schema.users.id, schema.chamber_members.user_id))
      .leftJoin(schema.chambers, eq(schema.chamber_members.chamber_id, schema.chambers.id))
      .orderBy(desc(schema.users.created_at));

    // Client-side / in-memory search filtering for safety and flexibility
    let filtered = allUsers;
    if (search) {
      const q = search.toLowerCase();
      filtered = filtered.filter(
        (u) =>
          u.name?.toLowerCase().includes(q) ||
          u.email?.toLowerCase().includes(q) ||
          u.phone?.toLowerCase().includes(q) ||
          u.barCouncilNumber?.toLowerCase().includes(q) ||
          u.chamberName?.toLowerCase().includes(q)
      );
    }

    if (roleFilter && roleFilter !== "all") {
      filtered = filtered.filter((u) => u.role === roleFilter);
    }

    return NextResponse.json({
      success: true,
      users: filtered,
      total: filtered.length,
    });
  } catch (err: any) {
    console.error("SuperAdmin Users GET Error:", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to fetch users" },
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
    const { userId, role, isVerified } = body;

    if (!userId) {
      return NextResponse.json(
        { success: false, error: "userId is required for updates." },
        { status: 400 }
      );
    }

    const updatePayload: Partial<typeof schema.users.$inferInsert> = {
      updated_at: new Date(),
    };

    if (typeof role === "string") {
      const allowedRoles = new Set(["senior_advocate", "junior_advocate", "clerk", "superadmin", "admin"]);
      if (!allowedRoles.has(role)) {
        return NextResponse.json(
          { success: false, error: "Invalid role specified." },
          { status: 400 }
        );
      }
      updatePayload.role = role;
    }
    if (typeof isVerified === "boolean") {
      updatePayload.is_verified = isVerified;
    }

    const [updatedUser] = await pgDb
      .update(schema.users)
      .set(updatePayload)
      .where(eq(schema.users.id, userId))
      .returning({
        id: schema.users.id,
        name: schema.users.name,
        email: schema.users.email,
        phone: schema.users.phone,
        role: schema.users.role,
        barCouncilNumber: schema.users.barCouncilNumber,
        chamberAddress: schema.users.chamberAddress,
        isVerified: schema.users.is_verified,
        updatedAt: schema.users.updated_at,
      });

    if (!updatedUser) {
      return NextResponse.json(
        { success: false, error: "User not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      user: updatedUser,
      message: `User ${updatedUser.name} updated successfully!`,
    });
  } catch (err: any) {
    console.error("SuperAdmin Users PATCH Error:", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to update user." },
      { status: 500 }
    );
  }
}
