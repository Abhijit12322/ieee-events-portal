import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { computeEventDiff, recordAuditLog } from "@/lib/audit";
import { deleteFromCloudinary } from "@/lib/cloudinary";
import { EventImage } from "@/lib/types";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const event = await prisma.event.findUnique({
      where: { id },
      include: {
        createdBy: { select: { id: true, name: true, email: true } },
        updatedBy: { select: { id: true, name: true, email: true } },
        auditLogs: {
          orderBy: { createdAt: "desc" },
          take: 50,
        },
      },
    });

    if (!event) {
      return NextResponse.json({ error: "Event not found." }, { status: 404 });
    }

    return NextResponse.json({ event });
  } catch (err) {
    console.error("GET /api/events/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to load event." },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json(
        { error: "Authentication required to update events." },
        { status: 401 }
      );
    }
    if (user.role === "VIEWER") {
      return NextResponse.json(
        { error: "Viewers cannot edit events." },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const existing = await prisma.event.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Event not found." }, { status: 404 });
    }

    const body = await req.json();
    const updateData = {
      slNo: body.slNo !== undefined ? Number(body.slNo) : existing.slNo,
      title: body.title !== undefined ? String(body.title).trim() : existing.title,
      year: body.year !== undefined ? Number(body.year) : existing.year,
      dateText:
        body.dateText !== undefined
          ? String(body.dateText).trim()
          : existing.dateText,
      duration:
        body.duration !== undefined
          ? body.duration
            ? String(body.duration).trim()
            : null
          : existing.duration,
      location:
        body.location !== undefined
          ? body.location
            ? String(body.location).trim()
            : null
          : existing.location,
      mode: body.mode !== undefined ? String(body.mode) : existing.mode,
      organizer:
        body.organizer !== undefined
          ? String(body.organizer)
          : existing.organizer,
      speakers:
        body.speakers !== undefined
          ? body.speakers
            ? String(body.speakers).trim()
            : null
          : existing.speakers,
      descriptionHtml:
        body.descriptionHtml !== undefined
          ? String(body.descriptionHtml)
          : existing.descriptionHtml,
      images:
        body.images !== undefined && Array.isArray(body.images)
          ? body.images
          : existing.images,
      updatedById: user.id,
    };

    const diff = computeEventDiff(
      existing as unknown as Record<string, unknown>,
      updateData as unknown as Record<string, unknown>
    );

    const updated = await prisma.event.update({
      where: { id },
      data: updateData,
      include: {
        createdBy: { select: { id: true, name: true, email: true } },
        updatedBy: { select: { id: true, name: true, email: true } },
      },
    });

    // Clean up any Cloudinary images removed during this edit
    if (Array.isArray(existing.images) && Array.isArray(updateData.images)) {
      const prevImgs = existing.images as unknown as EventImage[];
      const nextIds = new Set(
        (updateData.images as unknown as EventImage[]).map((img) => img.id)
      );
      for (const prevImg of prevImgs) {
        if (prevImg.publicId && !nextIds.has(prevImg.id)) {
          await deleteFromCloudinary(prevImg.publicId);
        }
      }
    }

    await recordAuditLog({
      action: "UPDATE",
      entityType: "EVENT",
      entityId: updated.id,
      entityTitle: updated.title,
      user,
      changes: diff,
    });

    return NextResponse.json({ event: updated });
  } catch (err) {
    console.error("PATCH /api/events/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to update event." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json(
        { error: "Authentication required to delete events." },
        { status: 401 }
      );
    }
    if (user.role === "VIEWER") {
      return NextResponse.json(
        { error: "Viewers cannot delete events." },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const existing = await prisma.event.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Event not found." }, { status: 404 });
    }

    await recordAuditLog({
      action: "DELETE",
      entityType: "EVENT",
      entityId: existing.id,
      entityTitle: existing.title,
      user,
      changes: {
        deletedEvent: {
          slNo: existing.slNo,
          year: existing.year,
          dateText: existing.dateText,
        },
      },
    });

    // Clean up all Cloudinary images belonging to this deleted event
    if (Array.isArray(existing.images)) {
      const imgs = existing.images as unknown as EventImage[];
      for (const img of imgs) {
        if (img.publicId) {
          await deleteFromCloudinary(img.publicId);
        }
      }
    }

    await prisma.event.delete({ where: { id } });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/events/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to delete event." },
      { status: 500 }
    );
  }
}
