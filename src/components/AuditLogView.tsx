"use client";

import React, { useState } from "react";
import {
  History,
  UserCheck,
  FilePlus2,
  Pencil,
  Trash2,
  FileDown,
  Database,
  KeyRound,
  Users,
} from "lucide-react";
import { AuditLogRecord } from "@/lib/types";

interface AuditLogViewProps {
  logs: AuditLogRecord[];
  onRefresh: () => void;
}

const ACTION_BADGES: Record<
  string,
  { label: string; color: string; icon: React.ReactNode }
> = {
  CREATE: {
    label: "Created",
    color: "bg-emerald-50 text-emerald-700 border-emerald-200",
    icon: <FilePlus2 className="w-3.5 h-3.5" />,
  },
  UPDATE: {
    label: "Updated",
    color: "bg-blue-50 text-blue-700 border-blue-200",
    icon: <Pencil className="w-3.5 h-3.5" />,
  },
  DELETE: {
    label: "Deleted",
    color: "bg-red-50 text-red-700 border-red-200",
    icon: <Trash2 className="w-3.5 h-3.5" />,
  },
  EXPORT_DOCX: {
    label: "Exported DOCX",
    color: "bg-indigo-50 text-indigo-700 border-indigo-200",
    icon: <FileDown className="w-3.5 h-3.5" />,
  },
  EXPORT_GDOCS: {
    label: "Sent to Google Docs",
    color: "bg-amber-50 text-amber-700 border-amber-200",
    icon: <FileDown className="w-3.5 h-3.5" />,
  },
  SEED: {
    label: "Imported Seed",
    color: "bg-slate-100 text-slate-700 border-slate-200",
    icon: <Database className="w-3.5 h-3.5" />,
  },
  RESET_PASSWORD: {
    label: "Password Reset",
    color: "bg-purple-50 text-purple-700 border-purple-200",
    icon: <KeyRound className="w-3.5 h-3.5" />,
  },
  UPDATE_USER: {
    label: "User Role",
    color: "bg-teal-50 text-teal-700 border-teal-200",
    icon: <Users className="w-3.5 h-3.5" />,
  },
};

export default function AuditLogView({ logs, onRefresh }: AuditLogViewProps) {
  const [filterAction, setFilterAction] = useState("all");

  const filtered =
    filterAction === "all"
      ? logs
      : logs.filter((l) => l.action === filterAction);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-2.5">
          <div className="rounded-lg bg-ieee-ice p-2 text-ieee-navy">
            <History className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-semibold text-slate-900">
              Database Update &amp; Activity Audit Trail
            </h3>
            <p className="text-xs text-slate-500">
              Tracks every user who creates, edits, deletes, or exports event
              records
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={filterAction}
            onChange={(e) => setFilterAction(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-ieee-navy focus:outline-none"
          >
            <option value="all">All Actions</option>
            <option value="CREATE">Created</option>
            <option value="UPDATE">Updated</option>
            <option value="DELETE">Deleted</option>
            <option value="EXPORT_DOCX">Exported DOCX</option>
            <option value="EXPORT_GDOCS">Google Docs</option>
          </select>
          <button
            onClick={onRefresh}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Refresh
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">
          No audit records found yet. Sign in and create or update an event to
          see tracked changes here.
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="divide-y divide-slate-100">
            {filtered.map((log) => {
              const badge = ACTION_BADGES[log.action] || {
                label: log.action,
                color: "bg-slate-100 text-slate-700 border-slate-200",
                icon: <History className="w-3.5 h-3.5" />,
              };
              const changeKeys =
                log.changes && typeof log.changes === "object"
                  ? Object.keys(log.changes)
                  : [];

              return (
                <div
                  key={log.id}
                  className="p-4 hover:bg-slate-50/70 transition-colors flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badge.color}`}
                      >
                        {badge.icon}
                        {badge.label}
                      </span>
                      <span className="font-semibold text-sm text-slate-900">
                        {log.entityTitle || "System Action"}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1 font-medium text-slate-800">
                        <UserCheck className="w-3.5 h-3.5 text-ieee-navy" />
                        {log.userName}
                      </span>
                      <span className="text-slate-400">({log.userEmail})</span>
                    </div>

                    {changeKeys.length > 0 && (
                      <div className="mt-2 rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-600 space-y-1">
                        {changeKeys.map((k) => {
                          const val = (log.changes as Record<string, unknown>)[
                            k
                          ];
                          if (
                            val &&
                            typeof val === "object" &&
                            "from" in val &&
                            "to" in val
                          ) {
                            const diffObj = val as {
                              from: unknown;
                              to: unknown;
                            };
                            return (
                              <div key={k} className="flex flex-wrap gap-1.5">
                                <span className="font-semibold text-slate-700">
                                  {k}:
                                </span>
                                <span className="line-through text-red-600">
                                  {String(diffObj.from || "empty")}
                                </span>
                                <span>→</span>
                                <span className="text-emerald-700 font-medium">
                                  {String(diffObj.to || "empty")}
                                </span>
                              </div>
                            );
                          }
                          return (
                            <div key={k}>
                              <span className="font-semibold text-slate-700">
                                {k}:
                              </span>{" "}
                              {typeof val === "object"
                                ? JSON.stringify(val)
                                : String(val)}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="text-xs text-slate-400 shrink-0">
                    {new Date(log.createdAt).toLocaleString()}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
