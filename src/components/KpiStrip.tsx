"use client";

import { memo, useMemo } from "react";
import { useWardStore } from "@/store/useWardStore";

function KpiCard({
  label,
  value,
  sub,
  toneClass,
  barColor,
  pulse = false,
}: {
  label: string;
  value: string;
  sub: string;
  toneClass: string;
  barColor: string;
  pulse?: boolean;
}) {
  return (
    <div
      className={`panel relative overflow-hidden !rounded-xl px-3.5 py-2.5 transition-colors hover:border-slate-300 ${
        pulse ? "code-blue-pulse !border-rose-400 !bg-rose-50/70" : ""
      }`}
    >
      <div
        className="absolute inset-x-0 top-0 h-[3px]"
        style={{ backgroundColor: barColor }}
      />
      <div className="truncate text-[10px] font-bold uppercase tracking-[0.1em] text-slate-500">
        {label}
      </div>
      <div
        className={`mt-1 font-mono text-xl font-extrabold tabular-nums tracking-tight ${toneClass}`}
      >
        {value}
      </div>
      <div className="truncate text-[10.5px] text-slate-500">{sub}</div>
    </div>
  );
}

function KpiStrip() {
  const seats = useWardStore((s) => s.seats);
  const dispatches = useWardStore((s) => s.dispatches);
  const falsePositivesSuppressed = useWardStore((s) => s.kpis.falsePositivesSuppressed);
  const timeWarpMode = useWardStore((s) => s.settings.timeWarpMode);
  const codeBlueSlaSec = useWardStore((s) => s.settings.codeBlueSlaSec);
  const syncTransport = useWardStore((s) => s.syncTransport);

  const m = useMemo(() => {
    const occupied = seats.filter((x) => x.status !== "EMPTY").length;
    const codeBlueCount = seats.filter((x) => x.status === "CRITICAL_FAINT").length;
    const painCount = seats.filter((x) => x.status === "PAIN_DISTRESS").length;
    const sleepingCount = seats.filter((x) => x.status === "SLEEPING_WARNING").length;
    const avgResponseSec = dispatches.length
      ? Math.round(dispatches.reduce((acc, d) => acc + d.responseSec, 0) / dispatches.length)
      : 16;
    const slaHits = dispatches.filter((d) => d.responseSec <= codeBlueSlaSec).length;
    const slaCompliancePct = dispatches.length
      ? Math.round((slaHits / dispatches.length) * 100)
      : 98;
    return {
      totalSeats: seats.length,
      occupied,
      codeBlueCount,
      painCount,
      sleepingCount,
      avgResponseSec,
      slaCompliancePct,
    };
  }, [seats, dispatches, codeBlueSlaSec]);

  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
      <KpiCard
        label="Monitored Patients"
        value={`${m.occupied} / ${m.totalSeats}`}
        sub={`${falsePositivesSuppressed} phone lookdowns safe`}
        toneClass="text-emerald-700"
        barColor="#059669"
      />
      <KpiCard
        label="Code Blue Faint"
        value={String(m.codeBlueCount)}
        sub={m.codeBlueCount > 0 ? "IMMEDIATE NURSE RUSH" : "Zero active syncope"}
        toneClass="text-rose-600"
        barColor="#E11D48"
        pulse={m.codeBlueCount > 0}
      />
      <KpiCard
        label="Acute Pain / Grimace"
        value={String(m.painCount)}
        sub="Blendshape + clutch pose"
        toneClass="text-orange-600"
        barColor="#EA580C"
      />
      <KpiCard
        label="Sleeping Check-Ins"
        value={String(m.sleepingCount)}
        sub={
          timeWarpMode === "JUDGE_5S"
            ? "Judge 5s Time-Warp"
            : "Real 5m (300s) Timer"
        }
        toneClass="text-amber-700"
        barColor="#D97706"
      />
      <KpiCard
        label="Avg Nurse Response"
        value={`${m.avgResponseSec}s`}
        sub={`SLA ${m.slaCompliancePct}% (≤${codeBlueSlaSec}s)`}
        toneClass="text-sky-700"
        barColor="#0284C7"
      />
      <KpiCard
        label="Dispatches & Sync"
        value={String(dispatches.length)}
        sub={syncTransport === "FIREBASE_RTDB" ? "Firebase RTDB Live" : "BroadcastChannel Live"}
        toneClass="text-violet-700"
        barColor="#7C3AED"
      />
    </div>
  );
}

export default memo(KpiStrip);
