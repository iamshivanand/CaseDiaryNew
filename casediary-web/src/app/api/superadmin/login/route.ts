import { NextRequest, NextResponse } from "next/server";
import { pgDb } from "@/db/pgClient";
import * as schema from "@/db/pgSchema";
import { eq } from "drizzle-orm";
import { comparePassword, isSuperAdmin, signAuthToken } from "@/lib/auth";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const email = (body.email || "").trim().toLowerCase();
    const password = body.password || "";

    if (!email || !password) {
      return NextResponse.json(
        { success: false, error: "SuperAdmin email and password are required." },
        { status: 400 }
      );
    }

    const [user] = await pgDb
      .select()
      .from(schema.users)
      .where(eq(schema.users.email, email))
      .limit(1);

    if (!user || !user.password_hash) {
      return NextResponse.json(
        { success: false, error: "Invalid SuperAdmin credentials." },
        { status: 401 }
      );
    }

    const validPassword = await comparePassword(password, user.password_hash);
    if (!validPassword) {
      return NextResponse.json(
        { success: false, error: "Invalid SuperAdmin credentials." },
        { status: 401 }
      );
    }

    if (!isSuperAdmin(user.role)) {
      return NextResponse.json(
        { success: false, error: "Access denied. This account does not have SuperAdmin privileges." },
        { status: 403 }
      );
    }

    const token = signAuthToken({
      userId: user.id,
      email: user.email || undefined,
      phone: user.phone || undefined,
      name: user.name,
      role: user.role,
      chamberId: "",
      planTier: "firm_enterprise",
    });

    const res = NextResponse.json({
      success: true,
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });

    res.cookies.set("advocase_token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 7 * 24 * 60 * 60,
      path: "/",
    });

    return res;
  } catch (err: any) {
    console.error("POST /api/superadmin/login error:", err);
    return NextResponse.json(
      { success: false, error: err?.message || "SuperAdmin login failed." },
      { status: 500 }
    );
  }
}
