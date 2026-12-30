"use client";

import { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Flame,
  Hand,
  HeartPulse,
  Moon,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Stethoscope,
  Users,
  X,
  Zap,
} from "lucide-react";
import { wardEngine } from "@/lib/wardEngine";
import { sendWardCommand, useWardStore } from "@/store/useWardStore";
import { isHospitalSandboxEnabled } from "@/lib/sandbox/config";
import { getStatusMeta } from "@/lib/status";
import { formatClock } from "@/lib/clinicalMath";
import {
  SIM_SPEEDS,
  SURGE_MS,
  SURGE_PRESETS,
  SURGE_PRESET_LABEL,
  speedHint,
  surgePhaseLabel,
} from "@/lib/simulation";
import type {
  ClinicalScenarioEvent,
  SimStats,
  SurgeAssumptions,
  SurgePreset,
} from "@/lib/types";
import WaitingRoomScene2D, { toSceneRoi } from "./WaitingRoomScene2D";
import TriageChart from "./TriageChart";

const SCENARIO_ACTIONS: {
  ev: ClinicalScenarioEvent;
  label: string;
  tone: string;
  icon: typeof HeartPulse;
}[] = [
  { ev: "spawn_safe", label: "Normal Conscious (Safe)", tone: "text-emerald-700 hover:bg-emerald-50", icon: CheckCircle2 },
  { ev: "trigger_sleeping", label: "Sleeping >5m Alert", tone: "text-amber-700 hover:bg-amber-50", icon: Moon },
  { ev: "trigger_pain", label: "Acute Pain / Grimace", tone: "text-orange-700 hover:bg-orange-50", icon: Flame },
  { ev: "trigger_faint", label: "Sudden Faint (Code Blue)", tone: "text-rose-700 hover:bg-rose-50 font-bold", icon: AlertTriangle },
  { ev: "dispatch_nurse", label: "Dispatch Nurse → Doctor", tone: "text-violet-700 hover:bg-violet-50 font-bold", icon: Stethoscope },
  { ev: "mark_checked", label: "Mark Checked (Sleeping)", tone: "text-sky-700 hover:bg-sky-50", icon: Activity },
];

const SLIDERS: {
  key: Exclude<keyof SurgeAssumptions, "preset">;
  label: string;
  min: number;
  max: number;
  step: number;
  unit: string;
}[] = [
  { key: "nurses", label: "Triage nurses on shift", min: 1, max: 6, step: 1, unit: "" },
  { key: "doctors", label: "Emergency doctor bays", min: 1, max: 4, step: 1, unit: "" },
  { key: "manualNoticeSec", label: "Manual visual notice lag", min: 45, max: 320, step: 15, unit: "s" },
  { key: "aiNoticeSec", label: "WatchGuard AI alert latency", min: 2, max: 12, step: 1, unit: "s" },
  { key: "codeBlueSlaSec", label: "Code Blue response SLA", min: 15, max: 60, step: 5, unit: "s" },
];

function popoverPlacement(roi: { x: number; y: number; w: number; h: number }): React.CSSProperties {
  const pct = (v: number) => `${v.toFixed(1)}%`;
  const rightSide = roi.x + roi.w / 2 > 0.5;
  const vars: Record<string, string> = rightSide
    ? { "--pr": pct(Math.max(2, (1 - roi.x) * 100)) }
    : { "--pl": pct(Math.min(68, (roi.x + roi.w) * 100)) };
  if (roi.y > 0.5) vars["--pb"] = pct(Math.max(2, (1 - roi.y - roi.h) * 100));
  else vars["--pt"] = pct(Math.max(2, roi.y * 100));
  return vars as React.CSSProperties;
}

function CompareMatrix({ ai, manual }: { ai: SimStats; manual: SimStats }) {
  const slaPct = (s: SimStats) => (s.slaTotal ? `${Math.round((s.slaMet / s.slaTotal) * 100)}%` : "–");
  const rows = [
    { label: "Avg Detection Latency", a: ai.avgResponseSec ? `${ai.avgResponseSec}s` : "–", m: manual.avgResponseSec ? `${manual.avgResponseSec}s` : "–" },
    { label: "Code Blue SLA Compliance", a: slaPct(ai), m: slaPct(manual) },
    { label: "Code Blues Caught Early", a: String(ai.codeBluesCaught), m: String(manual.codeBluesCaught) },
    { label: "Acute Pain Escalations", a: String(ai.painCaught), m: String(manual.painCaught) },
    { label: "Sleeping Wellness Checks", a: String(ai.sleepChecked), m: String(manual.sleepChecked) },
    { label: "Missed Code Blue SLAs", a: String(ai.escalationsMissed), m: String(manual.escalationsMissed) },
  ];

  const savedSec = Math.max(0, Math.round(manual.avgResponseSec - ai.avgResponseSec));

  return (
    <div className="panel-subtle p-3.5">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <span className="panel-title">Live A/B Comparison · Identical Clinical Events</span>
        <span className="chip border border-emerald-200 bg-emerald-50 text-emerald-700">
          <Zap className="h-3 w-3" />
          {savedSec > 0 ? `${savedSec}s faster nurse arrival` : "Ready to benchmark"}
        </span>
      </div>
      <div className="divide-y divide-slate-200 text-[11px]">
        <div className="grid grid-cols-[1fr_110px_110px] py-1.5 font-mono text-[10px] uppercase tracking-wider text-slate-500">
          <span>Sim {formatClock(ai.simMs)}</span>
          <span className="text-right font-bold text-sky-700">With WatchGuard AI</span>
          <span className="text-right font-semibold text-orange-600">Manual Watch</span>
        </div>
        {rows.map((r) => (
          <div key={r.label} className="grid grid-cols-[1fr_110px_110px] items-center py-1.5">
            <span className="text-slate-700">{r.label}</span>
            <span className="text-right font-mono font-bold text-emerald-700">{r.a}</span>
            <span className="text-right font-mono text-slate-600">{r.m}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function SimulationBoard() {
  const seats = useWardStore((s) => s.seats);
  const clock = useWardStore((s) => s.clock);
  const sim = useWardStore((s) => s.sim);
  const settings = useWardStore((s) => s.settings);
  const selectedSeatId = useWardStore((s) => s.selectedSeatId);
  const selectSeat = useWardStore((s) => s.selectSeat);
  const updateSettings = useWardStore((s) => s.updateSettings);

  const [popoverSeatId, setPopoverSeatId] = useState<string | null>(null);
  const [controlsOpen, setControlsOpen] = useState(false);

  const shown = sim.aiMode ? sim.ai : sim.manual;
  const speed = settings.demoSpeed;
  const surge = settings.surge;
  const pct = Math.round(shown.surgeProgress * 100);
  const staffFull = shown.nursesTotal > 0 && shown.nursesBusy >= shown.nursesTotal;

  const setSurgePatch = (patch: Partial<SurgeAssumptions>) =>
    updateSettings({ surge: { ...surge, ...patch } });

  return (
    <div className="space-y-2.5">
      {/* Single Clean Primary Toolbar */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          className={`${sim.running ? "btn-ghost" : "btn-primary"} !px-3.5 !py-1.5 !text-xs`}
          onClick={() => wardEngine.setSimRunning(!sim.running)}
        >
          {sim.running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          {sim.running ? "Pause Sim" : "Run Simulation"}
        </button>

        <button
          className="btn-ghost !px-2.5 !py-1.5 !text-xs"
          onClick={() => wardEngine.resetSim()}
          title="Reset simulation"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset
        </button>

        {/* AI vs Manual Comparison Toggle */}
        <div className="flex items-center gap-0.5 rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-bold">
          <button
            onClick={() => wardEngine.setSimAiMode(true)}
            className={`relative flex items-center gap-1 rounded-lg px-2.5 py-1 transition-colors ${
              sim.aiMode ? "text-white" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {sim.aiMode && (
              <motion.span
                layoutId="sim-world-pill"
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
                className="absolute inset-0 rounded-lg bg-emerald-600 shadow-2xs"
              />
            )}
            <Sparkles className="relative z-10 h-3 w-3" />
            <span className="relative z-10">With AI</span>
          </button>
          <button
            onClick={() => wardEngine.setSimAiMode(false)}
            className={`relative flex items-center gap-1 rounded-lg px-2.5 py-1 transition-colors ${
              !sim.aiMode ? "text-white" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {!sim.aiMode && (
              <motion.span
                layoutId="sim-world-pill"
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
                className="absolute inset-0 rounded-lg bg-orange-600 shadow-2xs"
              />
            )}
            <Hand className="relative z-10 h-3 w-3" />
            <span className="relative z-10">Manual</span>
          </button>
        </div>

        {/* Collapsible Advanced Controls & Scenario Injector */}
        <button
          onClick={() => setControlsOpen((v) => !v)}
          className={`ml-auto inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
            controlsOpen
              ? "border-sky-500 bg-sky-50 text-sky-700"
              : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          Demo Controls
          <ChevronDown
            className={`h-3.5 w-3.5 transition-transform duration-150 ${controlsOpen ? "rotate-180" : ""}`}
          />
        </button>
      </div>

      {/* Collapsible Demo Controls (Wave, Speed, Quick Test Injector, Sliders) */}
      <AnimatePresence initial={false}>
        {controlsOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="panel-subtle space-y-3 p-3">
              <div className="flex flex-wrap items-center gap-3">
                {/* Speed */}
                <div className="flex items-center gap-1.5">
                  <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
                    Speed
                  </span>
                  <div className="flex items-center gap-0.5 rounded-lg border border-slate-200 bg-white p-0.5">
                    {SIM_SPEEDS.map((v) => (
                      <button
                        key={v}
                        onClick={() => updateSettings({ demoSpeed: v })}
                        title={speedHint(v)}
                        className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-bold transition-colors ${
                          speed === v
                            ? "bg-sky-600 text-white"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        {v}×
                      </button>
                    ))}
                  </div>
                </div>

                {/* Clinic Wave Preset */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
                    Wave
                  </span>
                  <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-white p-0.5">
                    {(Object.keys(SURGE_PRESETS) as SurgePreset[]).map((k) => (
                      <button
                        key={k}
                        onClick={() => updateSettings({ surge: { ...SURGE_PRESETS[k] } })}
                        className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                          surge.preset === k
                            ? "bg-sky-100 text-sky-800"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        {SURGE_PRESET_LABEL[k]}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Quick Scenario Injector for Selected Seat */}
              <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-200 pt-2.5 text-[11px]">
                <span className="font-mono font-bold text-slate-700">
                  Test on {selectedSeatId}:
                </span>
                <button
                  onClick={() => wardEngine.triggerScenario(selectedSeatId, "spawn_safe")}
                  className="rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-800 hover:bg-emerald-100"
                >
                  Safe
                </button>
                <button
                  onClick={() => wardEngine.triggerScenario(selectedSeatId, "trigger_sleeping")}
                  className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-0.5 font-semibold text-amber-800 hover:bg-amber-100"
                >
                  Sleeping
                </button>
                <button
                  onClick={() => wardEngine.triggerScenario(selectedSeatId, "trigger_pain")}
                  className="rounded-lg border border-orange-300 bg-orange-50 px-2.5 py-0.5 font-semibold text-orange-800 hover:bg-orange-100"
                >
                  Acute Pain
                </button>
                <button
                  onClick={() => wardEngine.triggerScenario(selectedSeatId, "trigger_faint")}
                  className="rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-0.5 font-bold text-rose-700 hover:bg-rose-100"
                >
                  Code Blue Faint
                </button>
              </div>

              {/* Clinical Assumptions Sliders */}
              <div className="grid gap-x-5 gap-y-2.5 border-t border-slate-200 pt-2.5 sm:grid-cols-2">
                {SLIDERS.map((f) => (
                  <label key={f.key} className="block">
                    <div className="flex items-baseline justify-between text-xs">
                      <span className="font-semibold text-slate-700">{f.label}</span>
                      <span className="font-mono font-bold text-sky-700">
                        {surge[f.key]}
                        {f.unit}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={f.min}
                      max={f.max}
                      step={f.step}
                      value={surge[f.key]}
                      onChange={(e) => setSurgePatch({ [f.key]: Number(e.target.value) })}
                      className="neon-slider mt-1 w-full"
                    />
                  </label>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Clean 2D Hospital Waiting Room Floor Map (Immediately Visible Above the Fold) */}
      <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-[#F8FAFC] shadow-inner">
        <div className="overflow-x-auto">
          <WaitingRoomScene2D
            seats={seats}
            clock={clock}
            scene={sim.scene}
            aiMode={sim.aiMode}
            selectedSeatId={popoverSeatId ?? selectedSeatId}
            onSelectSeat={(id) => {
              selectSeat(id);
              setPopoverSeatId((cur) => (cur === id ? null : id));
            }}
          />
        </div>

        {/* Floating Seat Clinical Scenario Popover */}
        <AnimatePresence>
          {popoverSeatId &&
            (() => {
              const seat = seats.find((x) => x.id === popoverSeatId);
              if (!seat) return null;
              const meta = getStatusMeta(seat.status);
              return (
                <motion.div
                  key={seat.id}
                  initial={{ opacity: 0, scale: 0.94, y: 4 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.94 }}
                  transition={{ duration: 0.14 }}
                  className="relative z-20 m-2 rounded-xl border border-slate-200 bg-white/98 p-2 shadow-xl sm:absolute sm:m-0 sm:w-56 sm:[bottom:var(--pb)] sm:[left:var(--pl)] sm:[right:var(--pr)] sm:[top:var(--pt)]"
                  style={popoverPlacement(toSceneRoi(seat.roi))}
                >
                  <div className="flex items-center justify-between border-b border-slate-200 px-2 py-1.5 text-xs font-bold text-slate-900">
                    <span>
                      {seat.label} ·{" "}
                      <span style={{ color: meta.hex }}>{meta.shortLabel}</span>
                    </span>
                    <button
                      onClick={() => setPopoverSeatId(null)}
                      aria-label="Close seat actions"
                      className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800"
                    >
                      <X className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </button>
                  </div>
                  <div className="mt-1 space-y-0.5">
                    {SCENARIO_ACTIONS.map(({ ev, label, tone, icon: Icon }) => (
                      <button
                        key={ev}
                        onClick={() => {
                          sendWardCommand({
                            kind: "scenario",
                            seatId: seat.id,
                            event: ev,
                            actor: "frontdesk",
                          });
                          setPopoverSeatId(null);
                        }}
                        className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-medium transition-colors ${tone}`}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                </motion.div>
              );
            })()}
        </AnimatePresence>
      </div>

      {/* Slim Bottom Status Footer */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-1 text-[11px] text-slate-600">
        <div className="flex min-w-[200px] flex-1 items-center gap-2">
          <span className="font-semibold text-slate-800">
            {surgePhaseLabel(surge.preset, shown.surgeProgress)}
          </span>
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200">
            <div
              className="h-full rounded-full bg-gradient-to-r from-sky-500 to-emerald-500 transition-[width] duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
          <span className="font-mono tabular-nums text-slate-500">
            {formatClock(Math.min(shown.simMs, SURGE_MS))} / {formatClock(SURGE_MS)}
          </span>
        </div>
        <span className="inline-flex items-center gap-1">
          <Stethoscope className="h-3.5 w-3.5 text-rose-600" />
          ER Bay: <b className="font-mono text-slate-900">{shown.doctorBayOccupied}/{surge.doctors}</b>
        </span>
        <span className={`inline-flex items-center gap-1 ${staffFull ? "font-semibold text-rose-600" : ""}`}>
          <Users className="h-3.5 w-3.5 text-sky-600" />
          Nurses: <b className="font-mono text-slate-900">{shown.nursesBusy}/{shown.nursesTotal}</b>
        </span>
      </div>
    </div>
  );
}

export function SimulationAnalytics() {
  const sim = useWardStore((s) => s.sim);
  const sandboxEnabled = isHospitalSandboxEnabled();
  return (
    <section className="panel space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-sky-500" />
          <h2 className="panel-title">
            2D Surge A/B Benchmark · With WatchGuard AI vs. Manual Observation
          </h2>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-[11px] font-semibold text-slate-600">
            Sim Clock {formatClock(sim.ai.simMs)}
          </span>
          {sandboxEnabled && (
            <Link
              href="/sandbox"
              className="rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100"
            >
              Open in Hospital Sandbox →
            </Link>
          )}
        </div>
      </div>
      <TriageChart />
      <CompareMatrix ai={sim.ai} manual={sim.manual} />
    </section>
  );
}
