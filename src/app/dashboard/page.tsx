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

const ClinicalVisionMonitor = dynamic(
  () => import("@/components/ClinicalVisionMonitor"),
  {
    ssr: false,
    loading: () => (
      <div className="grid aspect-video place-items-center rounded-2xl border border-cyan-400/25 bg-[#03060D] text-sm text-cyan-200">
        <span className="flex items-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin text-[#00F0FF]" />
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
      <div className="grid h-[480px] place-items-center rounded-2xl border border-cyan-400/25 bg-[#03060D] text-sm text-cyan-200">
        <span className="flex items-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin text-[#B537F2]" />
          Loading High-Neon 3D Hospital Waiting Room…
        </span>
      </div>
    ),
  },
);

const MODES: { id: SourceMode; label: string; icon: typeof Film; hint: string }[] = [
  { id: "sim", label: "2D Simulation", icon: LayoutGrid, hint: "Mode 1 · Interactive 2D cyber-grid waiting room" },
  { id: "demo", label: "Demo CCTV", icon: Film, hint: "Mode 2 · Hospital sample CCTV clips + AI HUD" },
  { id: "webcam", label: "Live Camera", icon: Camera, hint: "Mode 3 · Real-time webcam / mobile camera AI" },
  { id: "scene3d", label: "3D Scene", icon: Box, hint: "Mode 4 · Interactive High-Neon 3D Waiting Room" },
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
          <h1 className="font-display text-base font-bold tracking-tight text-white sm:text-xl">
            Hospital Waiting Room{" "}
            <span className="text-[#00F0FF] glow-cyan">AI Patient-Safety Command Center</span>
          </h1>
          <p className="text-[11px] text-slate-400">
            MediaPipe Face &amp; Pose Edge Vision · 3D Emissive Waiting Room Twin · Gemini Flash HITL Nurse Triage
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="chip border border-cyan-400/35 bg-[#050C1C] text-cyan-200">
            <span className="h-2 w-2 animate-pulse rounded-full bg-[#00FF9D] shadow-[0_0_8px_#00FF9D]" />
            {source === "sim"
              ? "Mode 1 · 2D Waiting Simulation"
              : source === "demo"
                ? "Mode 2 · Hospital Demo CCTV"
                : source === "webcam"
                  ? "Mode 3 · Live Clinical Camera"
                  : "Mode 4 · 3D Interactive Waiting Room"}
          </span>
          <span className="chip border border-[#FFB800]/45 bg-[#FFB800]/14 text-[#FFB800]">
            Timer: {timeWarpMode === "JUDGE_5S" ? "Judge 5s Warp" : "Real 5m (300s)"}
          </span>
        </div>
      </div>

      {/* 6-Card High-Neon KPI Strip */}
      <KpiStrip />

      {/* Primary Row: 4-Mode Edge Clinical Vision Engine (Left) + Live Seat Telemetry (Right) */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_390px] xl:grid-cols-[minmax(0,1fr)_470px] 2xl:grid-cols-[minmax(0,1fr)_520px]">
        <section className="panel min-w-0 p-3.5 sm:p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[#00F0FF] shadow-[0_0_10px_#00F0FF]" />
              <h2 className="panel-title">Edge Clinical Vision Engine</h2>
            </div>

            {/* 4-Mode Animated High-Neon Switcher */}
            <div className="flex flex-wrap items-center gap-1 rounded-xl border border-cyan-400/25 bg-[#040914] p-1">
              {MODES.map(({ id, label, icon: Icon, hint }) => {
                const active = source === id;
                return (
                  <button
                    key={id}
                    title={hint}
                    onClick={() => switchMode(id)}
                    className={`relative flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                      active ? "text-[#03060D]" : "text-slate-400 hover:text-white"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="neon-vision-mode"
                        transition={{ type: "spring", stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-lg bg-gradient-to-r from-[#00F0FF] to-[#00FF9D] shadow-[0_0_16px_rgba(0,240,255,0.55)]"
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
          {source === "demo" && <ClinicalVisionMonitor key="demo" mode="demo" />}
          {source === "webcam" && <ClinicalVisionMonitor key="webcam" mode="webcam" />}
          {source === "scene3d" && <DashboardScene3D />}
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
