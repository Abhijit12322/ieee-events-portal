import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { INITIAL_IEEE_EVENTS } from "@/lib/seed-data";
import { recordAuditLog } from "@/lib/audit";

export async function POST() {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json(
        { error: "Please sign in to import the initial IEEE events." },
        { status: 401 }
      );
    }

    const existingCount = await prisma.event.count();
    if (existingCount > 0) {
      return NextResponse.json(
        {
          error: `Database already contains ${existingCount} events.`,
        },
        { status: 400 }
      );
    }

    for (const item of INITIAL_IEEE_EVENTS) {
      await prisma.event.create({
        data: {
          ...item,
          images: [],
          createdById: user.id,
          updatedById: user.id,
        },
      });
    }

    await recordAuditLog({
      action: "SEED",
      entityType: "SYSTEM",
      entityTitle: `Imported ${INITIAL_IEEE_EVENTS.length} IEEE Events (2023-2026)`,
      user,
      changes: { count: INITIAL_IEEE_EVENTS.length },
    });

    return NextResponse.json({
      ok: true,
      imported: INITIAL_IEEE_EVENTS.length,
    });
  } catch (err) {
    console.error("POST /api/events/seed error:", err);
    return NextResponse.json(
      { error: "Failed to import initial events." },
      { status: 500 }
    );
  }
}
