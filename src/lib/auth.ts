import { SignJWT, jwtVerify, decodeJwt } from "jose";
import { cookies } from "next/headers";
import { prisma } from "./prisma";

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: "ADMIN" | "EDITOR" | "VIEWER";
}

const COOKIE_NAME = "ieee_events_session";

function getJwtSecret(): Uint8Array {
  const secret =
    process.env.JWT_SECRET ||
    "dev-only-ieee-dibrugarh-events-secret-change-in-prod";
  return new TextEncoder().encode(secret);
}

export async function signSessionToken(user: SessionUser): Promise<string> {
  return new SignJWT({
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getJwtSecret());
}

export async function verifySessionToken(
  token: string
): Promise<SessionUser | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    if (!payload.id || !payload.email || !payload.name || !payload.role) {
      return null;
    }
    return {
      id: String(payload.id),
      name: String(payload.name),
      email: String(payload.email),
      role: payload.role as SessionUser["role"],
    };
  } catch {
    return null;
  }
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) return null;
  const session = await verifySessionToken(token);
  if (!session) return null;

  // Always read the live role from DB so Admin role changes apply immediately
  try {
    const dbUser = await prisma.user.findUnique({
      where: { id: session.id },
      select: { id: true, name: true, email: true, role: true },
    });
    if (!dbUser) return null;
    return {
      id: dbUser.id,
      name: dbUser.name,
      email: dbUser.email,
      role: dbUser.role,
    };
  } catch {
    return session;
  }
}

export function getSessionCookieConfig(token: string) {
  return {
    name: COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7, // 7 days
  };
}

export function getClearSessionCookieConfig() {
  return {
    name: COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  };
}

function getResetSecret(passwordHash: string): Uint8Array {
  const base =
    process.env.JWT_SECRET ||
    "dev-only-ieee-dibrugarh-events-secret-change-in-prod";
  return new TextEncoder().encode(`${base}:reset:${passwordHash.slice(-16)}`);
}

export async function signPasswordResetToken(user: {
  id: string;
  email: string;
  passwordHash: string;
}): Promise<string> {
  return new SignJWT({
    sub: user.id,
    email: user.email,
    purpose: "password_reset",
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("20m")
    .sign(getResetSecret(user.passwordHash));
}

export function extractUserIdFromResetToken(token: string): string | null {
  try {
    const payload = decodeJwt(token);
    if (payload.purpose !== "password_reset" || !payload.sub) {
      return null;
    }
    return String(payload.sub);
  } catch {
    return null;
  }
}

export async function verifyPasswordResetToken(
  token: string,
  passwordHash: string
): Promise<{ userId: string; email: string } | null> {
  try {
    const { payload } = await jwtVerify(token, getResetSecret(passwordHash));
    if (
      payload.purpose !== "password_reset" ||
      !payload.sub ||
      !payload.email
    ) {
      return null;
    }
    return {
      userId: String(payload.sub),
      email: String(payload.email),
    };
  } catch {
    return null;
  }
}
