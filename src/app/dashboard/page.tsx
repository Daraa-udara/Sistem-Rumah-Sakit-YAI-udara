"use client";

import dynamic from "next/dynamic";
import { motion } from "framer-motion";
import { Box, Camera, Film, LayoutGrid, Loader2 } from "lucide-react";
import { wardEngine } from "@/lib/wardEngine";
import { useWardStore } from "@/store/useWardStore";
import type { SourceMode } from "@/lib/types";
import KpiStrip from "@/components/KpiStrip";
import SeatTelemetry from "@/components/SeatTelemetry";
import TriageQueuePanel from "@/components/TriageQueuePanel";
import TriageCopilotPanel from "@/components/TriageCopilotPanel";
import ClinicalAuditLog from "@/components/ClinicalAuditLog";
import SimulationBoard, { SimulationAnalytics } from "@/components/SimulationBoard";
import ViewportErrorBoundary from "@/components/ViewportErrorBoundary";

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
  { id: "sim", label: "2D Simulation", icon: LayoutGrid, hint: "Mode 1 · Interactive 2D waiting room floor map" },
  { id: "demo", label: "Demo CCTV", icon: Film, hint: "Mode 2 · Hospital sample CCTV clips + AI HUD" },
  { id: "webcam", label: "Live Camera", icon: Camera, hint: "Mode 3 · Real-time webcam / mobile camera AI" },
  { id: "scene3d", label: "3D Scene", icon: Box, hint: "Mode 4 · Interactive 3D Hospital Waiting Room" },
];

export default function DashboardPage() {
  const source = useWardStore((s) => s.source);
  const timeWarpMode = useWardStore((s) => s.settings.timeWarpMode);

  const switchMode = (m: SourceMode) => {
    if (m !== source) wardEngine.setSource(m);
  };

  return (
    <div className="mx-auto max-w-[1620px] space-y-4 p-3.5 pb-14 md:p-4">
      {/* Top Status Heading */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="font-display text-base font-bold tracking-tight text-slate-900 sm:text-xl">
            Hospital Waiting Room{" "}
            <span className="text-sky-600">AI Patient-Safety Command Center</span>
          </h1>
          <p className="text-[11.5px] text-slate-500">
            MediaPipe Face &amp; Pose Edge Vision · 3D Waiting Room Digital Twin · Gemini Flash HITL Nurse Triage
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="chip border border-slate-200 bg-white text-slate-700 shadow-2xs">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
            {source === "sim"
              ? "Mode 1 · 2D Waiting Simulation"
              : source === "demo"
                ? "Mode 2 · Hospital Demo CCTV"
                : source === "webcam"
                  ? "Mode 3 · Live Clinical Camera"
                  : "Mode 4 · 3D Interactive Waiting Room"}
          </span>
          <span className="chip border border-amber-300 bg-amber-50 text-amber-800">
            Timer: {timeWarpMode === "JUDGE_5S" ? "Judge 5s Warp" : "Real 5m (300s)"}
          </span>
        </div>
      </div>

      {/* 6-Card Clinical KPI Strip */}
      <KpiStrip />

      {/* Primary Row: 4-Mode Edge Clinical Vision Engine (Left) + Live Seat Telemetry (Right) */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_390px] xl:grid-cols-[minmax(0,1fr)_470px] 2xl:grid-cols-[minmax(0,1fr)_520px]">
        <section className="panel min-w-0 p-3.5 sm:p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-sky-500" />
              <h2 className="panel-title">Edge Clinical Vision Engine</h2>
            </div>

            {/* 4-Mode Clean Clinical Switcher */}
            <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1">
              {MODES.map(({ id, label, icon: Icon, hint }) => {
                const active = source === id;
                return (
                  <button
                    key={id}
                    title={hint}
                    onClick={() => switchMode(id)}
                    className={`relative flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                      active ? "text-white" : "text-slate-600 hover:text-slate-950"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="neon-vision-mode"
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

      {/* Secondary Row: Surge A/B + Frontdesk Triage Queue (Left) + Gemini Copilot & Audit Chain (Right) */}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_440px]">
        <div className="min-w-0 space-y-4">
          {source === "sim" && <SimulationAnalytics />}
          <TriageQueuePanel />
        </div>

        <div className="space-y-4">
          <TriageCopilotPanel />
          <ClinicalAuditLog />
        </div>
      </div>
    </div>
  );
}
