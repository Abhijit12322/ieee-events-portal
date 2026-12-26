"use client";

import React from "react";

interface BlurLoaderProps {
  message?: string;
  subtext?: string;
}

export default function BlurLoader({
  message = "Loading IEEE Events Portal...",
  subtext = "IEEE Dibrugarh University Student Branch",
}: BlurLoaderProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/15 backdrop-blur-md transition-all duration-300"
    >
      <div className="mx-4 flex flex-col items-center gap-4 rounded-2xl border border-white/60 bg-white/80 px-8 py-7 shadow-2xl backdrop-blur-xl">
        <div className="relative flex h-16 w-16 items-center justify-center">
          {/* Outer spinning ring */}
          <div className="absolute inset-0 rounded-full border-[3px] border-ieee-navy/20 border-t-ieee-navy animate-spin" />
          {/* Inner IEEE badge */}
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-ieee-navy text-xs font-extrabold tracking-wide text-white shadow-sm animate-pulse">
            IEEE
          </div>
        </div>

        <div className="text-center space-y-1">
          <p className="text-sm font-semibold text-slate-900">{message}</p>
          <p className="text-xs text-slate-500">{subtext}</p>
        </div>
      </div>
    </div>
  );
}
