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
      className={`panel relative overflow-hidden !rounded-xl px-4 py-3 transition-colors hover:border-slate-300 ${
        pulse ? "code-blue-pulse !border-rose-400 !bg-rose-50/75" : ""
      }`}
    >
      <div
        className="absolute inset-x-0 top-0 h-[3px]"
        style={{ backgroundColor: barColor }}
      />
      <div className="truncate text-[10.5px] font-bold uppercase tracking-[0.08em] text-slate-500">
        {label}
      </div>
      <div
        className={`mt-1 font-mono text-2xl font-extrabold tabular-nums tracking-tight ${toneClass}`}
      >
        {value}
      </div>
      <div className="mt-0.5 truncate text-[11px] text-slate-500">{sub}</div>
    </div>
  );
}

function KpiStrip() {
  const seats = useWardStore((s) => s.seats);
  const dispatches = useWardStore((s) => s.dispatches);
  const falsePositivesSuppressed = useWardStore((s) => s.kpis.falsePositivesSuppressed);
  const codeBlueSlaSec = useWardStore((s) => s.settings.codeBlueSlaSec);
  const syncTransport = useWardStore((s) => s.syncTransport);

  const m = useMemo(() => {
    const occupied = seats.filter((x) => x.status !== "EMPTY").length;
    const codeBlueCount = seats.filter((x) => x.status === "CRITICAL_FAINT").length;
    const painCount = seats.filter((x) => x.status === "PAIN_DISTRESS").length;
    const sleepingCount = seats.filter((x) => x.status === "SLEEPING_WARNING").length;
    const activeAlerts = codeBlueCount + painCount + sleepingCount;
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
      activeAlerts,
      avgResponseSec,
      slaCompliancePct,
    };
  }, [seats, dispatches, codeBlueSlaSec]);

  const alertBreakdown =
    m.activeAlerts === 0
      ? "All waiting patients stable"
      : `${m.codeBlueCount} Code Blue · ${m.painCount} Pain · ${m.sleepingCount} Sleep`;

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <KpiCard
        label="Patients Monitored"
        value={`${m.occupied} / ${m.totalSeats}`}
        sub={`${falsePositivesSuppressed} phone lookdowns filtered safe`}
        toneClass="text-emerald-700"
        barColor="#059669"
      />
      <KpiCard
        label={m.codeBlueCount > 0 ? "Code Blue & Alerts" : "Active Alerts"}
        value={String(m.activeAlerts)}
        sub={alertBreakdown}
        toneClass={
          m.codeBlueCount > 0
            ? "text-rose-600"
            : m.painCount > 0
              ? "text-orange-600"
              : m.sleepingCount > 0
                ? "text-amber-700"
                : "text-emerald-700"
        }
        barColor={
          m.codeBlueCount > 0
            ? "#E11D48"
            : m.painCount > 0
              ? "#EA580C"
              : m.sleepingCount > 0
                ? "#D97706"
                : "#059669"
        }
        pulse={m.codeBlueCount > 0}
      />
      <KpiCard
        label="Avg Nurse Response"
        value={`${m.avgResponseSec}s`}
        sub={`SLA ${m.slaCompliancePct}% within ${codeBlueSlaSec}s target`}
        toneClass="text-sky-700"
        barColor="#0284C7"
      />
      <KpiCard
        label="Nurse Dispatches"
        value={String(dispatches.length)}
        sub={syncTransport === "FIREBASE_RTDB" ? "Synced via Firebase RTDB" : "Synced across all views"}
        toneClass="text-violet-700"
        barColor="#7C3AED"
      />
    </div>
  );
}

export default memo(KpiStrip);
