"use client";

import { memo } from "react";
import {
  Camera,
  CameraOff,
  Eye,
  EyeOff,
  Radio,
  SunDim,
} from "lucide-react";
import { useGuardianStore } from "@/lib/guardian/useGuardianStore";
import type { GuardianHeadlineCode } from "@/lib/guardian/signalTypes";

function badgeMetaForCode(code: GuardianHeadlineCode, lowLight: boolean): {
  label: string;
  symbol: string;
  toneClass: string;
  icon: "eye" | "eye_off" | "cam" | "cam_off" | "radio" | "sun";
} {
  if (code === "tracking" && lowLight) {
    return {
      label: "Low light",
      symbol: "◐",
      toneClass: "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100",
      icon: "sun",
    };
  }
  switch (code) {
    case "tracking":
      return {
        label: "Tracking",
        symbol: "●",
        toneClass: "border-teal-200 bg-teal-50 text-teal-800 hover:bg-teal-100",
        icon: "eye",
      };
    case "recovering":
      return {
        label: "Recovering",
        symbol: "◔",
        toneClass: "border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100",
        icon: "eye",
      };
    case "tracking_limited":
      return {
        label: "Limited",
        symbol: "◐",
        toneClass: "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100",
        icon: "eye",
      };
    case "tracking_lost":
    case "frames_stalled":
    case "permission_denied":
    case "track_ended":
    case "source_error":
    case "model_error":
      return {
        label: code === "frames_stalled" ? "Stalled" : "Lost",
        symbol: "✕",
        toneClass: "border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100",
        icon: "eye_off",
      };
    case "analysis_delayed":
    case "startup_delay":
      return {
        label: "Delayed",
        symbol: "◐",
        toneClass: "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100",
        icon: "cam",
      };
    case "checking":
      return {
        label: "Checking",
        symbol: "○",
        toneClass: "border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100",
        icon: "cam",
      };
    case "telemetry_only":
      return {
        label: "Telemetry",
        symbol: "◇",
        toneClass: "border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200",
        icon: "radio",
      };
    case "paused":
    case "suspended":
      return {
        label: "Paused",
        symbol: "‖",
        toneClass: "border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200",
        icon: "cam_off",
      };
    default:
      return {
        label: "Unassigned",
        symbol: "—",
        toneClass: "border-slate-200 bg-slate-50 text-slate-500 hover:border-slate-300 hover:text-slate-700",
        icon: "cam_off",
      };
  }
}

/**
 * Restrained coverage status badge rendered on a seat card.
 * Stops click and keyboard propagation so inspecting Guardian signal health
 * NEVER selects the seat in useWardStore, dispatches a nurse, or marks checked.
 */
function GuardianSeatBadge({ seatId }: { seatId: string }) {
  const snap = useGuardianStore((s) => s.liveSeats[seatId]);
  const openInspector = useGuardianStore((s) => s.openInspector);
  if (!snap) return null;

  const meta = badgeMetaForCode(snap.headlineCode, snap.lowLightActive);
  const Icon =
    meta.icon === "eye"
      ? Eye
      : meta.icon === "eye_off"
        ? EyeOff
        : meta.icon === "cam"
          ? Camera
          : meta.icon === "radio"
            ? Radio
            : meta.icon === "sun"
              ? SunDim
              : CameraOff;

  return (
    <button
      type="button"
      data-guardian-seat-badge={seatId}
      onClick={(e) => {
        e.stopPropagation();
        openInspector({ tab: "signal", seatId });
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.stopPropagation();
        }
      }}
      title={`Guardian Vision · ${seatId}: ${snap.headlineLabel} (${snap.sourceLabel})`}
      className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[9px] font-semibold leading-none transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-sky-600 ${meta.toneClass}`}
    >
      <Icon className="h-2.5 w-2.5 shrink-0" />
      <span>{meta.label}</span>
    </button>
  );
}

export default memo(GuardianSeatBadge);
