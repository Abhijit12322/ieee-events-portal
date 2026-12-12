"use client";

import React from "react";
import { Printer, FileDown } from "lucide-react";
import { EventRecord } from "@/lib/types";

interface ReportPreviewProps {
  events: EventRecord[];
  selectedYear: string;
  onDownloadDocx: () => void;
}

export default function ReportPreview({
  events,
  selectedYear,
  onDownloadDocx,
}: ReportPreviewProps) {
  const sorted = [...events].sort((a, b) =>
    a.year !== b.year ? a.year - b.year : a.slNo - b.slNo
  );

  const years = Array.from(new Set(sorted.map((e) => e.year))).sort();
  const minYear = years[0] ?? new Date().getFullYear();
  const maxYear = years[years.length - 1] ?? minYear;
  const yearRange =
    selectedYear !== "all"
      ? selectedYear
      : minYear === maxYear
      ? `${minYear}`
      : `${minYear}-${maxYear}`;

  return (
    <div className="space-y-6">
      {/* Preview Action Bar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div>
          <h3 className="font-semibold text-slate-900">
            Live Document Preview (Google Docs / Word Format)
          </h3>
          <p className="text-xs text-slate-500">
            Mirrors the official IEEE Dibrugarh University Events Report layout
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Printer className="w-4 h-4" />
            Print / Save PDF
          </button>
          <button
            onClick={onDownloadDocx}
            className="inline-flex items-center gap-2 rounded-lg bg-ieee-navy px-4 py-2 text-sm font-semibold text-white hover:bg-ieee-dark transition-colors"
          >
            <FileDown className="w-4 h-4" />
            Download .DOCX
          </button>
        </div>
      </div>

      {/* Document Pages */}
      <div className="mx-auto max-w-4xl space-y-8">
        {/* Cover Page */}
        <div className="print-page-break rounded-xl border border-slate-300 bg-white p-10 sm:p-14 shadow-sm min-h-[540px] flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <div className="text-sm font-bold tracking-wider text-ieee-navy">
                IEEE | MTT-S
              </div>
              <div className="text-[11px] font-semibold text-slate-600">
                IEEE MTT-S SBC DIBRUGARH UNIV
              </div>
            </div>
            <div className="text-right">
              <div className="text-sm font-bold tracking-wider text-ieee-navy">
                IEEE
              </div>
              <div className="text-[11px] font-semibold text-slate-600">
                Dibrugarh University Student Branch
              </div>
            </div>
          </div>

          <div className="my-auto py-16 text-center space-y-4">
            <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-900">
              IEEE Events Lists
            </h1>
            <p className="text-xl text-slate-600 font-medium">
              From {yearRange}
            </p>
          </div>

          <div className="text-center text-xs text-slate-400">
            Generated from IEEE Dibrugarh University Event Management System •{" "}
            {sorted.length} Events
          </div>
        </div>

        {/* Summary Table Page */}
        <div className="print-page-break rounded-xl border border-slate-300 bg-white p-6 sm:p-10 shadow-sm overflow-x-auto">
          <h2 className="text-lg font-bold text-ieee-dark mb-4">
            Events Summary Table
          </h2>
          <table className="w-full border-collapse border border-slate-800 text-xs sm:text-sm">
            <thead>
              <tr className="bg-ieee-ice text-ieee-dark">
                <th className="border border-slate-800 px-2.5 py-2 text-center w-12">
                  SL
                </th>
                <th className="border border-slate-800 px-3 py-2 text-left">
                  IEEE Event list
                </th>
                <th className="border border-slate-800 px-2.5 py-2 text-center">
                  Date
                </th>
                <th className="border border-slate-800 px-2.5 py-2 text-center">
                  Duration
                </th>
                <th className="border border-slate-800 px-2.5 py-2 text-center">
                  Location
                </th>
                <th className="border border-slate-800 px-2.5 py-2 text-center">
                  Mode
                </th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((ev, idx) => (
                <tr key={ev.id} className="hover:bg-slate-50">
                  <td className="border border-slate-800 px-2 py-2 text-center font-medium">
                    {ev.slNo || idx + 1}.
                  </td>
                  <td className="border border-slate-800 px-3 py-2 font-medium text-slate-900">
                    {ev.title}
                  </td>
                  <td className="border border-slate-800 px-2 py-2 text-center">
                    {ev.dateText}
                  </td>
                  <td className="border border-slate-800 px-2 py-2 text-center">
                    {ev.duration || ""}
                  </td>
                  <td className="border border-slate-800 px-2 py-2 text-center">
                    {ev.location || ""}
                  </td>
                  <td className="border border-slate-800 px-2 py-2 text-center">
                    {ev.mode}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Year-wise Event Details */}
        {years.map((year) => {
          const yearEvents = sorted.filter((e) => e.year === year);
          return (
            <div
              key={year}
              className="print-page-break rounded-xl border border-slate-300 bg-white p-8 sm:p-12 shadow-sm space-y-8"
            >
              <h2 className="text-center text-2xl font-extrabold underline underline-offset-4 tracking-wide text-slate-900">
                IEEE DIBRUGARH UNIVERSITY EVENTS {year}
              </h2>

              <div className="space-y-8">
                {yearEvents.map((ev, idx) => (
                  <div
                    key={ev.id}
                    className="space-y-3 pb-6 border-b border-slate-100 last:border-b-0"
                  >
                    <h3 className="text-lg font-bold text-slate-900">
                      <span>{idx + 1}. </span>
                      <span className="underline underline-offset-2">
                        {ev.title}
                      </span>
                    </h3>

                    <div className="text-xs text-slate-500 flex flex-wrap gap-x-4 gap-y-1">
                      <span>Date: {ev.dateText}</span>
                      {ev.duration && <span>Duration: {ev.duration}</span>}
                      {ev.location && <span>Location: {ev.location}</span>}
                      <span>Mode: {ev.mode}</span>
                      <span>Organizer: {ev.organizer}</span>
                    </div>

                    {ev.descriptionHtml && (
                      <div
                        className="report-richtext text-sm text-slate-800 leading-relaxed"
                        dangerouslySetInnerHTML={{ __html: ev.descriptionHtml }}
                      />
                    )}

                    {Array.isArray(ev.images) && ev.images.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                        {ev.images.map((img, i) => (
                          <figure
                            key={img.id || i}
                            className="rounded-lg border border-slate-200 overflow-hidden bg-slate-50"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={img.url}
                              alt={img.caption || ev.title}
                              className="w-full max-h-64 object-contain bg-white"
                            />
                            {img.caption && (
                              <figcaption className="px-3 py-1.5 text-center text-xs text-slate-500 italic">
                                {img.caption}
                              </figcaption>
                            )}
                          </figure>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
