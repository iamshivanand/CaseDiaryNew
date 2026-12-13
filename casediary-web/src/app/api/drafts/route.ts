import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/lib/auth";
import { pgDb } from "@/db/pgClient";
import * as pgSchema from "@/db/pgSchema";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { desc, eq, and, like, ilike, or } from "drizzle-orm";
import { encryptText, decryptText } from "@/lib/crypto";

function decryptDraft<T extends { html_content?: string | null; prosemirror_json?: string | null }>(draft: T): T {
  return {
    ...draft,
    html_content: draft.html_content ? decryptText(draft.html_content) : draft.html_content,
    prosemirror_json: draft.prosemirror_json ? decryptText(draft.prosemirror_json) : draft.prosemirror_json,
  };
}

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
    const id = searchParams.get("id");
    const caseId = searchParams.get("case_id");
    const isTemplate = searchParams.get("is_template");
    const search = searchParams.get("search");

    // 1. CLOUD POSTGRESQL (Authenticated Chamber)
    if (!authUser.isDemo && authUser.chamberId && authUser.chamberId !== "demo-chamber-id") {
      if (id) {
        const [draft] = await pgDb
          .select()
          .from(pgSchema.document_drafts)
          .where(
            and(
              eq(pgSchema.document_drafts.id, id),
              eq(pgSchema.document_drafts.chamber_id, authUser.chamberId)
            )
          )
          .limit(1);

        if (!draft) {
          return NextResponse.json({ success: false, error: "Draft not found" }, { status: 404 });
        }
        return NextResponse.json({ success: true, source: "cloud_postgres", draft: decryptDraft(draft) });
      }

      const conditions: any[] = [
        eq(pgSchema.document_drafts.chamber_id, authUser.chamberId),
      ];
      if (caseId) {
        conditions.push(eq(pgSchema.document_drafts.case_unique_id, String(caseId)));
      }
      if (isTemplate !== null) {
        conditions.push(
          eq(pgSchema.document_drafts.is_custom_template, isTemplate === "1" || isTemplate === "true")
        );
      }
      if (search && search.trim()) {
        const q = `%${search.trim()}%`;
        conditions.push(
          or(
            ilike(pgSchema.document_drafts.title, q),
            ilike(pgSchema.document_drafts.case_title, q),
            ilike(pgSchema.document_drafts.client_name, q),
            ilike(pgSchema.document_drafts.template_category, q)
          )
        );
      }

      const drafts = await pgDb
        .select()
        .from(pgSchema.document_drafts)
        .where(and(...conditions))
        .orderBy(desc(pgSchema.document_drafts.updated_at));

      return NextResponse.json({
        success: true,
        source: "cloud_postgres",
        drafts: drafts.map(decryptDraft),
        total: drafts.length,
      });
    }

    // 2. Demo Sandbox (SQLite)
    const activeChamberId = "demo-chamber-id";
    if (id) {
      const draft = db
        .select()
        .from(schema.DocumentDrafts)
        .where(
          and(
            eq(schema.DocumentDrafts.id, id),
            eq(schema.DocumentDrafts.chamber_id, activeChamberId)
          )
        )
        .get();

      if (!draft) {
        return NextResponse.json({ success: false, error: "Draft not found" }, { status: 404 });
      }
      return NextResponse.json({ success: true, source: "demo_sandbox", draft });
    }

    const conditions: any[] = [eq(schema.DocumentDrafts.chamber_id, activeChamberId)];
    if (caseId) conditions.push(eq(schema.DocumentDrafts.case_id, Number(caseId)));
    if (isTemplate !== null) conditions.push(eq(schema.DocumentDrafts.is_custom_template, Number(isTemplate)));
    if (search && search.trim()) {
      const q = `%${search.trim()}%`;
      conditions.push(
        or(
          like(schema.DocumentDrafts.title, q),
          like(schema.DocumentDrafts.case_title, q),
          like(schema.DocumentDrafts.client_name, q),
          like(schema.DocumentDrafts.template_category, q)
        )
      );
    }

    const drafts = db
      .select()
      .from(schema.DocumentDrafts)
      .where(and(...conditions))
      .orderBy(desc(schema.DocumentDrafts.updated_at))
      .all();

    return NextResponse.json({ success: true, source: "demo_sandbox", drafts, total: drafts.length });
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
    const id =
      body.id ||
      `draft-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`;

    // 1. CLOUD POSTGRESQL (Authenticated Chamber)
    if (!authUser.isDemo && authUser.chamberId && authUser.chamberId !== "demo-chamber-id") {
      const [existing] = await pgDb
        .select()
        .from(pgSchema.document_drafts)
        .where(
          and(
            eq(pgSchema.document_drafts.id, id),
            eq(pgSchema.document_drafts.chamber_id, authUser.chamberId)
          )
        )
        .limit(1);

      if (existing) {
        const encryptedHtml =
          body.html_content !== undefined
            ? encryptText(String(body.html_content))
            : existing.html_content;
        const encryptedProseMirror =
          body.prosemirror_json !== undefined
            ? body.prosemirror_json
              ? encryptText(String(body.prosemirror_json))
              : null
            : existing.prosemirror_json;

        const [updated] = await pgDb
          .update(pgSchema.document_drafts)
          .set({
            title: body.title ?? existing.title,
            html_content: encryptedHtml,
            prosemirror_json: encryptedProseMirror,
            template_type: body.template_type ?? existing.template_type,
            template_category: body.template_category ?? existing.template_category,
            case_unique_id: body.case_unique_id ?? existing.case_unique_id,
            case_title: body.case_title ?? existing.case_title,
            client_name: body.client_name ?? existing.client_name,
            case_number: body.case_number ?? existing.case_number,
            updated_at: new Date(),
          })
          .where(eq(pgSchema.document_drafts.id, id))
          .returning();

        return NextResponse.json({ success: true, draft: decryptDraft(updated), isNew: false });
      }

      const rawHtml = body.html_content || "<p>Start typing your legal petition here...</p>";
      const [created] = await pgDb
        .insert(pgSchema.document_drafts)
        .values({
          id,
          chamber_id: authUser.chamberId,
          user_id: authUser.userId,
          case_unique_id: body.case_unique_id || (body.case_id ? String(body.case_id) : null),
          case_title: body.case_title || null,
          client_name: body.client_name || null,
          case_number: body.case_number || null,
          title: body.title || "Untitled Draft",
          template_type: body.template_type || "custom",
          template_category: body.template_category || "general",
          html_content: encryptText(String(rawHtml)),
          prosemirror_json: body.prosemirror_json ? encryptText(String(body.prosemirror_json)) : null,
          is_custom_template: Boolean(body.is_custom_template),
        })
        .returning();

      return NextResponse.json({ success: true, draft: decryptDraft(created), isNew: true });
    }

    // 2. Demo Sandbox (SQLite)
    const effectiveChamberId = "demo-chamber-id";
    const existing = db
      .select()
      .from(schema.DocumentDrafts)
      .where(
        and(
          eq(schema.DocumentDrafts.id, id),
          eq(schema.DocumentDrafts.chamber_id, effectiveChamberId)
        )
      )
      .get();

    if (existing) {
      const updated = db
        .update(schema.DocumentDrafts)
        .set({
          title: body.title ?? existing.title,
          html_content: body.html_content ?? existing.html_content,
          template_type: body.template_type ?? existing.template_type,
          template_category: body.template_category ?? existing.template_category,
          updated_at: new Date().toISOString(),
        })
        .where(eq(schema.DocumentDrafts.id, id))
        .returning()
        .get();
      return NextResponse.json({ success: true, draft: updated, isNew: false });
    }

    const newDraft = db
      .insert(schema.DocumentDrafts)
      .values({
        id,
        chamber_id: effectiveChamberId,
        author_name: authUser.name || "Adv. Rajesh Sharma",
        author_role: authUser.role || "Senior Advocate",
        case_id: body.case_id ? Number(body.case_id) : null,
        case_title: body.case_title || null,
        client_name: body.client_name || null,
        case_number: body.case_number || null,
        title: body.title || "Untitled Draft",
        template_type: body.template_type || "custom",
        template_category: body.template_category || "general",
        template_description: body.template_description || null,
        html_content: body.html_content || "<p>Start typing your legal petition here...</p>",
        is_custom_template: body.is_custom_template ? 1 : 0,
      })
      .returning()
      .get();

    return NextResponse.json({ success: true, draft: newDraft, isNew: true });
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
    if (!id) {
      return NextResponse.json({ success: false, error: "Draft ID is required" }, { status: 400 });
    }

    if (!authUser.isDemo && authUser.chamberId && authUser.chamberId !== "demo-chamber-id") {
      const [deleted] = await pgDb
        .delete(pgSchema.document_drafts)
        .where(
          and(
            eq(pgSchema.document_drafts.id, id),
            eq(pgSchema.document_drafts.chamber_id, authUser.chamberId)
          )
        )
        .returning();

      if (!deleted) {
        return NextResponse.json(
          { success: false, error: "Draft not found or access restricted" },
          { status: 404 }
        );
      }
      return NextResponse.json({ success: true, message: "Draft deleted successfully", deleted });
    }

    const deleted = db
      .delete(schema.DocumentDrafts)
      .where(
        and(
          eq(schema.DocumentDrafts.id, id),
          eq(schema.DocumentDrafts.chamber_id, "demo-chamber-id")
        )
      )
      .returning()
      .get();

    if (!deleted) {
      return NextResponse.json(
        { success: false, error: "Draft not found or access restricted" },
        { status: 404 }
      );
    }
    return NextResponse.json({ success: true, message: "Draft deleted successfully", deleted });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
