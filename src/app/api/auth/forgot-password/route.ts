import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { signPasswordResetToken } from "@/lib/auth";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const email = String(body.email || "").trim().toLowerCase();

    if (!email) {
      return NextResponse.json(
        { error: "Please enter your registered email address." },
        { status: 400 }
      );
    }

    const resendKey = process.env.RESEND_API_KEY?.trim();
    const user = await prisma.user.findUnique({ where: { email } });

    if (!resendKey) {
      return NextResponse.json({
        ok: true,
        emailSent: false,
        message:
          "Email delivery is not configured on this server yet. Please ask an Admin to reset your password or generate a reset link from the Team & Passwords panel.",
      });
    }

    if (!user) {
      // Avoid revealing whether an email exists
      return NextResponse.json({
        ok: true,
        emailSent: true,
        message:
          "If an account exists for that email, a password reset link has been sent.",
      });
    }

    const token = await signPasswordResetToken(user);
    const origin =
      process.env.NEXT_PUBLIC_APP_URL?.trim() || req.nextUrl.origin;
    const resetUrl = `${origin}/?resetToken=${encodeURIComponent(token)}`;
    const fromEmail =
      process.env.EMAIL_FROM?.trim() ||
      "IEEE Events Portal <onboarding@resend.dev>";

    const emailRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [user.email],
        subject: "Reset your IEEE Dibrugarh University Events Portal password",
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; color: #0f172a;">
            <h2 style="color: #00629B;">IEEE Dibrugarh University Events Portal</h2>
            <p>Hello ${user.name},</p>
            <p>We received a request to reset your password. Click the button below to choose a new password (this link expires in 20 minutes):</p>
            <p style="margin: 24px 0;">
              <a href="${resetUrl}" style="background-color: #00629B; color: #ffffff; padding: 12px 20px; text-decoration: none; border-radius: 6px; font-weight: bold;">
                Reset Password
              </a>
            </p>
            <p style="font-size: 12px; color: #64748b;">If you didn't request this, you can safely ignore this email.</p>
          </div>
        `,
      }),
    });

    if (!emailRes.ok) {
      const errBody = await emailRes.json().catch(() => ({}));
      console.error("Resend email error:", errBody);
      return NextResponse.json(
        {
          error:
            "Failed to send reset email. Please ask an Admin to reset your password from the Team panel.",
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      emailSent: true,
      message:
        "If an account exists for that email, a password reset link has been sent.",
    });
  } catch (err) {
    console.error("POST /api/auth/forgot-password error:", err);
    return NextResponse.json(
      { error: "Failed to process password reset request." },
      { status: 500 }
    );
  }
}
