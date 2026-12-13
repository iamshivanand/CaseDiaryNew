import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/lib/auth";
import path from "path";
import { uploadEncryptedFile, downloadDecryptedFile } from "@/lib/r2Storage";

const communityUploadDir = path.join(process.cwd(), "uploads", "community");
const ALLOWED_EXTENSIONS = new Set([".pdf", ".jpg", ".jpeg", ".png", ".webp"]);
const MAX_FILE_SIZE = 15 * 1024 * 1024; // 15 MB

export async function GET(req: NextRequest) {
  try {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }
    const { searchParams } = new URL(req.url);
    const file = searchParams.get("file");
    if (!file) {
      return NextResponse.json({ success: false, error: "file parameter required" }, { status: 400 });
    }
    const safeName = path.basename(file);
    const fullPath = path.join(communityUploadDir, safeName);
    const data = await downloadDecryptedFile({
      objectKey: `community/${safeName}`,
      localFallbackPath: fullPath,
    });
    if (!data) {
      return NextResponse.json({ success: false, error: "File not found" }, { status: 404 });
    }
    const ext = path.extname(safeName).toLowerCase();
    const contentTypeMap: Record<string, string> = {
      ".pdf": "application/pdf",
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".png": "image/png",
      ".webp": "image/webp",
    };
    return new NextResponse(new Uint8Array(data), {
      status: 200,
      headers: {
        "Content-Type": contentTypeMap[ext] || "application/octet-stream",
        "Content-Disposition": `inline; filename="${safeName}"`,
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to read file" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return NextResponse.json(
        { success: false, error: "Authentication required to upload proof." },
        { status: 401 }
      );
    }

    const formData = await req.formData();
    const file = (formData as unknown as { get: (key: string) => unknown }).get("file") as File | null;
    if (!file) {
      return NextResponse.json(
        { success: false, error: "No file uploaded." },
        { status: 400 }
      );
    }

    const ext = path.extname(file.name).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return NextResponse.json(
        { success: false, error: "Only PDF, JPG, PNG, and WEBP files are allowed." },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { success: false, error: "File exceeds 15 MB limit." },
        { status: 400 }
      );
    }

    const safeBase = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const filename = `community_${Date.now()}_${safeBase}`;
    const targetPath = path.join(communityUploadDir, filename);

    const buffer = Buffer.from(await file.arrayBuffer());
    await uploadEncryptedFile({
      objectKey: `community/${filename}`,
      buffer,
      contentType: file.type || "application/octet-stream",
      localFallbackPath: targetPath,
    });

    return NextResponse.json({
      success: true,
      attachmentName: file.name,
      attachmentUrl: `/api/community/upload?file=${encodeURIComponent(filename)}`,
    });
  } catch (err: any) {
    console.error("POST /api/community/upload error:", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to upload supporting document." },
      { status: 500 }
    );
  }
}
