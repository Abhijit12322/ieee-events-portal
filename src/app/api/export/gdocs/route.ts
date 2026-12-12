import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";
import { generateIeeeEventsDocx } from "@/lib/docx-generator";
import { EventImage } from "@/lib/types";

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json(
        { error: "Please sign in first." },
        { status: 401 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const accessToken = body.googleAccessToken as string | undefined;
    const year = body.year as string | undefined;

    if (!accessToken) {
      return NextResponse.json(
        {
          requiresGoogleAuth: true,
          configured: Boolean(
            process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
          ),
          message:
            "To push directly to Google Docs, connect your Google account or download the .docx file and open it in Google Docs.",
        },
        { status: 400 }
      );
    }

    const where: Record<string, unknown> = {};
    if (year && year !== "all") {
      where.year = Number(year);
    }

    const events = await prisma.event.findMany({
      where,
      orderBy: [{ year: "asc" }, { slNo: "asc" }],
    });

    const docxBuffer = await generateIeeeEventsDocx(
      events.map((e) => ({
        ...e,
        images: Array.isArray(e.images)
          ? (e.images as unknown as EventImage[])
          : [],
      }))
    );

    const title =
      year && year !== "all"
        ? `IEEE Dibrugarh University Events (${year})`
        : "IEEE Dibrugarh University Events Report";

    const boundary = "ieee_docx_boundary";
    const metadataPart = JSON.stringify({
      name: title,
      mimeType: "application/vnd.google-apps.document",
    });

    const preamble = Buffer.from(
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadataPart}\r\n--${boundary}\r\nContent-Type: application/vnd.openxmlformats-officedocument.wordprocessingml.document\r\n\r\n`,
      "utf-8"
    );
    const epilogue = Buffer.from(`\r\n--${boundary}--`, "utf-8");
    const multipartBody = Buffer.concat([preamble, docxBuffer, epilogue]);

    const driveRes = await fetch(
      "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": `multipart/related; boundary=${boundary}`,
        },
        body: multipartBody,
      }
    );

    const driveData = await driveRes.json();
    if (!driveRes.ok) {
      return NextResponse.json(
        { error: driveData.error?.message || "Google Drive upload failed." },
        { status: 500 }
      );
    }

    await recordAuditLog({
      action: "EXPORT_GDOCS",
      entityType: "SYSTEM",
      entityTitle: `Exported to Google Docs: ${title}`,
      user,
      changes: { googleDocId: driveData.id, count: events.length },
    });

    return NextResponse.json({
      ok: true,
      docId: driveData.id,
      url: driveData.webViewLink,
    });
  } catch (err) {
    console.error("POST /api/export/gdocs error:", err);
    return NextResponse.json(
      { error: "Failed to export directly to Google Docs." },
      { status: 500 }
    );
  }
}
