"use client";

import React, { useEffect } from "react";
import { AlertTriangle, Hand, WifiOff } from "lucide-react";
import { isSilentSosEnabled } from "@/lib/sos/config";
import { subscribeSosStaffFeed, useSosStaffStore } from "@/lib/sos/useSosStaffStore";

export default function SosEntryPill() {
  const enabled = isSilentSosEnabled();
  const connectionState = useSosStaffStore((s) => s.connectionState);
  const summary = useSosStaffStore((s) => s.summary);
  const drawerOpen = useSosStaffStore((s) => s.drawerOpen);
  const setDrawerOpen = useSosStaffStore((s) => s.setDrawerOpen);

  useEffect(() => {
    if (!enabled) return;
    return subscribeSosStaffFeed({ autoDemoRole: "frontdesk" });
  }, [enabled]);

  if (!enabled || connectionState === "disabled") return null;

  const unavailable = connectionState === "unavailable";
  const hasUnseenUrgent = summary.unacknowledgedUrgentCount > 0;

  return (
    <button
      type="button"
      data-sos-entry-pill="true"
      aria-expanded={drawerOpen}
      onClick={() => setDrawerOpen(!drawerOpen)}
      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
        hasUnseenUrgent
          ? "border-rose-400 bg-rose-600 text-white shadow-xs"
          : drawerOpen
            ? "border-teal-500 bg-teal-600 text-white"
            : unavailable
              ? "border-amber-300 bg-amber-50 text-amber-900"
              : summary.openCount > 0
                ? "border-teal-300 bg-teal-50 text-teal-900 hover:bg-teal-100"
                : "border-slate-200 bg-white text-slate-700 hover:border-teal-300 hover:bg-teal-50/50"
      }`}
    >
      {unavailable ? (
        <WifiOff className="h-3.5 w-3.5" />
      ) : hasUnseenUrgent ? (
        <AlertTriangle className="h-3.5 w-3.5" />
      ) : (
        <Hand className="h-3.5 w-3.5" />
      )}
      <span>{unavailable ? "Requests unavailable" : "Patient requests"}</span>
      {!unavailable && connectionState !== "unauthorized" && (
        <span
          className={`rounded-full px-1.5 py-0.2 font-mono text-[10px] font-extrabold ${
            hasUnseenUrgent
              ? "bg-white text-rose-700"
              : drawerOpen
                ? "bg-white/20 text-white"
                : "bg-slate-100 text-slate-800"
          }`}
        >
          {summary.openCount}
          {summary.urgentOpenCount > 0 ? ` · ${summary.urgentOpenCount} urgent` : ""}
        </span>
      )}
    </button>
  );
}
