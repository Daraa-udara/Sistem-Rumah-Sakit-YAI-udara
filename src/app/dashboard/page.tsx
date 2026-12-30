"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Bot,
  Box,
  Camera,
  Film,
  Layers,
  LayoutGrid,
  Loader2,
  Sigma,
} from "lucide-react";
import { wardEngine } from "@/lib/wardEngine";
import { useWardStore } from "@/store/useWardStore";
import { isAlertStatus } from "@/lib/status";
import type { SourceMode } from "@/lib/types";
import KpiStrip from "@/components/KpiStrip";
import SeatTelemetry from "@/components/SeatTelemetry";
import TriageQueuePanel from "@/components/TriageQueuePanel";
import TriageCopilotPanel from "@/components/TriageCopilotPanel";
import ClinicalAuditLog from "@/components/ClinicalAuditLog";
import SimulationBoard, { SimulationAnalytics } from "@/components/SimulationBoard";
import ViewportErrorBoundary from "@/components/ViewportErrorBoundary";
import { ModuleIcon, moduleAccentClasses } from "@/components/ModulePageHeader";
import { getEnabledWatchGuardModules } from "@/lib/modulesCatalog";
import { getRuntimeSuiteFlags } from "@/lib/suite/featureRegistry";
import { useSuiteWorkspaceStore } from "@/lib/suite/useSuiteWorkspaceStore";
import SuiteToolsMenu from "@/components/suite/SuiteToolsMenu";
import SuiteCommandPill from "@/components/suite/SuiteCommandPill";
import SuiteInlineWorkspace from "@/components/suite/SuiteInlineWorkspace";
import SosEntryPill from "@/components/sos/SosEntryPill";
import { rewindBridge } from "@/lib/rewind/bridge";
import { guardianBridge } from "@/lib/guardian/bridge";
import { oracleBridge } from "@/lib/oracle/bridge";
import { emergencyBridge } from "@/lib/emergency/bridge";
import { useSosStaffStore } from "@/lib/sos/useSosStaffStore";

const SosStaffInbox = dynamic(() => import("@/components/sos/SosStaffInbox"), {
  ssr: false,
});

const MathInspector = dynamic(() => import("@/components/MathInspector"), {
  ssr: false,
  loading: () => (
    <div className="panel grid h-48 place-items-center text-xs text-slate-500">
      Loading Clinical Math Inspector…
    </div>
  ),
});

const ClinicalVisionMonitor = dynamic(
  () => import("@/components/ClinicalVisionMonitor"),
  {
    ssr: false,
    loading: () => (
      <div className="grid aspect-video place-items-center rounded-2xl border border-slate-200 bg-slate-50 text-sm text-slate-600">
        <span className="flex items-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin text-sky-600" />
          Loading MediaPipe FaceLandmarker + PoseLandmarker…
        </span>
      </div>
    ),
  },
);

const DashboardScene3D = dynamic(
  () =>
    import("@/components/three/DioramaClientWrapper").then((m) => ({
      default: m.DashboardScene3D,
    })),
  {
    ssr: false,
    loading: () => (
      <div className="grid h-[480px] place-items-center rounded-2xl border border-slate-200 bg-slate-50 text-sm text-slate-600">
        <span className="flex items-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin text-sky-600" />
          Loading 3D Hospital Waiting Room…
        </span>
      </div>
    ),
  },
);

const MODES: { id: SourceMode; label: string; icon: typeof Film; hint: string }[] = [
  { id: "sim", label: "2D Simulation", icon: LayoutGrid, hint: "Interactive 2D waiting room floor map" },
  { id: "demo", label: "Demo CCTV", icon: Film, hint: "Hospital sample CCTV clips + AI HUD" },
  { id: "webcam", label: "Live Camera", icon: Camera, hint: "Real-time webcam / mobile camera AI" },
  { id: "scene3d", label: "3D Scene", icon: Box, hint: "Interactive 3D Hospital Waiting Room" },
];

type LowerTab = "triage" | "math" | "copilot" | "audit";

export default function DashboardPage() {
  const source = useWardStore((s) => s.source);
  const seats = useWardStore((s) => s.seats);
  const activeAlerts = seats.filter((seat) => isAlertStatus(seat.status)).length;
  const codeBlueSeats = seats.filter((seat) => seat.status === "CRITICAL_FAINT");
  const auditCount = useWardStore((s) => s.audit.length);
  const [lowerTab, setLowerTab] = useState<LowerTab>("triage");

  const flags = getRuntimeSuiteFlags();
  const rewindEnabled = flags.rewind;
  const guardianEnabled = flags.guardian;
  const oracleEnabled = flags.oracle;
  const emergencyEnabled = flags.emergency;
  const sosEnabled = flags.sos;
  const sosDrawerOpen = useSosStaffStore((s) => (sosEnabled ? s.drawerOpen : false));
  const sosUnseenUrgent = useSosStaffStore((s) =>
    sosEnabled ? s.summary.unacknowledgedUrgentCount : 0,
  );
  const interruptionNotice = useSuiteWorkspaceStore((s) => s.interruptionNotice);
  const prevCodeBlueIdsRef = useRef<string[] | null>(null);
  const prevUrgentSosRef = useRef<number>(0);
  const enabledModules = getEnabledWatchGuardModules();

  // M4 Interruption Coordinator: genuinely NEW operational Code Blue pauses Sandbox/Academy/demos
  // and surfaces Command (deferring layout shift if a modal or text field is active).
  useEffect(() => {
    const currentIds = codeBlueSeats.map((s) => s.id);
    if (prevCodeBlueIdsRef.current === null) {
      prevCodeBlueIdsRef.current = currentIds;
      return;
    }
    const prevSet = new Set(prevCodeBlueIdsRef.current);
    const newlyCritical = currentIds.find((id) => !prevSet.has(id));
    prevCodeBlueIdsRef.current = currentIds;
    if (newlyCritical) {
      const hasBlockingModal =
        typeof document !== "undefined" &&
        Boolean(document.querySelector('[role="dialog"][aria-modal="true"]'));
      useSuiteWorkspaceStore.getState().handleOperationalCodeBlueInterruption({
        seatId: newlyCritical,
        deferLayoutShift: hasBlockingModal,
      });
    }
  }, [codeBlueSeats]);

  // M4 Interruption Coordinator: newly arrived urgent Patient Request pauses obscuring exercises
  useEffect(() => {
    if (!sosEnabled) return;
    if (sosUnseenUrgent > prevUrgentSosRef.current) {
      const urgentSeat = useSosStaffStore
        .getState()
        .requests.find(
          (r) =>
            r.status !== "CLOSED" &&
            r.urgent &&
            r.acknowledgedNeedVersion < r.needVersion,
        )?.seatId;
      useSuiteWorkspaceStore.getState().handleUrgentSosInterruption({
        seatId: urgentSeat,
        count: sosUnseenUrgent,
      });
    }
    prevUrgentSosRef.current = sosUnseenUrgent;
  }, [sosEnabled, sosUnseenUrgent]);

  // Keep lightweight background recorders synced while clinician uses the Command Center
  // so opening Rewind, Guardian, Oracle, or Command already has live session telemetry.
  useEffect(() => {
    if (rewindEnabled) rewindBridge.activateDashboard(useWardStore.getState().seats);
    if (guardianEnabled) guardianBridge.activateDashboard();
    if (oracleEnabled) oracleBridge.activateDashboard();
    if (emergencyEnabled) emergencyBridge.activateDashboard();
  }, [rewindEnabled, guardianEnabled, oracleEnabled, emergencyEnabled]);

  const switchMode = (m: SourceMode) => {
    if (m !== source) wardEngine.setSource(m);
  };

  return (
    <div className="mx-auto max-w-[1560px] space-y-4 p-3.5 pb-16 md:p-5">
      {/* M2 Top Operational Action Bar: Independent Patient Requests + Command entry points (zero extra KPI row) */}
      {(sosEnabled || emergencyEnabled) && (
        <div
          data-suite-header-actions="true"
          className="flex flex-wrap items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <span className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
              WATCHGUARD HOSPITAL · OPERATIONAL WARD
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {sosEnabled && <SosEntryPill />}
            {emergencyEnabled && <SuiteCommandPill />}
          </div>
        </div>
      )}

      {/* 4 Clean High-Signal KPI Cards */}
      <KpiStrip />

      {/* M4 Pointer-Safe Interruption Strip (when an operational Code Blue or Urgent SOS pauses an exercise) */}
      {interruptionNotice && (
        <div
          data-suite-interruption-notice="true"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs text-amber-950"
        >
          <span className="font-semibold">{interruptionNotice.message}</span>
          <button
            type="button"
            onClick={() => useSuiteWorkspaceStore.getState().dismissInterruptionNotice()}
            className="rounded-md border border-amber-300 bg-white px-2 py-0.5 text-[11px] font-bold text-amber-900 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Slim, Unobtrusive Code Blue Quick Bar (only when an actual Code Blue is active) */}
      {emergencyEnabled && codeBlueSeats.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50/90 px-3.5 py-2 text-xs text-rose-950 shadow-2xs">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>
              Active Code Blue on{" "}
              <strong className="font-mono">
                {codeBlueSeats.map((s) => s.id).join(", ")}
              </strong>
            </span>
          </div>
          <button
            type="button"
            onClick={() => useSuiteWorkspaceStore.getState().openTool("emergency")}
            className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1 text-[11px] font-bold text-white transition-colors hover:bg-rose-700 cursor-pointer"
          >
            Open Emergency Command
            <ArrowRight className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* Persistent Unacknowledged Urgent Patient Request Bar (visible even when inbox is collapsed!) */}
      {sosEnabled && sosUnseenUrgent > 0 && !sosDrawerOpen && (
        <div
          data-sos-dashboard-urgent-bar="true"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-rose-400 bg-rose-50 px-3.5 py-2 text-xs text-rose-950 shadow-2xs"
        >
          <div className="flex items-center gap-2 font-bold">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>
              {sosUnseenUrgent} unacknowledged urgent Patient Request{sosUnseenUrgent > 1 ? "s" : ""} (Patient button)
            </span>
          </div>
          <button
            type="button"
            onClick={() => useSosStaffStore.getState().setDrawerOpen(true)}
            className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-rose-700 cursor-pointer"
          >
            Open Patient Requests
            <ArrowRight className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* Non-Blocking Patient Requests Inbox Drawer (when toggled from Live Seat Status header) */}
      {sosEnabled && sosDrawerOpen && (
        <SosStaffInbox
          variant="drawer"
          defaultDemoRole="frontdesk"
          onCloseDrawer={() => useSosStaffStore.getState().setDrawerOpen(false)}
        />
      )}

      {/* Primary Workspace: Clean 4-Mode Vision Stage (Left) + Calm Seat Status Grid (Right) */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_410px]">
        <section className="panel min-w-0 p-3.5 sm:p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-sky-500" />
              <h1 className="panel-title">Waiting Room Monitor</h1>
              <SuiteToolsMenu />
            </div>

            {/* Clean 4-Mode Switcher Only — Zero Extra Clutter */}
            <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1">
              {MODES.map(({ id, label, icon: Icon, hint }) => {
                const active = source === id;
                return (
                  <button
                    key={id}
                    title={hint}
                    onClick={() => switchMode(id)}
                    className={`relative flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11.5px] font-bold transition-colors ${
                      active ? "text-white" : "text-slate-600 hover:text-slate-950"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="vision-mode-pill"
                        transition={{ type: "spring", stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-lg bg-sky-600 shadow-xs"
                      />
                    )}
                    <Icon className="relative z-10 h-3.5 w-3.5" />
                    <span className="relative z-10">{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {source === "sim" && <SimulationBoard />}
          {source === "demo" && (
            <ViewportErrorBoundary
              key="boundary-demo"
              title="Demo CCTV Vision Engine"
              onFallbackToSim={() => switchMode("sim")}
            >
              <ClinicalVisionMonitor key="demo" mode="demo" />
            </ViewportErrorBoundary>
          )}
          {source === "webcam" && (
            <ViewportErrorBoundary
              key="boundary-webcam"
              title="Live Clinical Camera"
              onFallbackToSim={() => switchMode("sim")}
            >
              <ClinicalVisionMonitor key="webcam" mode="webcam" />
            </ViewportErrorBoundary>
          )}
          {source === "scene3d" && (
            <ViewportErrorBoundary
              key="boundary-scene3d"
              title="3D Hospital Waiting Room"
              onFallbackToSim={() => switchMode("sim")}
            >
              <DashboardScene3D />
            </ViewportErrorBoundary>
          )}
        </section>

        <SeatTelemetry layout="side" />
      </div>

      {/* M2 Single Focused Inline Workspace (lazily renders 1 active tool below the still-mounted monitor) */}
      <SuiteInlineWorkspace liveAlertCount={activeAlerts} />

      {/* Organized Lower Clinical Operations Tabs */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-2xs">
            {(
              [
                {
                  id: "triage" as const,
                  label: "Frontdesk Alerts & Biometrics",
                  icon: Activity,
                  badge: activeAlerts > 0 ? String(activeAlerts) : null,
                  badgeClass: "bg-rose-600 text-white",
                },
                {
                  id: "math" as const,
                  label: "Math Inspector",
                  icon: Sigma,
                  badge: "KaTeX",
                  badgeClass: "bg-sky-100 text-sky-700",
                },
                {
                  id: "copilot" as const,
                  label: "AI Triage Copilot",
                  icon: Bot,
                  badge: "Gemini",
                  badgeClass: "bg-violet-100 text-violet-700",
                },
                {
                  id: "audit" as const,
                  label: "Surge A/B & Audit Log",
                  icon: BarChart3,
                  badge: String(auditCount),
                  badgeClass: "bg-slate-200 text-slate-700",
                },
              ]
            ).map(({ id, label, icon: Icon, badge, badgeClass }) => {
              const active = lowerTab === id;
              return (
                <button
                  key={id}
                  onClick={() => setLowerTab(id)}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                    active
                      ? "bg-sky-600 text-white shadow-2xs"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{label}</span>
                  {badge && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none ${
                        active ? "bg-white/20 text-white" : badgeClass
                      }`}
                    >
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {lowerTab === "triage" && <TriageQueuePanel />}

        {lowerTab === "math" && <MathInspector />}

        {lowerTab === "copilot" && (
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_420px]">
            <TriageCopilotPanel />
            <ClinicalAuditLog />
          </div>
        )}

        {lowerTab === "audit" && (
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_420px]">
            <SimulationAnalytics />
            <ClinicalAuditLog />
          </div>
        )}
      </div>

      {/* Dedicated Specialized AI Modules Directory Strip (keeps Command Center uncluttered) */}
      {enabledModules.length > 0 && (
        <section className="panel p-4 space-y-3" data-dashboard-modules-strip="true">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-sky-600" />
              <h2 className="panel-title">Specialized AI Modules (Dedicated Pages)</h2>
            </div>
            <Link
              href="/modules"
              className="inline-flex items-center gap-1 text-xs font-bold text-sky-700 hover:text-sky-800"
            >
              View all modules &amp; guides
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {enabledModules.map((mod) => {
              const styles = moduleAccentClasses(mod.accent);
              return (
                <Link
                  key={mod.id}
                  href={mod.href}
                  className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-3 transition-all hover:border-sky-300 hover:bg-white hover:shadow-xs"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span className={`grid h-7 w-7 place-items-center rounded-lg border ${styles.iconBg}`}>
                        <ModuleIcon id={mod.id} className="h-3.5 w-3.5" />
                      </span>
                      <span className="text-xs font-bold text-slate-900 group-hover:text-sky-700">
                        {mod.shortName}
                      </span>
                    </div>
                    <p className="text-[11px] leading-snug text-slate-600">{mod.category}</p>
                  </div>
                  <div className="mt-2.5 inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700">
                    Open page
                    <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
