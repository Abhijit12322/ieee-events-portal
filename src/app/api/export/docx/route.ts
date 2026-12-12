import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";
import { generateIeeeEventsDocx } from "@/lib/docx-generator";
import { EventImage } from "@/lib/types";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const year = searchParams.get("year");

    const where: Record<string, unknown> = {};
    if (year && year !== "all") {
      where.year = Number(year);
    }

    const events = await prisma.event.findMany({
      where,
      orderBy: [{ year: "asc" }, { slNo: "asc" }],
    });

    const buffer = await generateIeeeEventsDocx(
      events.map((e) => ({
        ...e,
        images: Array.isArray(e.images)
          ? (e.images as unknown as EventImage[])
          : [],
      })),
      {
        title: "IEEE Events Lists",
        subtitle:
          year && year !== "all" ? `Year ${year}` : undefined,
      }
    );

    const user = await getSessionUser();
    if (user) {
      await recordAuditLog({
        action: "EXPORT_DOCX",
        entityType: "SYSTEM",
        entityTitle: `Downloaded DOCX (${events.length} events)`,
        user,
        changes: { year: year || "all", count: events.length },
      });
    }

    const filename =
      year && year !== "all"
        ? `IEEE_Events_${year}.docx`
        : "IEEE_Events_Report.docx";

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (err) {
    console.error("GET /api/export/docx error:", err);
    return NextResponse.json(
      { error: "Failed to generate DOCX file." },
      { status: 500 }
    );
  }
}
