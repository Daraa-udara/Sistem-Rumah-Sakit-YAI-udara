"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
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
  Zap,
} from "lucide-react";
import { wardEngine } from "@/lib/wardEngine";
import { sendWardCommand, useWardStore } from "@/store/useWardStore";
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
  { ev: "spawn_safe", label: "Normal Conscious (Safe)", tone: "text-[#00FF9D] hover:bg-[#00FF9D]/15", icon: CheckCircle2 },
  { ev: "trigger_sleeping", label: "Sleeping >5m Alert", tone: "text-[#FFB800] hover:bg-[#FFB800]/15", icon: Moon },
  { ev: "trigger_pain", label: "Acute Pain / Grimace", tone: "text-[#FF5E00] hover:bg-[#FF5E00]/15", icon: Flame },
  { ev: "trigger_faint", label: "Sudden Faint (Code Blue)", tone: "text-[#FF0055] hover:bg-[#FF0055]/20 font-bold", icon: AlertTriangle },
  { ev: "dispatch_nurse", label: "Dispatch Nurse → Doctor", tone: "text-[#D48BFF] hover:bg-[#B537F2]/20 font-bold", icon: Stethoscope },
  { ev: "mark_checked", label: "Mark Checked (Sleeping)", tone: "text-[#00F0FF] hover:bg-[#00F0FF]/15", icon: Activity },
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
  { key: "aiNoticeSec", label: "AegisMed AI alert latency", min: 2, max: 12, step: 1, unit: "s" },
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
        <span className="chip border border-[#00FF9D]/40 bg-[#00FF9D]/12 text-[#00FF9D]">
          <Zap className="h-3 w-3" />
          {savedSec > 0 ? `${savedSec}s faster nurse arrival` : "Ready to benchmark"}
        </span>
      </div>
      <div className="divide-y divide-cyan-400/12 text-[11px]">
        <div className="grid grid-cols-[1fr_110px_110px] py-1.5 font-mono text-[10px] uppercase tracking-wider text-slate-400">
          <span>Sim {formatClock(ai.simMs)}</span>
          <span className="text-right font-bold text-[#00F0FF]">With AegisMed AI</span>
          <span className="text-right text-[#FF8533]">Manual Watch</span>
        </div>
        {rows.map((r) => (
          <div key={r.label} className="grid grid-cols-[1fr_110px_110px] items-center py-1.5">
            <span className="text-slate-300">{r.label}</span>
            <span className="text-right font-mono font-bold text-[#00FF9D]">{r.a}</span>
            <span className="text-right font-mono text-slate-300">{r.m}</span>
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
  const [assumptionsOpen, setAssumptionsOpen] = useState(false);

  const shown = sim.aiMode ? sim.ai : sim.manual;
  const speed = settings.demoSpeed;
  const surge = settings.surge;
  const pct = Math.round(shown.surgeProgress * 100);
  const staffFull = shown.nursesTotal > 0 && shown.nursesBusy >= shown.nursesTotal;

  const setSurgePatch = (patch: Partial<SurgeAssumptions>) =>
    updateSettings({ surge: { ...surge, ...patch } });

  return (
    <div className="space-y-3">
      {/* Top Controls Bar: Run/Pause, Speed, Reset, Time-Warp, AI vs Manual */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          className={`${sim.running ? "btn-ghost" : "btn-primary"} !px-3 !py-1.5 !text-[11px]`}
          onClick={() => wardEngine.setSimRunning(!sim.running)}
        >
          {sim.running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          {sim.running ? "Pause Sim" : "Run Surge Sim"}
        </button>

        <div className="flex items-center gap-0.5 rounded-xl border border-cyan-400/20 bg-[#050B18] p-0.5">
          {SIM_SPEEDS.map((v) => {
            const active = speed === v;
            return (
              <button
                key={v}
                onClick={() => updateSettings({ demoSpeed: v })}
                title={speedHint(v)}
                className={`relative rounded-lg px-2 py-0.5 font-mono text-[11px] font-bold transition-colors ${
                  active ? "text-[#03060D]" : "text-slate-400 hover:text-cyan-200"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="sim-speed-neon"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-lg bg-[#00F0FF] shadow-[0_0_12px_rgba(0,240,255,0.7)]"
                  />
                )}
                <span className="relative z-10">{v}×</span>
              </button>
            );
          })}
        </div>

        <button
          className="btn-ghost !px-2.5 !py-1.5 !text-[11px]"
          onClick={() => wardEngine.resetSim()}
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset
        </button>

        {/* Judge Time-Warp Pill */}
        <div className="flex items-center gap-0.5 rounded-xl border border-[#FFB800]/35 bg-[#050B18] p-0.5 text-[10.5px] font-bold">
          <button
            onClick={() => updateSettings({ timeWarpMode: "REAL_5M" })}
            className={`rounded-lg px-2 py-0.5 transition-all ${
              settings.timeWarpMode === "REAL_5M"
                ? "bg-[#00F0FF]/20 text-[#00F0FF] shadow-[0_0_10px_rgba(0,240,255,0.35)]"
                : "text-slate-400 hover:text-white"
            }`}
          >
            Real 5m
          </button>
          <button
            onClick={() => updateSettings({ timeWarpMode: "JUDGE_5S" })}
            className={`flex items-center gap-1 rounded-lg px-2 py-0.5 transition-all ${
              settings.timeWarpMode === "JUDGE_5S"
                ? "bg-[#FFB800]/25 text-[#FFB800] shadow-[0_0_12px_rgba(255,184,0,0.4)]"
                : "text-slate-400 hover:text-white"
            }`}
          >
            <Clock className="h-3 w-3" />
            Judge 5s
          </button>
        </div>

        {/* AI vs Manual Parallel World Toggle */}
        <div className="ml-auto flex items-center gap-0.5 rounded-xl border border-cyan-400/20 bg-[#050B18] p-0.5 text-[11px] font-bold">
          <button
            onClick={() => wardEngine.setSimAiMode(true)}
            className={`relative flex items-center gap-1 rounded-lg px-2.5 py-0.5 transition-colors ${
              sim.aiMode ? "text-[#03060D]" : "text-slate-400 hover:text-white"
            }`}
          >
            {sim.aiMode && (
              <motion.span
                layoutId="sim-world-neon"
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
                className="absolute inset-0 rounded-lg bg-[#00FF9D] shadow-[0_0_14px_rgba(0,255,157,0.6)]"
              />
            )}
            <Sparkles className="relative z-10 h-3 w-3" />
            <span className="relative z-10">With AI</span>
          </button>
          <button
            onClick={() => wardEngine.setSimAiMode(false)}
            className={`relative flex items-center gap-1 rounded-lg px-2.5 py-0.5 transition-colors ${
              !sim.aiMode ? "text-white" : "text-slate-400 hover:text-white"
            }`}
          >
            {!sim.aiMode && (
              <motion.span
                layoutId="sim-world-neon"
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
                className="absolute inset-0 rounded-lg bg-[#FF5E00] shadow-[0_0_14px_rgba(255,94,0,0.6)]"
              />
            )}
            <Hand className="relative z-10 h-3 w-3" />
            <span className="relative z-10">Manual</span>
          </button>
        </div>
      </div>

      {/* Scenario Preset & Quick-Trigger Bar */}
      <div className="panel-subtle p-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-300/80">
            Clinic Wave
          </span>
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-cyan-400/20 bg-[#03060D] p-0.5">
            {(Object.keys(SURGE_PRESETS) as SurgePreset[]).map((k) => (
              <button
                key={k}
                onClick={() => updateSettings({ surge: { ...SURGE_PRESETS[k] } })}
                className={`rounded-lg px-2 py-0.5 text-[11px] font-semibold transition-all ${
                  surge.preset === k
                    ? "bg-[#00F0FF]/20 text-[#00F0FF] shadow-[0_0_10px_rgba(0,240,255,0.3)]"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                {SURGE_PRESET_LABEL[k]}
              </button>
            ))}
          </div>
          <button
            onClick={() => setAssumptionsOpen((v) => !v)}
            className={`ml-auto inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[11px] font-semibold transition-all ${
              assumptionsOpen
                ? "border-[#00F0FF] bg-[#00F0FF]/20 text-[#00F0FF]"
                : "border-cyan-400/25 bg-[#060C1C] text-slate-300 hover:text-white"
            }`}
          >
            <SlidersHorizontal className="h-3 w-3" />
            Clinical Params
          </button>
        </div>

        {/* One-Click Judge Scenario Injectors for Selected Seat */}
        <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-cyan-400/12 pt-2 text-[10.5px]">
          <span className="font-mono font-bold text-cyan-300">
            Inject on {selectedSeatId}:
          </span>
          <button
            onClick={() => wardEngine.triggerScenario(selectedSeatId, "spawn_safe")}
            className="rounded-lg border border-[#00FF9D]/40 bg-[#00FF9D]/10 px-2 py-0.5 font-semibold text-[#00FF9D] hover:bg-[#00FF9D]/20"
          >
            Normal Safe
          </button>
          <button
            onClick={() => wardEngine.triggerScenario(selectedSeatId, "trigger_sleeping")}
            className="rounded-lg border border-[#FFB800]/45 bg-[#FFB800]/12 px-2 py-0.5 font-semibold text-[#FFB800] hover:bg-[#FFB800]/22"
          >
            Sleeping &gt;5m
          </button>
          <button
            onClick={() => wardEngine.triggerScenario(selectedSeatId, "trigger_pain")}
            className="rounded-lg border border-[#FF5E00]/50 bg-[#FF5E00]/15 px-2 py-0.5 font-semibold text-[#FF8533] hover:bg-[#FF5E00]/25"
          >
            Pain / Grimace
          </button>
          <button
            onClick={() => wardEngine.triggerScenario(selectedSeatId, "trigger_faint")}
            className="rounded-lg border border-[#FF0055]/65 bg-[#FF0055]/20 px-2 py-0.5 font-bold text-[#FF5C93] shadow-[0_0_12px_rgba(255,0,85,0.3)] hover:bg-[#FF0055]/35"
          >
            Sudden Faint (Code Blue)
          </button>
        </div>

        {assumptionsOpen && (
          <div className="mt-3 grid gap-x-5 gap-y-3 border-t border-cyan-400/15 pt-3 sm:grid-cols-2">
            {SLIDERS.map((f) => (
              <label key={f.key} className="block">
                <div className="flex items-baseline justify-between text-xs">
                  <span className="font-semibold text-slate-300">{f.label}</span>
                  <span className="font-mono font-bold text-[#00F0FF]">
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
                  className="neon-slider mt-1.5 w-full"
                />
              </label>
            ))}
          </div>
        )}
      </div>

      {/* Surge Progress & Nurse Capacity Strip */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px]">
        <div className="flex min-w-[220px] flex-1 items-center gap-2">
          <span className="font-bold text-cyan-200">
            {surgePhaseLabel(surge.preset, shown.surgeProgress)}
          </span>
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-cyan-950/80">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#00F0FF] via-[#00FF9D] to-[#B537F2] transition-[width] duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
          <span className="font-mono text-slate-400">
            {formatClock(Math.min(shown.simMs, SURGE_MS))} / {formatClock(SURGE_MS)}
          </span>
        </div>
        <span className="inline-flex items-center gap-1.5 text-slate-300">
          <Stethoscope className="h-3.5 w-3.5 text-[#FF0055]" />
          Doctor Bay: <b className="font-mono text-white">{shown.doctorBayOccupied}/{surge.doctors}</b>
        </span>
        <span
          className={`inline-flex items-center gap-1.5 ${
            staffFull ? "text-[#FF5C93]" : "text-slate-300"
          }`}
        >
          <Users className="h-3.5 w-3.5 text-[#00F0FF]" />
          Nurses Busy:{" "}
          <b className="font-mono text-white">
            {shown.nursesBusy}/{shown.nursesTotal}
          </b>
        </span>
      </div>

      {/* High-Neon 2D Hospital Waiting Room Floor Plan */}
      <div className="relative overflow-hidden rounded-2xl border border-cyan-400/35 bg-[#03060D] shadow-[0_0_28px_rgba(0,240,255,0.12)]">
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
                  className="relative z-20 m-2 rounded-xl border border-cyan-400/45 bg-[#060D1E]/95 p-2 shadow-[0_0_30px_rgba(0,240,255,0.25)] backdrop-blur-xl sm:absolute sm:m-0 sm:w-56 sm:[bottom:var(--pb)] sm:[left:var(--pl)] sm:[right:var(--pr)] sm:[top:var(--pt)]"
                  style={popoverPlacement(toSceneRoi(seat.roi))}
                >
                  <div className="flex items-center justify-between border-b border-cyan-400/20 px-2 py-1.5 text-xs font-bold text-white">
                    <span>
                      {seat.label} ·{" "}
                      <span style={{ color: meta.hex }}>{meta.shortLabel}</span>
                    </span>
                    <button
                      onClick={() => setPopoverSeatId(null)}
                      aria-label="Close seat actions"
                      className="rounded px-1 text-slate-400 hover:text-white"
                    >
                      ✕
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
    </div>
  );
}

export function SimulationAnalytics() {
  const sim = useWardStore((s) => s.sim);
  return (
    <section className="panel space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-[#00F0FF] shadow-[0_0_8px_#00F0FF]" />
          <h2 className="panel-title">
            2D Surge A/B Benchmark · With AegisMed AI vs. Manual Observation
          </h2>
        </div>
        <span className="font-mono text-[11px] text-cyan-300/80">
          Sim Clock {formatClock(sim.ai.simMs)}
        </span>
      </div>
      <TriageChart />
      <CompareMatrix ai={sim.ai} manual={sim.manual} />
    </section>
  );
}
