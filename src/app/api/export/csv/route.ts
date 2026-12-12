import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

function csvEscape(val: unknown): string {
  const s = String(val ?? "");
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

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
      include: {
        updatedBy: { select: { name: true, email: true } },
      },
    });

    const header = [
      "SL",
      "Year",
      "IEEE Event List",
      "Date",
      "Duration",
      "Location",
      "Mode",
      "Organizer",
      "Speakers",
      "Last Updated By",
      "Last Updated At",
    ].join(",");

    const rows = events.map((e) =>
      [
        e.slNo,
        e.year,
        csvEscape(e.title),
        csvEscape(e.dateText),
        csvEscape(e.duration || ""),
        csvEscape(e.location || ""),
        csvEscape(e.mode),
        csvEscape(e.organizer),
        csvEscape(e.speakers || ""),
        csvEscape(e.updatedBy?.name || ""),
        csvEscape(e.updatedAt.toISOString()),
      ].join(",")
    );

    const csv = [header, ...rows].join("\n");

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="IEEE_Events_Summary.csv"',
      },
    });
  } catch (err) {
    console.error("GET /api/export/csv error:", err);
    return NextResponse.json(
      { error: "Failed to generate CSV file." },
      { status: 500 }
    );
  }
}
