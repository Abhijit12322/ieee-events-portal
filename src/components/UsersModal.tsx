"use client";

import React, { useEffect, useState } from "react";
import { X, Users, KeyRound, Link2, Check } from "lucide-react";

interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: "ADMIN" | "EDITOR" | "VIEWER";
  createdAt: string;
}

interface UsersModalProps {
  open: boolean;
  currentUserId: string;
  onClose: () => void;
  onUpdated?: () => void;
}

export default function UsersModal({
  open,
  currentUserId,
  onClose,
  onUpdated,
}: UsersModalProps) {
  const [users, setUsers] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [statusMsg, setStatusMsg] = useState("");
  const [resetTargetId, setResetTargetId] = useState<string | null>(null);
  const [tempPassword, setTempPassword] = useState("");
  const [copiedUserId, setCopiedUserId] = useState<string | null>(null);

  const fetchUsers = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/users");
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to load users.");
        return;
      }
      setUsers(data.users || []);
    } catch {
      setError("Network error while loading team members.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      setStatusMsg("");
      setResetTargetId(null);
      setTempPassword("");
      fetchUsers();
    }
  }, [open]);

  if (!open) return null;

  const handleCopyResetLink = async (userId: string, email: string) => {
    setError("");
    setStatusMsg("");
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, action: "generate_reset_link" }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Could not generate reset link.");
      return;
    }
    try {
      await navigator.clipboard.writeText(data.resetUrl);
      setCopiedUserId(userId);
      setStatusMsg(
        `Copied 20-minute single-use password reset link for ${email}`
      );
      setTimeout(() => setCopiedUserId(null), 3000);
    } catch {
      window.prompt(`Copy reset link for ${email}:`, data.resetUrl);
    }
  };

  const handleSetPassword = async (userId: string, email: string) => {
    if (tempPassword.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    setError("");
    setStatusMsg("");
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId,
        action: "set_password",
        newPassword: tempPassword,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Failed to update password.");
      return;
    }
    setStatusMsg(`Password reset successfully for ${email}.`);
    setResetTargetId(null);
    setTempPassword("");
    onUpdated?.();
  };

  const handleRoleChange = async (
    userId: string,
    role: TeamMember["role"]
  ) => {
    setError("");
    setStatusMsg("");
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, action: "change_role", role }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Failed to update role.");
      return;
    }
    setUsers((prev) =>
      prev.map((u) => (u.id === userId ? { ...u, role } : u))
    );
    setStatusMsg("Member role updated.");
    onUpdated?.();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden max-h-[88vh] flex flex-col">
        <div className="flex items-center justify-between bg-ieee-navy px-6 py-4 text-white shrink-0">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5" />
            <div>
              <h2 className="font-semibold text-lg">
                Team &amp; Password Reset
              </h2>
              <p className="text-xs text-blue-100">
                Manage roles, copy 20-min reset links, or set a new password
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 hover:bg-white/20 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4 overflow-y-auto">
          {error && (
            <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">
              {error}
            </div>
          )}
          {statusMsg && (
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-medium text-emerald-800">
              ✓ {statusMsg}
            </div>
          )}

          {loading ? (
            <div className="py-10 text-center text-sm text-slate-500">
              Loading team members...
            </div>
          ) : (
            <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
              {users.map((member) => (
                <div key={member.id} className="p-4 bg-white space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="font-semibold text-sm text-slate-900">
                        {member.name}{" "}
                        {member.id === currentUserId && (
                          <span className="ml-1 rounded bg-ieee-ice px-1.5 py-0.5 text-[10px] font-semibold text-ieee-navy">
                            You
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500">
                        {member.email}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={member.role}
                        disabled={member.id === currentUserId}
                        onChange={(e) =>
                          handleRoleChange(
                            member.id,
                            e.target.value as TeamMember["role"]
                          )
                        }
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 disabled:opacity-60"
                      >
                        <option value="ADMIN">ADMIN</option>
                        <option value="EDITOR">EDITOR</option>
                        <option value="VIEWER">VIEWER</option>
                      </select>

                      <button
                        type="button"
                        onClick={() =>
                          handleCopyResetLink(member.id, member.email)
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        title="Copy 20-minute password reset URL"
                      >
                        {copiedUserId === member.id ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Link2 className="w-3.5 h-3.5" />
                            Copy Reset Link
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setResetTargetId(
                            resetTargetId === member.id ? null : member.id
                          );
                          setTempPassword("");
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-ieee-navy/30 bg-ieee-ice px-2.5 py-1.5 text-xs font-semibold text-ieee-navy hover:bg-ieee-navy hover:text-white transition-colors"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        Set Password
                      </button>
                    </div>
                  </div>

                  {resetTargetId === member.id && (
                    <div className="flex gap-2 pt-1">
                      <input
                        type="password"
                        minLength={6}
                        value={tempPassword}
                        onChange={(e) => setTempPassword(e.target.value)}
                        placeholder="Enter new password (min 6 chars)"
                        className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-ieee-navy focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          handleSetPassword(member.id, member.email)
                        }
                        className="rounded-lg bg-ieee-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-ieee-dark"
                      >
                        Save Password
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
