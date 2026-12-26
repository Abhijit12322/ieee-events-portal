"use client";

import React, { useEffect, useState, useCallback, useMemo } from "react";
import {
  Plus,
  FileDown,
  FileSpreadsheet,
  BookOpen,
  History,
  LayoutList,
  Search,
  Pencil,
  Trash2,
  LogIn,
  LogOut,
  UserCheck,
  Calendar,
  Globe,
  MapPin,
  Database,
  ExternalLink,
  Users,
  PenTool,
  BadgeCheck,
} from "lucide-react";
import { EventRecord, AuditLogRecord } from "@/lib/types";
import { SessionUser } from "@/lib/auth";
import AuthModal from "@/components/AuthModal";
import EventModal from "@/components/EventModal";
import ReportPreview from "@/components/ReportPreview";
import AuditLogView from "@/components/AuditLogView";
import UsersModal from "@/components/UsersModal";
import BlurLoader from "@/components/BlurLoader";

type TabType = "events" | "preview" | "audit";

export default function HomePage() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [dbError, setDbError] = useState("");

  const [activeTab, setActiveTab] = useState<TabType>("events");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedYear, setSelectedYear] = useState("all");
  const [selectedMode, setSelectedMode] = useState("all");

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [resetToken, setResetToken] = useState<string | null>(null);
  const [usersModalOpen, setUsersModalOpen] = useState(false);
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<EventRecord | null>(null);
  const [gdocsModalOpen, setGdocsModalOpen] = useState(false);
  const [exportingDocx, setExportingDocx] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setDbError("");
    try {
      const [meRes, eventsRes, auditRes] = await Promise.all([
        fetch("/api/auth/me"),
        fetch("/api/events"),
        fetch("/api/audit?limit=100"),
      ]);

      if (meRes.ok) {
        const meData = await meRes.json();
        setUser(meData.user || null);
      }
      if (eventsRes.ok) {
        const evData = await eventsRes.json();
        setEvents(evData.events || []);
      } else {
        const errData = await eventsRes.json().catch(() => ({}));
        setDbError(
          errData.error ||
            "Could not connect to database. Ensure DATABASE_URL is configured."
        );
      }
      if (auditRes.ok) {
        const auData = await auditRes.json();
        setAuditLogs(auData.logs || []);
      }
    } catch {
      setDbError("Network error while loading data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get("resetToken");
    if (token) {
      setResetToken(token);
      setAuthModalOpen(true);
    }
  }, []);

  const years = useMemo(() => {
    const set = new Set(events.map((e) => e.year));
    return Array.from(set).sort((a, b) => a - b);
  }, [events]);

  const filteredEvents = useMemo(() => {
    return events.filter((e) => {
      if (selectedYear !== "all" && e.year !== Number(selectedYear)) {
        return false;
      }
      if (selectedMode !== "all" && e.mode !== selectedMode) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = [
          e.title,
          e.location || "",
          e.speakers || "",
          e.organizer || "",
          e.dateText,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [events, selectedYear, selectedMode, searchQuery]);

  const stats = useMemo(() => {
    const online = events.filter((e) => e.mode === "Online").length;
    const offline = events.filter((e) => e.mode === "Offline").length;
    const latest = [...events].sort(
      (a, b) =>
        new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    )[0];
    return {
      total: events.length,
      online,
      offline,
      yearsCount: years.length,
      lastEditor: latest?.updatedBy?.name || "System",
    };
  }, [events, years]);

  const nextSlNo = useMemo(() => {
    if (events.length === 0) return 1;
    return Math.max(...events.map((e) => e.slNo)) + 1;
  }, [events]);

  const canEdit = user?.role === "ADMIN" || user?.role === "EDITOR";

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
  };

  const handleCreateClick = () => {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    if (!canEdit) return;
    setEditingEvent(null);
    setEventModalOpen(true);
  };

  const handleEditClick = (ev: EventRecord) => {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    if (!canEdit) return;
    setEditingEvent(ev);
    setEventModalOpen(true);
  };

  const handleDeleteClick = async (ev: EventRecord) => {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    if (!canEdit) return;
    if (!window.confirm(`Delete event "${ev.title}"? This will be logged.`)) {
      return;
    }
    const res = await fetch(`/api/events/${ev.id}`, { method: "DELETE" });
    if (res.ok) {
      loadData();
    } else {
      const data = await res.json().catch(() => ({}));
      alert(data.error || "Failed to delete event.");
    }
  };

  const handleDownloadDocx = async () => {
    setExportingDocx(true);
    try {
      const params = new URLSearchParams();
      if (selectedYear !== "all") params.set("year", selectedYear);
      const res = await fetch(`/api/export/docx?${params.toString()}`);
      if (!res.ok) {
        alert("Failed to generate .DOCX report.");
        return;
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download =
        selectedYear !== "all"
          ? `IEEE_Events_${selectedYear}.docx`
          : "IEEE_Events_Report.docx";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      alert("Network error while exporting .DOCX.");
    } finally {
      setExportingDocx(false);
    }
  };

  const handleDownloadCsv = () => {
    const params = new URLSearchParams();
    if (selectedYear !== "all") params.set("year", selectedYear);
    window.location.href = `/api/export/csv?${params.toString()}`;
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Navbar */}
      <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-ieee-navy text-white font-extrabold text-sm shadow-sm">
                IEEE
              </div>
              <div>
                <h1 className="font-bold text-slate-900 leading-tight text-sm sm:text-base">
                  IEEE Dibrugarh University
                </h1>
                <p className="text-[11px] text-slate-500">
                  Events Record, Formatter &amp; Google Docs Export Portal
                </p>
              </div>
            </div>

            {/* Right Actions */}
            <div className="flex items-center gap-2">
              <button
                onClick={handleDownloadDocx}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-ieee-navy px-3.5 py-2 text-xs font-semibold text-white hover:bg-ieee-dark transition-colors shadow-sm"
                title="Download formatted Word / Google Docs compatible .docx"
              >
                <FileDown className="w-4 h-4" />
                Download .DOCX
              </button>

              <button
                onClick={() => setGdocsModalOpen(true)}
                className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-ieee-navy hover:bg-blue-100 transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Google Docs
              </button>

              <button
                onClick={handleDownloadCsv}
                className="hidden lg:inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                title="Download Summary Table as CSV"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                CSV
              </button>

              {user ? (
                <div className="flex items-center gap-2 pl-2 border-l border-slate-200">
                  {user.role === "ADMIN" && (
                    <button
                      onClick={() => setUsersModalOpen(true)}
                      title="Team & Password Reset"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      <Users className="w-4 h-4 text-ieee-navy" />
                      <span className="hidden xl:inline">Team</span>
                    </button>
                  )}
                  <div className="hidden sm:block text-right">
                    <div className="text-xs font-semibold text-slate-800">
                      {user.name}
                    </div>
                    <div className="text-[10px] text-slate-500 uppercase">
                      {user.role}
                    </div>
                  </div>
                  <button
                    onClick={handleLogout}
                    title="Sign Out"
                    className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setAuthModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-ieee-navy px-3.5 py-2 text-xs font-semibold text-ieee-navy hover:bg-ieee-ice transition-colors"
                >
                  <LogIn className="w-4 h-4" />
                  Sign In
                </button>
              )}
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="flex items-center gap-1 -mb-px overflow-x-auto">
            <button
              onClick={() => setActiveTab("events")}
              className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium whitespace-nowrap transition-colors ${
                activeTab === "events"
                  ? "border-ieee-navy text-ieee-navy"
                  : "border-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              <LayoutList className="w-4 h-4" />
              Events Records ({filteredEvents.length})
            </button>
            <button
              onClick={() => setActiveTab("preview")}
              className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium whitespace-nowrap transition-colors ${
                activeTab === "preview"
                  ? "border-ieee-navy text-ieee-navy"
                  : "border-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              <BookOpen className="w-4 h-4" />
              Document / Google Doc Preview
            </button>
            <button
              onClick={() => setActiveTab("audit")}
              className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium whitespace-nowrap transition-colors ${
                activeTab === "audit"
                  ? "border-ieee-navy text-ieee-navy"
                  : "border-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              <History className="w-4 h-4" />
              Audit Log ({auditLogs.length})
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 sm:px-6 lg:px-8 py-6 space-y-6 print:max-w-none print:p-0 print:space-y-0">
        {dbError && (
          <div className="no-print rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 flex items-start gap-3">
            <Database className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Database Connection Notice</p>
              <p className="text-xs mt-1 text-amber-800">
                {dbError} Configure <code className="font-mono">DATABASE_URL</code>{" "}
                in <code className="font-mono">.env</code> (or Vercel Project
                Settings) and run <code className="font-mono">npx prisma db push</code>.
              </p>
            </div>
          </div>
        )}

        {/* Stats Row */}
        {activeTab === "events" && (
          <div className="no-print grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Total Recorded Events</span>
                <Calendar className="w-4 h-4 text-ieee-navy" />
              </div>
              <div className="mt-2 text-2xl font-bold text-slate-900">
                {stats.total}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                Across {stats.yearsCount || 0} year(s)
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Online Sessions</span>
                <Globe className="w-4 h-4 text-sky-600" />
              </div>
              <div className="mt-2 text-2xl font-bold text-slate-900">
                {stats.online}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                Google Meet / Virtual
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Offline / In-Person</span>
                <MapPin className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="mt-2 text-2xl font-bold text-slate-900">
                {stats.offline}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                DUIET &amp; Outreach Visits
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Last Updated By</span>
                <UserCheck className="w-4 h-4 text-indigo-600" />
              </div>
              <div className="mt-2 text-lg font-bold text-slate-900 truncate">
                {stats.lastEditor}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                Tracked in Audit Log
              </div>
            </div>
          </div>
        )}

        {/* Filter & Action Toolbar */}
        {activeTab !== "audit" && (
          <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search events, speakers, locations..."
                  className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm focus:border-ieee-navy focus:outline-none"
                />
              </div>

              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-ieee-navy focus:outline-none"
              >
                <option value="all">All Years</option>
                {years.map((y) => (
                  <option key={y} value={String(y)}>
                    {y}
                  </option>
                ))}
              </select>

              <select
                value={selectedMode}
                onChange={(e) => setSelectedMode(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-ieee-navy focus:outline-none"
              >
                <option value="all">All Modes</option>
                <option value="Offline">Offline</option>
                <option value="Online">Online</option>
                <option value="Hybrid">Hybrid</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={handleDownloadDocx}
                className="sm:hidden inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700"
              >
                <FileDown className="w-4 h-4" />
                .DOCX
              </button>
              {canEdit && (
                <button
                  onClick={handleCreateClick}
                  className="inline-flex items-center gap-2 rounded-lg bg-ieee-navy px-4 py-2 text-sm font-semibold text-white hover:bg-ieee-dark transition-colors shadow-sm"
                >
                  <Plus className="w-4 h-4" />
                  Add Event
                </button>
              )}
            </div>
          </div>
        )}

        {user?.role === "VIEWER" && activeTab === "events" && (
          <div className="no-print rounded-xl border border-slate-200 bg-slate-100/80 px-4 py-3 text-xs text-slate-700 flex items-center justify-between gap-2">
            <span>
              <strong>View-Only Access (VIEWER):</strong> You can browse all
              events, preview reports, and export files. Only{" "}
              <strong>ADMIN</strong> or <strong>EDITOR</strong> accounts can
              add, edit, or delete records.
            </span>
          </div>
        )}

        {/* Tab Views */}
        {activeTab === "events" && (
          <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            {loading ? (
              <div className="p-12 text-center text-sm text-slate-500">
                Loading IEEE events...
              </div>
            ) : filteredEvents.length === 0 ? (
              <div className="p-12 text-center text-sm text-slate-500">
                No events match your current filter.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-600">
                    <tr>
                      <th className="px-4 py-3 w-14">SL</th>
                      <th className="px-4 py-3">IEEE Event</th>
                      <th className="px-4 py-3">Date &amp; Duration</th>
                      <th className="px-4 py-3">Location &amp; Mode</th>
                      <th className="px-4 py-3">Updated By</th>
                      {canEdit && (
                        <th className="px-4 py-3 text-right">Actions</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredEvents.map((ev) => (
                      <tr
                        key={ev.id}
                        className="hover:bg-slate-50/80 transition-colors"
                      >
                        <td className="px-4 py-3 font-semibold text-slate-700 align-top">
                          {ev.slNo}.
                        </td>
                        <td className="px-4 py-3 align-top max-w-md">
                          <div className="font-semibold text-slate-900">
                            {ev.title}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <span className="rounded bg-ieee-ice px-1.5 py-0.5 font-medium text-ieee-navy">
                              {ev.year}
                            </span>
                            <span>{ev.organizer}</span>
                            {Array.isArray(ev.images) && ev.images.length > 0 && (
                              <span className="text-emerald-700 font-medium">
                                • {ev.images.length} photo(s)
                              </span>
                            )}
                          </div>
                          {ev.speakers && (
                            <div className="mt-1 text-xs text-slate-600 line-clamp-1">
                              Speaker: {ev.speakers}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 align-top whitespace-nowrap">
                          <div className="text-slate-800 font-medium">
                            {ev.dateText}
                          </div>
                          {ev.duration && (
                            <div className="text-xs text-slate-500">
                              {ev.duration}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 align-top">
                          <div className="text-slate-700 text-xs sm:text-sm">
                            {ev.location || "-"}
                          </div>
                          <span
                            className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              ev.mode === "Online"
                                ? "bg-sky-50 text-sky-700"
                                : "bg-emerald-50 text-emerald-700"
                            }`}
                          >
                            {ev.mode}
                          </span>
                        </td>
                        <td className="px-4 py-3 align-top text-xs text-slate-600">
                          <div className="font-medium text-slate-800">
                            {ev.updatedBy?.name || "System"}
                          </div>
                          <div className="text-slate-400">
                            {new Date(ev.updatedAt).toLocaleDateString()}
                          </div>
                        </td>
                        {canEdit && (
                          <td className="px-4 py-3 align-top text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                onClick={() => handleEditClick(ev)}
                                className="rounded-lg p-1.5 text-slate-600 hover:bg-ieee-ice hover:text-ieee-navy transition-colors"
                                title="Edit event & formatting"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => handleDeleteClick(ev)}
                                className="rounded-lg p-1.5 text-slate-600 hover:bg-red-50 hover:text-red-600 transition-colors"
                                title="Delete event"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {activeTab === "preview" && (
          <ReportPreview
            events={filteredEvents}
            selectedYear={selectedYear}
            onDownloadDocx={handleDownloadDocx}
          />
        )}

        {activeTab === "audit" && (
          <AuditLogView logs={auditLogs} onRefresh={loadData} />
        )}
      </main>

      {/* Modals */}
      <AuthModal
        open={authModalOpen}
        initialResetToken={resetToken}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={(u) => {
          setUser(u);
          loadData();
        }}
        onResetTokenConsumed={() => {
          setResetToken(null);
          window.history.replaceState({}, "", window.location.pathname);
        }}
      />

      {user?.role === "ADMIN" && (
        <UsersModal
          open={usersModalOpen}
          currentUserId={user.id}
          onClose={() => setUsersModalOpen(false)}
          onUpdated={loadData}
        />
      )}

      <EventModal
        open={eventModalOpen}
        event={editingEvent}
        nextSlNo={nextSlNo}
        onClose={() => setEventModalOpen(false)}
        onSaved={loadData}
      />

      {/* Google Docs Export Helper Modal */}
      {gdocsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
            <div className="bg-ieee-navy px-6 py-4 text-white flex items-center justify-between">
              <h3 className="font-semibold text-lg">
                Export to Google Docs
              </h3>
              <button
                onClick={() => setGdocsModalOpen(false)}
                className="text-white/80 hover:text-white text-sm"
              >
                Close
              </button>
            </div>
            <div className="p-6 space-y-4 text-sm text-slate-700">
              <p>
                Your report is generated as a native{" "}
                <strong>.DOCX (Word / Google Docs)</strong> document with the
                IEEE Cover Page, Summary Table, Year-wise Headings, Bullet
                Points, Rich Text Formatting, and Embedded Event Photos.
              </p>
              <ol className="list-decimal pl-5 space-y-2 text-xs sm:text-sm text-slate-600">
                <li>
                  Click <strong>Download .DOCX</strong> below to save the file.
                </li>
                <li>
                  Open{" "}
                  <a
                    href="https://docs.google.com"
                    target="_blank"
                    rel="noreferrer"
                    className="text-ieee-navy underline font-medium"
                  >
                    docs.google.com
                  </a>{" "}
                  → <strong>File → Open → Upload</strong> and select the
                  downloaded <code className="font-mono">.docx</code> file.
                </li>
                <li>
                  Google Docs automatically converts it into an editable Google
                  Doc preserving all tables, bullets, and images!
                </li>
              </ol>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  onClick={() => setGdocsModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  onClick={() => {
                    handleDownloadDocx();
                    setGdocsModalOpen(false);
                  }}
                  className="inline-flex items-center gap-2 rounded-lg bg-ieee-navy px-4 py-2 text-sm font-semibold text-white hover:bg-ieee-dark"
                >
                  <FileDown className="w-4 h-4" />
                  Download .DOCX Now
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Digital Signature & Portal Footer */}
      <footer className="no-print mt-auto border-t border-slate-200 bg-white/80 backdrop-blur-sm">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="text-xs text-slate-500">
            IEEE Dibrugarh University Student Branch • Events Record &amp;
            Document Portal
          </div>
          <div className="inline-flex items-center gap-2 rounded-full border border-ieee-navy/20 bg-ieee-ice/60 px-4 py-1.5 shadow-sm">
            <PenTool className="w-3.5 h-3.5 text-ieee-navy" />
            <span className="text-[11px] uppercase tracking-wider text-slate-500 font-medium">
              Digital Signature
            </span>
            <span className="text-slate-300">|</span>
            <span className="font-serif italic font-semibold text-sm text-ieee-dark tracking-wide">
              Abhijit Chakraborty
            </span>
            <BadgeCheck className="w-4 h-4 text-ieee-navy" />
          </div>
        </div>
      </footer>

      {/* Blur Loading Screen */}
      {(loading || exportingDocx) && (
        <BlurLoader
          message={
            exportingDocx
              ? "Generating Word / Google Docs (.DOCX)..."
              : "Loading IEEE Events Portal..."
          }
        />
      )}
    </div>
  );
}
