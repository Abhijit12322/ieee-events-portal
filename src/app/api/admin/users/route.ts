import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { getSessionUser, signPasswordResetToken } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";

export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user || user.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Admin access required." },
        { status: 403 }
      );
    }

    const users = await prisma.user.findMany({
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true,
      },
    });

    return NextResponse.json({ users });
  } catch (err) {
    console.error("GET /api/admin/users error:", err);
    return NextResponse.json(
      { error: "Failed to load team members." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const admin = await getSessionUser();
    if (!admin || admin.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Admin access required." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const targetUserId = String(body.userId || "").trim();
    const action = String(body.action || "");

    const target = await prisma.user.findUnique({ where: { id: targetUserId } });
    if (!target) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    if (action === "generate_reset_link") {
      const token = await signPasswordResetToken(target);
      const origin =
        process.env.NEXT_PUBLIC_APP_URL?.trim() || req.nextUrl.origin;
      const resetUrl = `${origin}/?resetToken=${encodeURIComponent(token)}`;
      return NextResponse.json({ ok: true, resetUrl });
    }

    if (action === "set_password") {
      const newPassword = String(body.newPassword || "");
      if (newPassword.length < 6) {
        return NextResponse.json(
          { error: "New password must be at least 6 characters." },
          { status: 400 }
        );
      }
      const passwordHash = await bcrypt.hash(newPassword, 10);
      await prisma.user.update({
        where: { id: target.id },
        data: { passwordHash },
      });

      await recordAuditLog({
        action: "RESET_PASSWORD",
        entityType: "USER",
        entityId: null,
        entityTitle: `Admin reset password for ${target.email}`,
        user: admin,
        changes: { targetUser: target.email },
      });

      return NextResponse.json({ ok: true });
    }

    if (action === "change_role") {
      const role = body.role;
      if (role !== "ADMIN" && role !== "EDITOR" && role !== "VIEWER") {
        return NextResponse.json({ error: "Invalid role." }, { status: 400 });
      }
      if (target.id === admin.id && role !== "ADMIN") {
        return NextResponse.json(
          { error: "You cannot demote your own Admin account." },
          { status: 400 }
        );
      }
      await prisma.user.update({
        where: { id: target.id },
        data: { role },
      });

      await recordAuditLog({
        action: "UPDATE_USER",
        entityType: "USER",
        entityId: null,
        entityTitle: `Changed role for ${target.email}`,
        user: admin,
        changes: { role: { from: target.role, to: role } },
      });

      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Invalid action." }, { status: 400 });
  } catch (err) {
    console.error("PATCH /api/admin/users error:", err);
    return NextResponse.json(
      { error: "Failed to update user." },
      { status: 500 }
    );
  }
}
