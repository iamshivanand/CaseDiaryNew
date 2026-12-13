import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/lib/auth";
import { pgDb } from "@/db/pgClient";
import * as pgSchema from "@/db/pgSchema";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { eq, desc, and, sql } from "drizzle-orm";
import { getTodayDateString } from "@/lib/utils";
import crypto from "crypto";

export async function GET(request: NextRequest) {
  try {
    const authUser = getAuthUser(request);
    if (!authUser) {
      return NextResponse.json(
        { success: false, error: "Unauthorized. Authentication required." },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const date = searchParams.get("date") || getTodayDateString();
    const memberId = searchParams.get("member_id");

    // 1. CLOUD POSTGRESQL (Authenticated Chamber)
    if (!authUser.isDemo && authUser.chamberId && authUser.chamberId !== "demo-chamber-id") {
      const conditions: any[] = [
        eq(pgSchema.case_assignments.chamber_id, authUser.chamberId),
      ];
      if (date !== "all") {
        conditions.push(eq(pgSchema.case_assignments.duty_date, date));
      }
      if (memberId) {
        conditions.push(eq(pgSchema.case_assignments.member_id, memberId));
      }

      const assignments = await pgDb
        .select({
          id: pgSchema.case_assignments.id,
          uniqueId: pgSchema.case_assignments.uniqueId,
          case_unique_id: pgSchema.case_assignments.case_unique_id,
          member_id: pgSchema.case_assignments.member_id,
          duty_date: pgSchema.case_assignments.duty_date,
          duty_type: pgSchema.case_assignments.duty_type,
          status: pgSchema.case_assignments.status,
          notes: pgSchema.case_assignments.notes,
          created_at: pgSchema.case_assignments.created_at,
          case_id: pgSchema.cases.id,
          caseTitle: pgSchema.cases.CaseTitle,
          caseNumber: pgSchema.cases.case_number,
          cnrNumber: pgSchema.cases.CNRNumber,
          courtName: pgSchema.cases.court_name,
          judgeName: pgSchema.cases.JudgeName,
          caseStage: pgSchema.cases.case_stage,
          clientName: pgSchema.cases.ClientName,
          clientPhone: pgSchema.cases.ClientContactNumber,
          priority: pgSchema.cases.Priority,
          memberName: pgSchema.chamber_members.name,
          memberRole: pgSchema.chamber_members.role,
          memberPhone: pgSchema.chamber_members.phone,
          memberBarNo: pgSchema.chamber_members.barCouncilNumber,
        })
        .from(pgSchema.case_assignments)
        .leftJoin(
          pgSchema.cases,
          eq(pgSchema.case_assignments.case_unique_id, pgSchema.cases.uniqueId)
        )
        .leftJoin(
          pgSchema.chamber_members,
          eq(pgSchema.case_assignments.member_id, pgSchema.chamber_members.id)
        )
        .where(and(...conditions))
        .orderBy(desc(pgSchema.case_assignments.id));

      return NextResponse.json({
        success: true,
        source: "cloud_postgres",
        date,
        count: assignments.length,
        assignments,
      });
    }

    // 2. Demo Sandbox (SQLite)
    const conditions: any[] = [];
    if (date !== "all") conditions.push(eq(schema.CaseAssignments.duty_date, date));
    if (memberId) conditions.push(eq(schema.CaseAssignments.member_id, Number(memberId)));
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const rawAssignments = db
      .select({
        id: schema.CaseAssignments.id,
        case_id: schema.CaseAssignments.case_id,
        member_id: schema.CaseAssignments.member_id,
        duty_date: schema.CaseAssignments.duty_date,
        duty_type: schema.CaseAssignments.duty_type,
        status: schema.CaseAssignments.status,
        notes: schema.CaseAssignments.notes,
        created_at: schema.CaseAssignments.created_at,
        caseTitle: schema.Cases.CaseTitle,
        caseNumber: schema.Cases.case_number,
        cnrNumber: schema.Cases.CNRNumber,
        courtName: schema.Cases.court_name,
        judgeName: schema.Cases.JudgeName,
        caseStage: schema.Cases.case_stage,
        clientName: schema.Cases.ClientName,
        clientPhone: schema.Cases.ClientContactNumber,
        priority: schema.Cases.Priority,
        memberName: schema.ChamberMembers.name,
        memberRole: schema.ChamberMembers.role,
        memberPhone: schema.ChamberMembers.phone,
        memberBarNo: schema.ChamberMembers.barCouncilNumber,
      })
      .from(schema.CaseAssignments)
      .leftJoin(schema.Cases, eq(schema.CaseAssignments.case_id, schema.Cases.id))
      .leftJoin(schema.ChamberMembers, eq(schema.CaseAssignments.member_id, schema.ChamberMembers.id))
      .where(whereClause)
      .orderBy(desc(schema.CaseAssignments.id))
      .all();

    return NextResponse.json({
      success: true,
      source: "demo_sandbox",
      date,
      count: rawAssignments.length,
      assignments: rawAssignments,
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const authUser = getAuthUser(request);
    if (!authUser) {
      return NextResponse.json(
        { success: false, error: "Unauthorized. Authentication required." },
        { status: 401 }
      );
    }

    const body = await request.json();
    if (!body.case_id || !body.member_id) {
      return NextResponse.json(
        { success: false, error: "case_id and member_id are required" },
        { status: 400 }
      );
    }

    const duty_date = body.duty_date || getTodayDateString();
    const duty_type = body.duty_type || "Pass-Over Request";
    const notes = body.notes || "";

    // 1. CLOUD POSTGRESQL (Authenticated Chamber)
    if (!authUser.isDemo && authUser.chamberId && authUser.chamberId !== "demo-chamber-id") {
      const [targetCase] = await pgDb
        .select()
        .from(pgSchema.cases)
        .where(
          and(
            eq(pgSchema.cases.id, Number(body.case_id)),
            eq(pgSchema.cases.chamber_id, authUser.chamberId)
          )
        )
        .limit(1);

      if (!targetCase) {
        return NextResponse.json(
          { success: false, error: "Case not found in your chamber." },
          { status: 404 }
        );
      }

      const [member] = await pgDb
        .select()
        .from(pgSchema.chamber_members)
        .where(
          and(
            eq(pgSchema.chamber_members.id, String(body.member_id)),
            eq(pgSchema.chamber_members.chamber_id, authUser.chamberId)
          )
        )
        .limit(1);

      if (!member) {
        return NextResponse.json(
          { success: false, error: "Member not found in your chamber." },
          { status: 404 }
        );
      }

      const [newAssignment] = await pgDb
        .insert(pgSchema.case_assignments)
        .values({
          uniqueId: `DUTY-${crypto.randomUUID()}`,
          chamber_id: authUser.chamberId,
          case_unique_id: targetCase.uniqueId,
          member_id: member.id,
          duty_date,
          duty_type,
          status: "Pending",
          notes,
        })
        .returning();

      if (member.user_id) {
        await pgDb
          .update(pgSchema.cases)
          .set({ assigned_member_id: member.user_id, updated_at: new Date() })
          .where(eq(pgSchema.cases.id, targetCase.id));
      }

      return NextResponse.json({
        success: true,
        assignment: newAssignment,
        message: "Duty assigned successfully to chamber member",
      });
    }

    // 2. Demo Sandbox
    const newAssignment = db
      .insert(schema.CaseAssignments)
      .values({
        case_id: Number(body.case_id),
        member_id: Number(body.member_id),
        duty_date,
        duty_type,
        status: "Pending",
        notes,
      })
      .returning()
      .get();

    db.update(schema.Cases)
      .set({ assigned_member_id: Number(body.member_id) })
      .where(eq(schema.Cases.id, Number(body.case_id)))
      .run();

    return NextResponse.json({
      success: true,
      assignment: newAssignment,
      message: "Duty assigned successfully to chamber member",
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const authUser = getAuthUser(request);
    if (!authUser) {
      return NextResponse.json(
        { success: false, error: "Unauthorized. Authentication required." },
        { status: 401 }
      );
    }

    const body = await request.json();
    const assignmentId = Number(body.id);
    if (!Number.isInteger(assignmentId) || assignmentId <= 0) {
      return NextResponse.json(
        { success: false, error: "Valid assignment id is required" },
        { status: 400 }
      );
    }

    if (!authUser.isDemo && authUser.chamberId && authUser.chamberId !== "demo-chamber-id") {
      const [existing] = await pgDb
        .select()
        .from(pgSchema.case_assignments)
        .where(
          and(
            eq(pgSchema.case_assignments.id, assignmentId),
            eq(pgSchema.case_assignments.chamber_id, authUser.chamberId)
          )
        )
        .limit(1);

      if (!existing) {
        return NextResponse.json({ success: false, error: "Assignment not found" }, { status: 404 });
      }

      const [updated] = await pgDb
        .update(pgSchema.case_assignments)
        .set({
          status: body.status !== undefined ? body.status : existing.status,
          notes: body.notes !== undefined ? body.notes : existing.notes,
          duty_type: body.duty_type !== undefined ? body.duty_type : existing.duty_type,
          updated_at: new Date(),
        })
        .where(eq(pgSchema.case_assignments.id, assignmentId))
        .returning();

      return NextResponse.json({ success: true, assignment: updated, message: "Duty status updated" });
    }

    const existing = db
      .select()
      .from(schema.CaseAssignments)
      .where(eq(schema.CaseAssignments.id, assignmentId))
      .get();

    if (!existing) {
      return NextResponse.json({ success: false, error: "Assignment not found" }, { status: 404 });
    }

    const updated = db
      .update(schema.CaseAssignments)
      .set({
        status: body.status !== undefined ? body.status : existing.status,
        notes: body.notes !== undefined ? body.notes : existing.notes,
        duty_type: body.duty_type !== undefined ? body.duty_type : existing.duty_type,
        updated_at: sql`(STRFTIME('%Y-%m-%d %H:%M:%f', 'NOW'))`,
      })
      .where(eq(schema.CaseAssignments.id, assignmentId))
      .returning()
      .get();

    return NextResponse.json({ success: true, assignment: updated, message: "Duty status updated" });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const authUser = getAuthUser(request);
    if (!authUser) {
      return NextResponse.json(
        { success: false, error: "Unauthorized. Authentication required." },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    const assignmentId = Number(id);
    if (!id || !Number.isInteger(assignmentId) || assignmentId <= 0) {
      return NextResponse.json({ success: false, error: "Valid assignment id is required" }, { status: 400 });
    }

    if (!authUser.isDemo && authUser.chamberId && authUser.chamberId !== "demo-chamber-id") {
      await pgDb
        .delete(pgSchema.case_assignments)
        .where(
          and(
            eq(pgSchema.case_assignments.id, assignmentId),
            eq(pgSchema.case_assignments.chamber_id, authUser.chamberId)
          )
        );
      return NextResponse.json({ success: true, message: "Duty assignment removed" });
    }

    db.delete(schema.CaseAssignments).where(eq(schema.CaseAssignments.id, assignmentId)).run();
    return NextResponse.json({ success: true, message: "Duty assignment removed" });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
