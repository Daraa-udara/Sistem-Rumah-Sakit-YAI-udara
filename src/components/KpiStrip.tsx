"use client";

import { selectLiveWardMetrics, useWardStore } from "@/store/useWardStore";

function KpiCard({
  label,
  value,
  sub,
  toneClass,
  glowClass,
  barColor,
  pulse = false,
}: {
  label: string;
  value: string;
  sub: string;
  toneClass: string;
  glowClass: string;
  barColor: string;
  pulse?: boolean;
}) {
  return (
    <div
      className={`panel relative overflow-hidden !rounded-xl px-3.5 py-2.5 transition-all hover:border-cyan-400/50 ${
        pulse ? "code-blue-pulse !border-[#FF0055]/85" : ""
      }`}
    >
      <div
        className="absolute inset-x-0 top-0 h-[2.5px]"
        style={{ backgroundColor: barColor, boxShadow: `0 0 12px ${barColor}` }}
      />
      <div className="truncate text-[9.5px] font-bold uppercase tracking-[0.12em] text-slate-400">
        {label}
      </div>
      <div
        className={`mt-1 font-mono text-lg font-extrabold tabular-nums tracking-tight ${toneClass} ${glowClass}`}
      >
        {value}
      </div>
      <div className="truncate text-[10px] text-slate-400">{sub}</div>
    </div>
  );
}

export default function KpiStrip() {
  const state = useWardStore();
  const m = selectLiveWardMetrics(state);

  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
      <KpiCard
        label="Monitored Patients"
        value={`${m.occupied} / ${m.totalSeats}`}
        sub={`${state.kpis.falsePositivesSuppressed} phone lookdowns safe`}
        toneClass="text-[#00FF9D]"
        glowClass="glow-emerald"
        barColor="#00FF9D"
      />
      <KpiCard
        label="Code Blue Faint"
        value={String(m.codeBlueCount)}
        sub={m.codeBlueCount > 0 ? "IMMEDIATE NURSE RUSH" : "Zero active syncope"}
        toneClass="text-[#FF0055]"
        glowClass="glow-crimson"
        barColor="#FF0055"
        pulse={m.codeBlueCount > 0}
      />
      <KpiCard
        label="Acute Pain / Grimace"
        value={String(m.painCount)}
        sub="Blendshape + clutch pose"
        toneClass="text-[#FF5E00]"
        glowClass="glow-orange"
        barColor="#FF5E00"
      />
      <KpiCard
        label="Sleeping Check-Ins"
        value={String(m.sleepingCount)}
        sub={
          state.settings.timeWarpMode === "JUDGE_5S"
            ? "Judge 5s Time-Warp"
            : "Real 5m (300s) Timer"
        }
        toneClass="text-[#FFB800]"
        glowClass="glow-amber"
        barColor="#FFB800"
      />
      <KpiCard
        label="Avg Nurse Response"
        value={`${m.avgResponseSec}s`}
        sub={`SLA ${m.slaCompliancePct}% (≤${state.settings.codeBlueSlaSec}s)`}
        toneClass="text-[#00F0FF]"
        glowClass="glow-cyan"
        barColor="#00F0FF"
      />
      <KpiCard
        label="Dispatches & Sync"
        value={String(state.dispatches.length)}
        sub={state.syncTransport === "FIREBASE_RTDB" ? "Firebase RTDB Live" : "BroadcastChannel Live"}
        toneClass="text-[#D48BFF]"
        glowClass="glow-violet"
        barColor="#B537F2"
      />
    </div>
  );
}
