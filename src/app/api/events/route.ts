import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const year = searchParams.get("year");
    const mode = searchParams.get("mode");
    const q = searchParams.get("q")?.trim();

    const where: Record<string, unknown> = {};
    if (year && year !== "all") {
      where.year = Number(year);
    }
    if (mode && mode !== "all") {
      where.mode = mode;
    }
    if (q) {
      where.OR = [
        { title: { contains: q, mode: "insensitive" } },
        { location: { contains: q, mode: "insensitive" } },
        { speakers: { contains: q, mode: "insensitive" } },
        { organizer: { contains: q, mode: "insensitive" } },
      ];
    }

    const events = await prisma.event.findMany({
      where,
      orderBy: [{ year: "asc" }, { slNo: "asc" }],
      include: {
        createdBy: { select: { id: true, name: true, email: true } },
        updatedBy: { select: { id: true, name: true, email: true } },
      },
    });

    return NextResponse.json({ events });
  } catch (err) {
    console.error("GET /api/events error:", err);
    return NextResponse.json(
      { error: "Failed to fetch events." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json(
        { error: "Authentication required to create events." },
        { status: 401 }
      );
    }
    if (user.role === "VIEWER") {
      return NextResponse.json(
        { error: "Viewers cannot create events." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const title = String(body.title || "").trim();
    const year = Number(body.year) || new Date().getFullYear();
    const dateText = String(body.dateText || "").trim();

    if (!title || !dateText) {
      return NextResponse.json(
        { error: "Event title and date are required." },
        { status: 400 }
      );
    }

    let slNo = Number(body.slNo);
    if (!slNo || Number.isNaN(slNo)) {
      const maxEvent = await prisma.event.findFirst({
        orderBy: { slNo: "desc" },
        select: { slNo: true },
      });
      slNo = (maxEvent?.slNo ?? 0) + 1;
    }

    const event = await prisma.event.create({
      data: {
        slNo,
        title,
        year,
        dateText,
        eventDate: body.eventDate ? new Date(body.eventDate) : null,
        duration: body.duration ? String(body.duration).trim() : null,
        location: body.location ? String(body.location).trim() : null,
        mode: String(body.mode || "Offline"),
        organizer: String(body.organizer || "IEEE DU SB"),
        speakers: body.speakers ? String(body.speakers).trim() : null,
        descriptionHtml: String(body.descriptionHtml || ""),
        images: Array.isArray(body.images) ? body.images : [],
        createdById: user.id,
        updatedById: user.id,
      },
      include: {
        createdBy: { select: { id: true, name: true, email: true } },
        updatedBy: { select: { id: true, name: true, email: true } },
      },
    });

    await recordAuditLog({
      action: "CREATE",
      entityType: "EVENT",
      entityId: event.id,
      entityTitle: event.title,
      user,
      changes: {
        slNo: event.slNo,
        year: event.year,
        dateText: event.dateText,
        mode: event.mode,
      },
    });

    return NextResponse.json({ event }, { status: 201 });
  } catch (err) {
    console.error("POST /api/events error:", err);
    return NextResponse.json(
      { error: "Failed to create event." },
      { status: 500 }
    );
  }
}
