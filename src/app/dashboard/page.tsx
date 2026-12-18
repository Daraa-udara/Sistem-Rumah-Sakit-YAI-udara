"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { motion } from "framer-motion";
import {
  Activity,
  BarChart3,
  Bot,
  Box,
  Camera,
  Film,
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
  const activeAlerts = useWardStore(
    (s) => s.seats.filter((seat) => isAlertStatus(seat.status)).length,
  );
  const auditCount = useWardStore((s) => s.audit.length);
  const [lowerTab, setLowerTab] = useState<LowerTab>("triage");

  const switchMode = (m: SourceMode) => {
    if (m !== source) wardEngine.setSource(m);
  };

  return (
    <div className="mx-auto max-w-[1560px] space-y-4 p-3.5 pb-14 md:p-5">
      {/* 4 Clean High-Signal KPI Cards */}
      <KpiStrip />

      {/* Primary Workspace: 4-Mode Vision Stage (Left) + Clean Seat Status Grid (Right) */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_410px]">
        <section className="panel min-w-0 p-3.5 sm:p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-sky-500" />
              <h1 className="panel-title">Waiting Room Monitor</h1>
            </div>

            {/* 4-Mode Clean Switcher */}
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

      {/* Organized Lower Clinical Operations Tabs (Zero Wall-of-Widgets Overload) */}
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
    </div>
  );
}
