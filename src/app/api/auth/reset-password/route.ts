import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import {
  extractUserIdFromResetToken,
  getSessionCookieConfig,
  signSessionToken,
  verifyPasswordResetToken,
} from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const token = String(body.token || "").trim();
    const newPassword = String(body.newPassword || "");

    if (!token || newPassword.length < 6) {
      return NextResponse.json(
        {
          error:
            "Valid reset token and new password (at least 6 characters) are required.",
        },
        { status: 400 }
      );
    }

    const userId = extractUserIdFromResetToken(token);
    if (!userId) {
      return NextResponse.json(
        { error: "Invalid or expired reset link." },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      return NextResponse.json(
        { error: "Invalid or expired reset link." },
        { status: 400 }
      );
    }

    const verified = await verifyPasswordResetToken(token, user.passwordHash);
    if (!verified) {
      return NextResponse.json(
        { error: "This reset link has expired or already been used." },
        { status: 400 }
      );
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash },
    });

    const sessionUser = {
      id: updated.id,
      name: updated.name,
      email: updated.email,
      role: updated.role,
    };

    await recordAuditLog({
      action: "RESET_PASSWORD",
      entityType: "USER",
      entityId: null,
      entityTitle: `Self-service password reset for ${updated.email}`,
      user: sessionUser,
    });

    const sessionToken = await signSessionToken(sessionUser);
    const res = NextResponse.json({ user: sessionUser });
    res.cookies.set(getSessionCookieConfig(sessionToken));
    return res;
  } catch (err) {
    console.error("POST /api/auth/reset-password error:", err);
    return NextResponse.json(
      { error: "Failed to reset password." },
      { status: 500 }
    );
  }
}
