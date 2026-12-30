"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  Eye,
  FlaskConical,
  GraduationCap,
  History,
  QrCode,
  TrendingUp,
  Wrench,
} from "lucide-react";
import {
  computeSuiteToolsMenuLayout,
  getRuntimeSuiteFlags,
} from "@/lib/suite/featureRegistry";
import {
  useSuiteWorkspaceStore,
  type SuiteWorkspaceTool,
} from "@/lib/suite/useSuiteWorkspaceStore";
import { useRewindStore } from "@/lib/rewind/useRewindStore";
import { useGuardianStore } from "@/lib/guardian/useGuardianStore";
import { useOracleStore } from "@/lib/oracle/useOracleStore";

const TOOL_META: Record<
  Exclude<SuiteWorkspaceTool, "emergency">,
  {
    label: string;
    subtitle: string;
    icon: typeof History;
    accent: string;
  }
> = {
  rewind: {
    label: "WatchGuard Rewind",
    subtitle: "3D incident replay & phone comparison",
    icon: History,
    accent: "text-sky-600 bg-sky-50 border-sky-200",
  },
  guardian: {
    label: "Guardian Vision",
    subtitle: "Signal health & 3D blind-spot planner",
    icon: Eye,
    accent: "text-teal-600 bg-teal-50 border-teal-200",
  },
  oracle: {
    label: "WatchGuard Oracle",
    subtitle: "10-minute session trends & tracking gaps",
    icon: TrendingUp,
    accent: "text-indigo-600 bg-indigo-50 border-indigo-200",
  },
  sandbox: {
    label: "Hospital Sandbox",
    subtitle: "What-if staffing, outage & layout simulator",
    icon: FlaskConical,
    accent: "text-indigo-600 bg-indigo-50 border-indigo-200",
  },
  academy: {
    label: "WatchGuard Academy",
    subtitle: "Emergency workflow training & retry",
    icon: GraduationCap,
    accent: "text-indigo-700 bg-indigo-50 border-indigo-200",
  },
  sos_qr: {
    label: "Patient help codes (QR)",
    subtitle: "Preview, rotate & print A4 seat QR cards",
    icon: QrCode,
    accent: "text-teal-700 bg-teal-50 border-teal-200",
  },
};

export default function SuiteToolsMenu() {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const flags = getRuntimeSuiteFlags();
  const layout = computeSuiteToolsMenuLayout(flags);
  const activeTool = useSuiteWorkspaceStore((s) => s.activeTool);
  const openTool = useSuiteWorkspaceStore((s) => s.openTool);

  const rewindIncidentCount = useRewindStore((s) =>
    flags.rewind ? s.incidents.length : 0,
  );
  const guardianSeats = useGuardianStore((s) => (flags.guardian ? s.liveSeats : null));
  const oracleSnapshots = useOracleStore((s) => (flags.oracle ? s.liveSnapshots : null));

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!layout.showToolsButton) return null;

  // Compact live status summaries without causing extra renders
  let guardianSummary = "Planner ready";
  if (guardianSeats) {
    const vals = Object.values(guardianSeats);
    const degraded = vals.filter(
      (v) =>
        v.headlineCode === "tracking_limited" ||
        v.headlineCode === "tracking_lost" ||
        v.headlineCode === "frames_stalled" ||
        v.headlineCode === "analysis_delayed",
    ).length;
    const tracking = vals.filter((v) => v.headlineCode === "tracking").length;
    if (degraded > 0) guardianSummary = `${degraded} limited`;
    else if (tracking > 0) guardianSummary = `${tracking} tracking`;
  }

  let oracleSummary = "10m story";
  if (oracleSnapshots) {
    const comps = Object.values(oracleSnapshots).filter(
      (v) => v.overviewState === "comparison_available",
    ).length;
    if (comps > 0) oracleSummary = `${comps} trend${comps > 1 ? "s" : ""}`;
  }

  const badgeForItem = (item: Exclude<SuiteWorkspaceTool, "emergency">): string => {
    switch (item) {
      case "rewind":
        return rewindIncidentCount > 0
          ? `${rewindIncidentCount} clip${rewindIncidentCount > 1 ? "s" : ""}`
          : "Examples";
      case "guardian":
        return guardianSummary;
      case "oracle":
        return oracleSummary;
      case "sandbox":
        return "3-plan";
      case "academy":
        return "Practice";
      case "sos_qr":
        return "8 seats";
    }
  };

  return (
    <div ref={menuRef} className="relative" data-suite-tools-menu="true">
      <button
        type="button"
        data-suite-tools-trigger="true"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11.5px] font-bold transition-colors cursor-pointer ${
          open || (activeTool && activeTool !== "emergency")
            ? "border-indigo-400 bg-indigo-600 text-white shadow-2xs"
            : "border-slate-300 bg-white text-slate-800 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-800"
        }`}
      >
        <Wrench className="h-3.5 w-3.5" />
        <span>Tools</span>
        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div
          role="menu"
          data-suite-tools-popover="true"
          className="absolute left-0 z-50 mt-2 w-[310px] max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-200 bg-white p-2 shadow-xl"
        >
          {layout.groups.map((group, idx) => (
            <div
              key={group.id}
              data-suite-tools-group={group.id}
              className={idx > 0 ? "mt-2 border-t border-slate-100 pt-2" : ""}
            >
              <div className="px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500">
                {group.label}
              </div>
              <div className="space-y-1">
                {group.items.map((item) => {
                  const meta = TOOL_META[item];
                  const Icon = meta.icon;
                  const isActive = activeTool === item;
                  return (
                    <button
                      key={item}
                      type="button"
                      role="menuitem"
                      data-suite-tool-item={item}
                      onClick={() => {
                        setOpen(false);
                        openTool(item);
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition-colors cursor-pointer ${
                        isActive
                          ? "bg-indigo-50 ring-1 ring-indigo-200"
                          : "hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex min-w-0 items-start gap-2.5">
                        <span
                          className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg border ${meta.accent}`}
                        >
                          <Icon className="h-3.5 w-3.5" />
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-xs font-bold text-slate-900">
                            {meta.label}
                          </div>
                          <div className="truncate text-[10.5px] text-slate-500">
                            {meta.subtitle}
                          </div>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-slate-700">
                        {badgeForItem(item)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
