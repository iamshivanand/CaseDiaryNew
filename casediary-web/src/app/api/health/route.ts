import { NextResponse } from "next/server";
import { db } from "@/db";
import { sql as pgSql } from "@/db/pgClient";
import { sql } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET() {
  let sqliteStatus = "connected";
  let sqliteLatencyMs = 0;
  let pgStatus = "connected";
  let pgLatencyMs = 0;

  try {
    const queryStart = Date.now();
    db.run(sql`SELECT 1`);
    sqliteLatencyMs = Date.now() - queryStart;
  } catch (err: any) {
    sqliteStatus = `error: ${err.message}`;
  }

  try {
    const pgStart = Date.now();
    await pgSql`SELECT 1`;
    pgLatencyMs = Date.now() - pgStart;
  } catch (err: any) {
    pgStatus = `error: ${err.message}`;
  }

  const isHealthy = pgStatus === "connected" && sqliteStatus === "connected";
  const memoryUsage = process.memoryUsage();

  return NextResponse.json(
    {
      status: isHealthy ? "healthy" : "degraded",
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
      database: {
        status: pgStatus,
        latencyMs: pgLatencyMs,
        driver: "postgres",
        sqliteFallback: {
          status: sqliteStatus,
          latencyMs: sqliteLatencyMs,
          driver: "better-sqlite3 / WAL",
        },
      },
      memory: {
        rssMb: Math.round((memoryUsage.rss / 1024 / 1024) * 100) / 100,
        heapUsedMb: Math.round((memoryUsage.heapUsed / 1024 / 1024) * 100) / 100,
        heapTotalMb: Math.round((memoryUsage.heapTotal / 1024 / 1024) * 100) / 100,
      },
      loadBalancer: {
        target: "Hostinger VPS / PM2 Cluster",
        algorithm: "least_conn",
      },
    },
    {
      status: isHealthy ? 200 : 503,
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    }
  );
}
