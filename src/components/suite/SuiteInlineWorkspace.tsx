"use client";

import React, { useEffect, useRef } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  ArrowLeft,
  ExternalLink,
  History,
  Loader2,
  ShieldAlert,
  X,
} from "lucide-react";
import ViewportErrorBoundary from "@/components/ViewportErrorBoundary";
import { getRuntimeSuiteFlags } from "@/lib/suite/featureRegistry";
import {
  useSuiteWorkspaceStore,
  type SuiteWorkspaceTool,
} from "@/lib/suite/useSuiteWorkspaceStore";
import { useRewindStore } from "@/lib/rewind/useRewindStore";
import { useGuardianStore } from "@/lib/guardian/useGuardianStore";
import { useOracleStore } from "@/lib/oracle/useOracleStore";
import { useEmergencyStore } from "@/lib/emergency/useEmergencyStore";
import { useAcademyStore } from "@/lib/academy/useAcademyStore";

const RewindWorkspace = dynamic(() => import("@/components/rewind/RewindWorkspace"), {
  ssr: false,
  loading: () => <ToolLoading label="WatchGuard Rewind" />,
});
const GuardianWorkspace = dynamic(() => import("@/components/guardian/GuardianWorkspace"), {
  ssr: false,
  loading: () => <ToolLoading label="Guardian Vision" />,
});
const OracleWorkspace = dynamic(() => import("@/components/oracle/OracleWorkspace"), {
  ssr: false,
  loading: () => <ToolLoading label="WatchGuard Oracle" />,
});
const EmergencyCommandPanel = dynamic(
  () => import("@/components/emergency/EmergencyCommandPanel"),
  {
    ssr: false,
    loading: () => <ToolLoading label="Emergency Command Mode" />,
  },
);
const SandboxWorkspace = dynamic(() => import("@/components/sandbox/SandboxWorkspace"), {
  ssr: false,
  loading: () => <ToolLoading label="Hospital Sandbox" />,
});
const AcademyWorkspace = dynamic(() => import("@/components/academy/AcademyWorkspace"), {
  ssr: false,
  loading: () => <ToolLoading label="WatchGuard Academy" />,
});
const SosQrCardsManager = dynamic(() => import("@/components/sos/SosQrCardsManager"), {
  ssr: false,
  loading: () => <ToolLoading label="Patient Help Codes (QR)" />,
});

function ToolLoading({ label }: { label: string }) {
  return (
    <div className="panel grid h-48 place-items-center text-xs text-slate-600">
      <span className="flex items-center gap-2">
        <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
        Loading {label}…
      </span>
    </div>
  );
}

const TOOL_LABELS: Record<SuiteWorkspaceTool, { title: string; route: string }> = {
  rewind: { title: "WatchGuard Rewind · 3D Incident Replay", route: "/rewind" },
  guardian: { title: "Guardian Vision · Signal Health & Coverage", route: "/guardian" },
  oracle: { title: "WatchGuard Oracle · Patient Trend Intelligence", route: "/oracle" },
  emergency: { title: "Emergency Command Mode", route: "/emergency" },
  sandbox: { title: "Hospital Sandbox · What-If Simulation", route: "/sandbox" },
  academy: { title: "WatchGuard Academy · Emergency Training", route: "/academy" },
  sos_qr: { title: "Silent SOS · Patient Help Codes (QR)", route: "/sos" },
};

export default function SuiteInlineWorkspace({
  liveAlertCount,
}: {
  liveAlertCount: number;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const flags = getRuntimeSuiteFlags();
  const activeTool = useSuiteWorkspaceStore((s) => s.activeTool);
  const previousTool = useSuiteWorkspaceStore((s) => s.previousTool);
  const openTool = useSuiteWorkspaceStore((s) => s.openTool);
  const closeTool = useSuiteWorkspaceStore((s) => s.closeTool);
  const returnToPreviousTool = useSuiteWorkspaceStore((s) => s.returnToPreviousTool);

  // Watch internal tool stores so cross-links inside Command/Oracle/Seat details
  // (e.g. "Open replay" calling useRewindStore.openIncident) seamlessly switch the single workspace,
  // and internal close buttons cleanly collapse the shared wrapper.
  const rewindOpen = useRewindStore((s) => (flags.rewind ? s.isOpen : false));
  const guardianOpen = useGuardianStore((s) => (flags.guardian ? s.isOpen : false));
  const oracleOpen = useOracleStore((s) => (flags.oracle ? s.isOpen : false));
  const emergencyView = useEmergencyStore((s) => (flags.emergency ? s.live.viewMode : "normal"));
  const emergencyEpisodes = useEmergencyStore((s) => (flags.emergency ? s.live.episodes : null));
  const academyOpen = useAcademyStore((s) => (flags.academy ? s.isOpen : false));

  // Sync external cross-link opens into the unified workspace controller
  useEffect(() => {
    if (rewindOpen && activeTool !== "rewind") openTool("rewind");
  }, [rewindOpen, activeTool, openTool]);

  useEffect(() => {
    if (guardianOpen && activeTool !== "guardian") openTool("guardian");
  }, [guardianOpen, activeTool, openTool]);

  useEffect(() => {
    if (oracleOpen && activeTool !== "oracle") openTool("oracle");
  }, [oracleOpen, activeTool, openTool]);

  useEffect(() => {
    if (academyOpen && activeTool !== "academy") openTool("academy");
  }, [academyOpen, activeTool, openTool]);

  const prevEmergencyExpandedForOpenRef = useRef(false);
  useEffect(() => {
    const isExp = emergencyView === "expanded";
    if (isExp && !prevEmergencyExpandedForOpenRef.current && activeTool !== "emergency") {
      // Preserve Rewind review if user intentionally opened replay from Command (M4)
      if (activeTool !== "rewind") {
        openTool("emergency");
      }
    }
    prevEmergencyExpandedForOpenRef.current = isExp;
  }, [emergencyView, activeTool, openTool]);

  // Close unified wrapper if user clicked the active tool's own Close/Back button
  const prevOpenRef = useRef({
    rewindOpen: false,
    guardianOpen: false,
    oracleOpen: false,
    academyOpen: false,
    emergencyExpanded: false,
  });
  useEffect(() => {
    const p = prevOpenRef.current;
    if (activeTool === "rewind" && p.rewindOpen && !rewindOpen) closeTool();
    if (activeTool === "guardian" && p.guardianOpen && !guardianOpen) closeTool();
    if (activeTool === "oracle" && p.oracleOpen && !oracleOpen) closeTool();
    if (activeTool === "academy" && p.academyOpen && !academyOpen) closeTool();
    if (activeTool === "emergency" && p.emergencyExpanded && emergencyView !== "expanded") {
      closeTool();
    }
    prevOpenRef.current = {
      rewindOpen,
      guardianOpen,
      oracleOpen,
      academyOpen,
      emergencyExpanded: emergencyView === "expanded",
    };
  }, [activeTool, rewindOpen, guardianOpen, oracleOpen, academyOpen, emergencyView, closeTool]);

  // Scroll workspace smoothly into view when switching from closed -> open
  const prevActiveRef = useRef<SuiteWorkspaceTool | null>(null);
  useEffect(() => {
    if (activeTool && prevActiveRef.current === null) {
      requestAnimationFrame(() => {
        containerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
    prevActiveRef.current = activeTool;
  }, [activeTool]);

  // Escape closes focused workspace when no modal dialog is open
  useEffect(() => {
    if (!activeTool) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      if (containerRef.current && containerRef.current.contains(document.activeElement)) {
        e.preventDefault();
        closeTool();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [activeTool, closeTool]);

  const activeCriticalSeats = emergencyEpisodes
    ? Object.values(emergencyEpisodes)
        .filter((ep) => ep.phase === "critical_active")
        .map((ep) => ep.seatId)
    : [];

  if (!activeTool) return null;

  const meta = TOOL_LABELS[activeTool];

  return (
    <div
      ref={containerRef}
      data-suite-inline-workspace="true"
      data-suite-active-tool={activeTool}
      className="scroll-mt-16 space-y-2.5"
    >
      {/* M2 Pinned Command Strip: stays visible while inspecting another tool (e.g. Rewind/Oracle) */}
      {flags.emergency && activeTool !== "emergency" && activeCriticalSeats.length > 0 && (
        <div
          data-suite-pinned-command-strip="true"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-rose-400 bg-rose-50 px-3.5 py-2 text-xs text-rose-950 shadow-xs"
        >
          <div className="flex items-center gap-2 font-bold">
            <ShieldAlert className="h-4 w-4 shrink-0 text-rose-600" />
            <span>
              Pinned Command · Active Code Blue on{" "}
              <strong className="font-mono">{activeCriticalSeats.join(", ")}</strong>
            </span>
          </div>
          <button
            type="button"
            onClick={() => openTool("emergency")}
            className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-rose-700 cursor-pointer"
          >
            Return to Command
          </button>
        </div>
      )}

      {/* Shared Single-Workspace Chrome (Back to ward · Previous tool · Dedicated route) */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            data-suite-back-to-ward="true"
            onClick={closeTool}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-bold text-slate-700 hover:border-sky-300 hover:bg-sky-50 hover:text-sky-800 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to ward
          </button>
          <span className="font-display font-bold text-slate-900">{meta.title}</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {previousTool && previousTool !== activeTool && (
            <button
              type="button"
              data-suite-previous-tool="true"
              onClick={returnToPreviousTool}
              className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-bold text-indigo-800 hover:bg-indigo-100 cursor-pointer"
            >
              <History className="h-3 w-3" />
              Back to {TOOL_LABELS[previousTool].title.split(" · ")[0]}
            </button>
          )}
          <Link
            href={meta.route}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:border-sky-300 hover:text-sky-700"
          >
            Full page
            <ExternalLink className="h-3 w-3" />
          </Link>
          <button
            type="button"
            aria-label="Close active workspace"
            onClick={closeTool}
            className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Active Tool Body (1 focused secondary workspace, error-isolated) */}
      <ViewportErrorBoundary
        key={`suite-tool-${activeTool}`}
        title={meta.title}
        onFallbackToSim={closeTool}
      >
        {activeTool === "rewind" && <RewindWorkspace />}
        {activeTool === "guardian" && <GuardianWorkspace />}
        {activeTool === "oracle" && <OracleWorkspace />}
        {activeTool === "emergency" && <EmergencyCommandPanel />}
        {activeTool === "sandbox" && (
          <SandboxWorkspace
            liveAlertCount={liveAlertCount}
            onReturnToWard={closeTool}
          />
        )}
        {activeTool === "academy" && (
          <AcademyWorkspace
            liveWardAlertCount={liveAlertCount}
            onReturnToWard={closeTool}
          />
        )}
        {activeTool === "sos_qr" && (
          <div className="panel p-4">
            <SosQrCardsManager />
          </div>
        )}
      </ViewportErrorBoundary>
    </div>
  );
}
