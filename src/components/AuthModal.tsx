"use client";

import React, { useState, useEffect } from "react";
import {
  X,
  ShieldCheck,
  LogIn,
  UserPlus,
  KeyRound,
  ArrowLeft,
} from "lucide-react";
import { SessionUser } from "@/lib/auth";

interface AuthModalProps {
  open: boolean;
  initialResetToken?: string | null;
  onClose: () => void;
  onAuthenticated: (user: SessionUser) => void;
  onResetTokenConsumed?: () => void;
}

export default function AuthModal({
  open,
  initialResetToken,
  onClose,
  onAuthenticated,
  onResetTokenConsumed,
}: AuthModalProps) {
  const [mode, setMode] = useState<"login" | "register" | "forgot" | "reset">(
    "login"
  );
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [infoMessage, setInfoMessage] = useState("");

  useEffect(() => {
    if (initialResetToken) {
      setResetToken(initialResetToken);
      setMode("reset");
      setError("");
      setInfoMessage("");
    }
  }, [initialResetToken]);

  if (!open) return null;

  const switchMode = (next: "login" | "register" | "forgot" | "reset") => {
    setMode(next);
    setError("");
    setInfoMessage("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setInfoMessage("");
    setLoading(true);
    try {
      if (mode === "forgot") {
        const res = await fetch("/api/auth/forgot-password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Failed to send reset link.");
          return;
        }
        setInfoMessage(data.message);
        return;
      }

      if (mode === "reset") {
        if (password !== confirmPassword) {
          setError("Passwords do not match.");
          return;
        }
        const res = await fetch("/api/auth/reset-password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: resetToken, newPassword: password }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Failed to reset password.");
          return;
        }
        onResetTokenConsumed?.();
        onAuthenticated(data.user);
        onClose();
        return;
      }

      const endpoint =
        mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload =
        mode === "login" ? { email, password } : { name, email, password };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Authentication failed.");
        return;
      }
      onAuthenticated(data.user);
      onClose();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const titles: Record<typeof mode, string> = {
    login: "Sign In to Edit & Audit",
    register: "Create Coordinator Account",
    forgot: "Forgot Password",
    reset: "Set New Password",
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between bg-ieee-navy px-6 py-4 text-white">
          <div className="flex items-center gap-2.5">
            {mode === "forgot" || mode === "reset" ? (
              <KeyRound className="w-5 h-5" />
            ) : (
              <ShieldCheck className="w-5 h-5" />
            )}
            <h2 className="font-semibold text-lg">{titles[mode]}</h2>
          </div>
          <button
            onClick={() => {
              if (mode === "reset") onResetTokenConsumed?.();
              onClose();
            }}
            className="rounded-lg p-1 hover:bg-white/20 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {mode === "login" ? (
            <p className="text-xs text-slate-600 bg-ieee-ice/60 border border-ieee-navy/15 rounded-lg p-3">
              Every event creation, edit, deletion, and export is automatically
              logged with your name and email in the database audit trail.
            </p>
          ) : mode === "register" ? (
            <p className="text-xs text-slate-600 bg-ieee-ice/60 border border-ieee-navy/15 rounded-lg p-3">
              New accounts start as <strong>VIEWER</strong> (read-only). An{" "}
              <strong>Admin</strong> can promote your role to{" "}
              <strong>EDITOR</strong> from the Team panel to allow editing.
            </p>
          ) : mode === "forgot" ? (
            <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3">
              Enter your registered email to receive a password reset link (or
              ask an Admin to generate a 20-minute reset link from the Team
              panel).
            </p>
          ) : (
            <p className="text-xs text-slate-600 bg-emerald-50 border border-emerald-200 rounded-lg p-3">
              Enter your new password below. Once saved, you will be signed in
              automatically.
            </p>
          )}

          {error && (
            <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">
              {error}
            </div>
          )}

          {infoMessage && (
            <div className="rounded-lg bg-blue-50 border border-blue-200 px-3 py-2.5 text-xs text-blue-900 leading-relaxed">
              {infoMessage}
            </div>
          )}

          {mode === "register" && (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Full Name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Abhijit Sharma"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-ieee-navy focus:outline-none focus:ring-2 focus:ring-ieee-navy/20"
              />
            </div>
          )}

          {(mode === "login" || mode === "register" || mode === "forgot") && (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@ieee.org"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-ieee-navy focus:outline-none focus:ring-2 focus:ring-ieee-navy/20"
              />
            </div>
          )}

          {(mode === "login" || mode === "register" || mode === "reset") && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-sm font-medium text-slate-700">
                  {mode === "reset" ? "New Password" : "Password"}
                </label>
                {mode === "login" && (
                  <button
                    type="button"
                    onClick={() => switchMode("forgot")}
                    className="text-xs font-medium text-ieee-navy hover:underline"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-ieee-navy focus:outline-none focus:ring-2 focus:ring-ieee-navy/20"
              />
            </div>
          )}

          {mode === "reset" && (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Confirm New Password
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-ieee-navy focus:outline-none focus:ring-2 focus:ring-ieee-navy/20"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 rounded-lg bg-ieee-navy px-4 py-2.5 text-sm font-semibold text-white hover:bg-ieee-dark disabled:opacity-60 transition-colors"
          >
            {mode === "login" && (
              <>
                <LogIn className="w-4 h-4" />
                {loading ? "Signing in..." : "Sign In"}
              </>
            )}
            {mode === "register" && (
              <>
                <UserPlus className="w-4 h-4" />
                {loading ? "Creating account..." : "Create Account"}
              </>
            )}
            {mode === "forgot" && (
              <>
                <KeyRound className="w-4 h-4" />
                {loading ? "Requesting reset..." : "Send Reset Link"}
              </>
            )}
            {mode === "reset" && (
              <>
                <KeyRound className="w-4 h-4" />
                {loading ? "Updating password..." : "Update Password"}
              </>
            )}
          </button>

          <div className="pt-2 text-center text-sm text-slate-600">
            {mode === "login" && (
              <>
                Need an account?{" "}
                <button
                  type="button"
                  onClick={() => switchMode("register")}
                  className="font-semibold text-ieee-navy hover:underline"
                >
                  Register here
                </button>
              </>
            )}
            {mode === "register" && (
              <>
                Already registered?{" "}
                <button
                  type="button"
                  onClick={() => switchMode("login")}
                  className="font-semibold text-ieee-navy hover:underline"
                >
                  Sign in
                </button>
              </>
            )}
            {(mode === "forgot" || mode === "reset") && (
              <button
                type="button"
                onClick={() => {
                  if (mode === "reset") onResetTokenConsumed?.();
                  switchMode("login");
                }}
                className="inline-flex items-center gap-1 font-semibold text-ieee-navy hover:underline"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Sign In
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
