import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import {
  deleteFromCloudinary,
  isCloudinaryConfigured,
  uploadToCloudinary,
} from "@/lib/cloudinary";

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json(
        { error: "Authentication required to upload images." },
        { status: 401 }
      );
    }
    if (user.role === "VIEWER") {
      return NextResponse.json(
        { error: "Viewers cannot upload images." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const dataUrl = String(body.dataUrl || "");
    if (!dataUrl.startsWith("data:image/")) {
      return NextResponse.json(
        { error: "Valid image data is required." },
        { status: 400 }
      );
    }

    if (!isCloudinaryConfigured()) {
      return NextResponse.json({
        url: dataUrl,
        storage: "inline",
      });
    }

    const uploaded = await uploadToCloudinary(dataUrl, "ieee-events");
    return NextResponse.json({
      url: uploaded.url,
      publicId: uploaded.publicId,
      storage: "cloudinary",
    });
  } catch (err) {
    console.error("POST /api/upload error:", err);
    const message =
      err instanceof Error ? err.message : "Failed to upload image.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user || user.role === "VIEWER") {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const publicId = String(body.publicId || "").trim();
    if (publicId && isCloudinaryConfigured()) {
      await deleteFromCloudinary(publicId);
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/upload error:", err);
    return NextResponse.json(
      { error: "Failed to delete image." },
      { status: 500 }
    );
  }
}
