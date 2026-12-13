import { NextRequest, NextResponse } from "next/server";
import { pgDb } from "@/db/pgClient";
import * as schema from "@/db/pgSchema";
import { eq } from "drizzle-orm";
import { hashAuthToken, revokeTokenHash } from "@/lib/auth";

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get("authorization");
    const cookieToken = req.cookies.get("advocase_token")?.value;
    const token = authHeader?.replace("Bearer ", "") || cookieToken;

    if (token) {
      const sessionHash = hashAuthToken(token);
      revokeTokenHash(sessionHash);
      await pgDb
        .update(schema.chamber_active_sessions)
        .set({ is_active: false })
        .where(eq(schema.chamber_active_sessions.session_token_hash, sessionHash));
    }
  } catch (err) {
    console.warn("Logout session cleanup skipped:", err);
  }

  const response = NextResponse.json({
    success: true,
    message: "Chamber session closed and credentials purged successfully.",
  });

  // Explicitly invalidate authentication cookies
  response.cookies.set("advocase_token", "", {
    path: "/",
    maxAge: 0,
    expires: new Date(0),
    httpOnly: true,
    sameSite: "lax",
  });

  response.cookies.set("advocase_session", "", {
    path: "/",
    maxAge: 0,
    expires: new Date(0),
    sameSite: "lax",
  });

  return response;
}
