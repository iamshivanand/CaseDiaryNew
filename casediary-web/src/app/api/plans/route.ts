import { NextResponse } from "next/server";
import { getLivePlans } from "@/lib/plansServer";
import { PLAY_STORE_URL } from "@/lib/plans";

export const dynamic = "force-dynamic";

export async function GET() {
  const plans = await getLivePlans();
  return NextResponse.json({
    success: true,
    plans,
    playStoreUrl: PLAY_STORE_URL,
  });
}
