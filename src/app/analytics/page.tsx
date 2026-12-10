"use client";

import { memo, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BarChart3, LayoutList, ShieldCheck, TrendingUp } from "lucide-react";
import { selectLiveWardMetrics, useWardStore } from "@/store/useWardStore";
import {
  CLINICAL_BASELINE,
  formatClock,
  hourlySafetySeries,
  monthlySafetySeries,
  summarizeSafetyImpact,
} from "@/lib/clinicalMath";

const C_AI = "#00F0FF";
const C_MANUAL = "#FF5E00";
const C_EMERALD = "#00FF9D";
const GRID = "rgba(0, 240, 255, 0.09)";
const AXIS = { stroke: "#7CA8C9", fontSize: 11, tickLine: false, axisLine: false } as const;
const TOOLTIP = {
  contentStyle: {
    background: "#050C1C",
    border: "1px solid rgba(0, 240, 255, 0.45)",
    borderRadius: 12,
    fontSize: 12,
    boxShadow: "0 0 24px rgba(0, 240, 255, 0.2)",
  },
  labelStyle: { color: "#FFFFFF", fontWeight: 700 },
  itemStyle: { color: "#CBD5E1" },
};

function ChartCard({
  title,
  sub,
  children,
  rows,
  cols,
}: {
  title: string;
  sub: string;
  children: React.ReactNode;
  rows: (string | number)[][];
  cols: string[];
}) {
  const [gridView, setGridView] = useState(false);

  return (
    <section className="panel p-4 md:p-5">
      <div className="mb-4 flex items-start justify-between gap-2">
        <div>
          <h2 className="font-display text-sm font-bold text-white">{title}</h2>
          <p className="mt-0.5 text-xs text-slate-400">{sub}</p>
        </div>
        <button
          className="btn-ghost !rounded-lg !px-2.5 !py-1 text-xs"
          onClick={() => setGridView(!gridView)}
          aria-pressed={gridView}
        >
          {gridView ? <BarChart3 className="h-3.5 w-3.5 text-[#00F0FF]" /> : <LayoutList className="h-3.5 w-3.5 text-[#00F0FF]" />}
          {gridView ? "Chart" : "Data"}
        </button>
      </div>

      {gridView ? (
        <div className="max-h-[260px] overflow-auto rounded-xl border border-cyan-400/20 bg-[#040914] p-2.5">
          <div
            className="grid gap-2 border-b border-cyan-400/20 pb-1.5 text-[11px] font-bold text-cyan-300"
            style={{ gridTemplateColumns: `repeat(${cols.length}, minmax(0, 1fr))` }}
          >
            {cols.map((c) => (
              <span key={c}>{c}</span>
            ))}
          </div>
          <div className="divide-y divide-cyan-400/10 font-mono text-xs text-slate-200">
            {rows.map((r, i) => (
              <div
                key={i}
                className="grid gap-2 py-1.5"
                style={{ gridTemplateColumns: `repeat(${cols.length}, minmax(0, 1fr))` }}
              >
                {r.map((v, j) => (
                  <span key={j}>{v}</span>
                ))}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="h-[260px]">{children}</div>
      )}
    </section>
  );
}

function Stat({
  label,
  value,
  sub,
  barColor,
  tone,
}: {
  label: string;
  value: string;
  sub: string;
  barColor: string;
  tone: string;
}) {
  return (
    <div className="panel relative overflow-hidden p-4 md:p-5">
      <div
        className="absolute inset-x-0 top-0 h-[3px]"
        style={{ backgroundColor: barColor, boxShadow: `0 0 12px ${barColor}` }}
      />
      <div className="text-xs font-semibold text-slate-400">{label}</div>
      <div className={`mt-1.5 font-mono text-2xl font-extrabold tabular-nums tracking-tight ${tone}`}>
        {value}
      </div>
      <div className="mt-1 text-xs text-slate-400">{sub}</div>
    </div>
  );
}

const AnalyticsChartsGrid = memo(function AnalyticsChartsGrid({
  hours,
  months,
}: {
  hours: ReturnType<typeof hourlySafetySeries>;
  months: ReturnType<typeof monthlySafetySeries>;
}) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <ChartCard
        title="Emergency Detection Latency by Clinic Hour"
        sub="Seconds from patient syncope/pain onset to Frontdesk alert (Lower is better)"
        cols={["Hour", "Manual (s)", "AegisMed AI (s)"]}
        rows={hours.map((h) => [h.hour, `${h.manualLatencySec}s`, `${h.aiLatencySec}s`])}
      >
        <ResponsiveContainer>
          <BarChart data={hours} barGap={3} margin={{ top: 4, right: 8, left: -12, bottom: 0 }}>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="hour" {...AXIS} />
            <YAxis {...AXIS} unit="s" />
            <Tooltip {...TOOLTIP} />
            <Legend wrapperStyle={{ fontSize: 12, color: "#94A3B8" }} />
            <Bar isAnimationActive={false} dataKey="manualLatencySec" name="Manual Watch" fill={C_MANUAL} radius={[5, 5, 0, 0]} />
            <Bar isAnimationActive={false} dataKey="aiLatencySec" name="AegisMed AI" fill={C_AI} radius={[5, 5, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard
        title="Code Blue 30-Second SLA Compliance"
        sub="% of critical emergencies reached within 30s clinical target across peak congestion"
        cols={["Hour", "Manual %", "AegisMed AI %"]}
        rows={hours.map((h) => [h.hour, `${h.manualSlaPct}%`, `${h.aiSlaPct}%`])}
      >
        <ResponsiveContainer>
          <LineChart data={hours} margin={{ top: 4, right: 8, left: -12, bottom: 0 }}>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="hour" {...AXIS} />
            <YAxis {...AXIS} domain={[30, 100]} unit="%" />
            <Tooltip {...TOOLTIP} />
            <Legend wrapperStyle={{ fontSize: 12, color: "#94A3B8" }} />
            <Line isAnimationActive={false} dataKey="manualSlaPct" name="Manual Watch" stroke={C_MANUAL} strokeWidth={2.5} dot={{ r: 3.5, fill: "#03060D" }} />
            <Line isAnimationActive={false} dataKey="aiSlaPct" name="AegisMed AI" stroke={C_EMERALD} strokeWidth={2.5} dot={{ r: 3.5, fill: "#03060D" }} />
          </LineChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard
        title="Cumulative Nurse Triage Minutes Saved"
        sub="Recovered clinical monitoring time per shift via automated sleeping & posture screening"
        cols={["Hour", "Saved Mins"]}
        rows={hours.map((h) => [h.hour, `${h.savedNurseMins} min`])}
      >
        <ResponsiveContainer>
          <AreaChart data={hours} margin={{ top: 4, right: 8, left: -6, bottom: 0 }}>
            <defs>
              <linearGradient id="neonSavedGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={C_AI} stopOpacity={0.38} />
                <stop offset="95%" stopColor={C_AI} stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="hour" {...AXIS} />
            <YAxis {...AXIS} />
            <Tooltip {...TOOLTIP} />
            <Area isAnimationActive={false} dataKey="savedNurseMins" name="Nurse Mins Saved" stroke={C_AI} strokeWidth={2.5} fill="url(#neonSavedGrad)" />
          </AreaChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard
        title="Monthly Critical Incidents Caught Early"
        sub="6-month projected early interventions (Syncope + Acute Pain) during hospital rollout"
        cols={["Month", "Manual", "AegisMed AI", "Extra Caught"]}
        rows={months.map((m) => [m.month, m.manualEarlyCaught, m.aiEarlyCaught, `+${m.extraSaved}`])}
      >
        <ResponsiveContainer>
          <BarChart data={months} barGap={3} margin={{ top: 10, right: 8, left: -10, bottom: 0 }}>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="month" {...AXIS} />
            <YAxis {...AXIS} />
            <Tooltip {...TOOLTIP} />
            <Legend wrapperStyle={{ fontSize: 12, color: "#94A3B8" }} />
            <Bar isAnimationActive={false} dataKey="manualEarlyCaught" name="Manual Watch" fill={C_MANUAL} radius={[5, 5, 0, 0]} />
            <Bar isAnimationActive={false} dataKey="aiEarlyCaught" name="AegisMed AI" fill="#B537F2" radius={[5, 5, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>
    </div>
  );
});

export default function AnalyticsPage() {
  const state = useWardStore();
  const live = selectLiveWardMetrics(state);
  const [seats, setSeats] = useState(16);
  const [dailyPatients, setDailyPatients] = useState(240);

  const input = useMemo(() => ({ seats, dailyPatients }), [seats, dailyPatients]);
  const hours = useMemo(() => hourlySafetySeries(input), [input]);
  const months = useMemo(() => monthlySafetySeries(input), [input]);
  const sum = useMemo(() => summarizeSafetyImpact(input), [input]);

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 p-4 pb-16">
      {/* Header & Interactive Hospital Capacity Sliders */}
      <div className="panel flex flex-wrap items-center justify-between gap-4 p-4 md:p-5">
        <div>
          <span className="panel-title">Synced Clinical Telemetry · Safety Impact Model</span>
          <h1 className="mt-0.5 font-display text-2xl font-bold tracking-tight text-white">
            Clinical Response &amp; Patient-Safety Analytics
          </h1>
          <p className="mt-0.5 text-sm text-slate-400">
            Manual waiting room observation vs. AegisMed Edge-AI · live-synced with Command Center &amp; Nurse Station.
          </p>
        </div>

        <div className="flex flex-wrap gap-3 text-xs">
          <label className="flex items-center gap-2.5 rounded-xl border border-cyan-400/25 bg-[#040914] px-3 py-2 font-semibold text-slate-200">
            <span>Seats</span>
            <input
              type="range"
              min={8}
              max={48}
              step={4}
              value={seats}
              onChange={(e) => setSeats(Number(e.target.value))}
              className="neon-slider w-24"
            />
            <span className="w-7 text-right font-mono font-bold text-[#00F0FF]">{seats}</span>
          </label>
          <label className="flex items-center gap-2.5 rounded-xl border border-cyan-400/25 bg-[#040914] px-3 py-2 font-semibold text-slate-200">
            <span>Patients/day</span>
            <input
              type="range"
              min={60}
              max={600}
              step={20}
              value={dailyPatients}
              onChange={(e) => setDailyPatients(Number(e.target.value))}
              className="neon-slider w-24"
            />
            <span className="w-10 text-right font-mono font-bold text-[#00FF9D]">{dailyPatients}</span>
          </label>
        </div>
      </div>

      {/* Live Synced Session Telemetry Banner */}
      <section className="panel border-[#00FF9D]/40 bg-[#04181A]/75 p-4">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-display text-sm font-bold text-white">
            <ShieldCheck className="h-4 w-4 text-[#00FF9D]" />
            Live Session Telemetry (Synced across 2D Sim, Demo CCTV, Live Camera, 3D Twin &amp; Nurse App)
          </div>
          <span className="chip border border-[#00FF9D]/45 bg-[#00FF9D]/14 text-[#00FF9D]">
            {state.dispatches.length} Nurse Dispatches Logged
          </span>
        </div>
        <div className="grid grid-cols-2 gap-3 text-xs md:grid-cols-5">
          <div className="rounded-xl border border-cyan-400/20 bg-[#040914] p-3">
            <div className="text-slate-400">Active Alerts</div>
            <div className="mt-0.5 font-mono text-base font-bold text-[#FF5C93]">{live.activeAlerts}</div>
          </div>
          <div className="rounded-xl border border-cyan-400/20 bg-[#040914] p-3">
            <div className="text-slate-400">Avg Response</div>
            <div className="mt-0.5 font-mono text-base font-bold text-[#00F0FF]">{live.avgResponseSec}s</div>
          </div>
          <div className="rounded-xl border border-cyan-400/20 bg-[#040914] p-3">
            <div className="text-slate-400">Response SLA</div>
            <div className="mt-0.5 font-mono text-base font-bold text-[#00FF9D]">{live.slaCompliancePct}%</div>
          </div>
          <div className="rounded-xl border border-cyan-400/20 bg-[#040914] p-3">
            <div className="text-slate-400">Phone False-Pos Blocked</div>
            <div className="mt-0.5 font-mono text-base font-bold text-[#D48BFF]">
              {state.kpis.falsePositivesSuppressed}
            </div>
          </div>
          <div className="rounded-xl border border-cyan-400/20 bg-[#040914] p-3">
            <div className="text-slate-400">Audit Chain Entries</div>
            <div className="mt-0.5 font-mono text-base font-bold text-white">{state.audit.length}</div>
          </div>
        </div>
      </section>

      {/* 4 Modeled Comparison KPI Stats */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Avg Detection Acceleration"
          value={`${sum.speedMultiplier}× Faster`}
          sub={`${sum.avgManualLatencySec}s manual → ${sum.avgAiLatencySec}s with AI`}
          barColor="#00F0FF"
          tone="text-[#00F0FF] glow-cyan"
        />
        <Stat
          label="Code Blue SLA Compliance"
          value={`${sum.avgManualSlaPct}% → ${sum.avgAiSlaPct}%`}
          sub="Reached within 30s target"
          barColor="#00FF9D"
          tone="text-[#00FF9D] glow-emerald"
        />
        <Stat
          label="Critical Events Caught Early"
          value={`+${sum.criticalEventsCaughtMonthly}/mo`}
          sub={`Modeled for ${dailyPatients} daily patients`}
          barColor="#FF0055"
          tone="text-[#FF5C93] glow-crimson"
        />
        <Stat
          label="Nurse Triage Time Saved"
          value={`${sum.nurseMinsSavedPerDay}m / day`}
          sub="Automated sleeping & posture watch"
          barColor="#B537F2"
          tone="text-[#D48BFF] glow-violet"
        />
      </div>

      {/* Measured 2D Surge Sim A/B Banner */}
      {state.sim.ai.simMs > 60_000 && (
        <section className="panel border-[#00F0FF]/40 p-4">
          <div className="mb-2.5 flex items-center gap-2 font-display text-sm font-bold text-white">
            <TrendingUp className="h-4 w-4 text-[#00F0FF]" />
            Measured in Your 2D Waiting Room Surge Sim ({formatClock(state.sim.ai.simMs)})
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs md:grid-cols-4">
            <div className="panel-subtle p-3">
              <div className="text-slate-400">Avg Latency AI / Manual</div>
              <div className="mt-0.5 font-mono font-bold text-white">
                <span className="text-[#00F0FF]">{state.sim.ai.avgResponseSec}s</span> /{" "}
                <span className="text-[#FF8533]">{state.sim.manual.avgResponseSec}s</span>
              </div>
            </div>
            <div className="panel-subtle p-3">
              <div className="text-slate-400">Code Blues Caught AI / Manual</div>
              <div className="mt-0.5 font-mono font-bold text-white">
                <span className="text-[#00FF9D]">{state.sim.ai.codeBluesCaught}</span> /{" "}
                {state.sim.manual.codeBluesCaught}
              </div>
            </div>
            <div className="panel-subtle p-3">
              <div className="text-slate-400">Missed SLAs AI / Manual</div>
              <div className="mt-0.5 font-mono font-bold text-white">
                <span className="text-[#00FF9D]">{state.sim.ai.escalationsMissed}</span> /{" "}
                <span className="text-[#FF5C93]">{state.sim.manual.escalationsMissed}</span>
              </div>
            </div>
            <div className="panel-subtle p-3">
              <div className="text-slate-400">Wellness Checks AI / Manual</div>
              <div className="mt-0.5 font-mono font-bold text-white">
                <span className="text-[#00F0FF]">{state.sim.ai.sleepChecked}</span> /{" "}
                {state.sim.manual.sleepChecked}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 4 High-Neon Recharts Visualizations */}
      <AnalyticsChartsGrid hours={hours} months={months} />

      {/* Transparent Clinical Model Assumptions */}
      <section className="panel p-4 md:p-5">
        <h2 className="mb-3 font-display text-sm font-bold text-white">
          Transparent Clinical Safety Model Assumptions
        </h2>
        <div className="divide-y divide-cyan-400/12 text-xs">
          <div className="grid grid-cols-[1.4fr_0.7fr_0.8fr_2.2fr] gap-3 py-2 font-bold text-cyan-300">
            <span>Clinical Metric</span>
            <span className="text-right">Manual</span>
            <span className="text-right">AegisMed AI</span>
            <span>Clinical Basis</span>
          </div>
          {[
            [
              "Silent syncope detection",
              `${CLINICAL_BASELINE.manualDetectionSec}s`,
              `${CLINICAL_BASELINE.aiDetectionSec}s`,
              "EAR < 0.18 + Head Tilt ≥ 28° sustained 2.0s triggers instant Code Blue without waiting 5 minutes.",
            ],
            [
              "Acute pain escalation",
              `${CLINICAL_BASELINE.manualPainNoticeSec}s`,
              `${CLINICAL_BASELINE.aiPainNoticeSec}s`,
              "MediaPipe FaceLandmarker grimace blendshapes (≥ 62%) + PoseLandmarker chest/head clutching.",
            ],
            [
              "Sleeping check-in threshold",
              "Unmonitored",
              "5 min (5s Demo)",
              "Continuous upright eye-closure prompts routine nurse check to distinguish sleep from lethargy.",
            ],
            [
              "Phone-lookdown false alerts",
              "N/A",
              "Filtered Safe",
              "Downward head pitch while blinking normally (EAR ≥ 0.19) remains SAFE with zero nurse fatigue.",
            ],
          ].map((row) => (
            <div
              key={row[0]}
              className="grid grid-cols-[1.4fr_0.7fr_0.8fr_2.2fr] items-center gap-3 py-2.5 text-slate-300"
            >
              <span className="font-semibold text-white">{row[0]}</span>
              <span className="text-right font-mono text-slate-400">{row[1]}</span>
              <span className="text-right font-mono font-bold text-[#00FF9D]">{row[2]}</span>
              <span className="text-slate-400">{row[3]}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
