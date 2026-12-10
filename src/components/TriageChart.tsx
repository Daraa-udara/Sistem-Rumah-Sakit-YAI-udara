"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useWardStore } from "@/store/useWardStore";
import { formatClock } from "@/lib/clinicalMath";
import type { SimSample } from "@/lib/types";

export const C_AI = "#00F0FF";
export const C_MANUAL = "#FF5E00";
const GRID = "rgba(0, 240, 255, 0.1)";
const AXIS = { stroke: "#7CA8C9", fontSize: 10.5, tickLine: false, axisLine: false } as const;

type MetricKey = { ai: keyof SimSample; manual: keyof SimSample };

function ChartBox({
  title,
  data,
  keys,
  fmt,
}: {
  title: string;
  data: SimSample[];
  keys: MetricKey;
  fmt: (v: number) => string;
}) {
  return (
    <div className="rounded-xl border border-cyan-400/20 bg-[#050B18]/90 p-3">
      <div className="mb-1.5 text-[11px] font-semibold text-cyan-100">{title}</div>
      <div className="h-[145px]">
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 10, right: 12, left: -10, bottom: 0 }}>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis
              dataKey="t"
              type="number"
              domain={["dataMin", "dataMax"]}
              tickFormatter={(v) => formatClock(Number(v) * 1000)}
              tickCount={5}
              {...AXIS}
            />
            <YAxis tickFormatter={fmt} width={54} allowDecimals={false} {...AXIS} />
            <Tooltip
              cursor={{ stroke: "#00F0FF", strokeOpacity: 0.35, strokeWidth: 1 }}
              content={({ active, payload, label }) =>
                active && payload?.length ? (
                  <div className="rounded-xl border border-cyan-400/40 bg-[#060C1C]/95 px-2.5 py-2 text-[11px] shadow-[0_0_20px_rgba(0,240,255,0.22)]">
                    <div className="mb-1 font-mono font-bold text-cyan-300">
                      Clinic Sim {formatClock(Number(label) * 1000)}
                    </div>
                    {payload.map((p) => (
                      <div key={String(p.dataKey)} className="flex items-center gap-2 text-slate-200">
                        <span
                          className="inline-block h-1 w-3 rounded"
                          style={{ background: p.color }}
                        />
                        <span>{p.name}</span>
                        <span className="ml-auto pl-3 font-mono font-bold text-white">
                          {fmt(Number(p.value))}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : null
              }
            />
            <Line
              type="monotone"
              dataKey={keys.ai}
              name="With AegisMed AI"
              stroke={C_AI}
              strokeWidth={2.5}
              dot={false}
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey={keys.manual}
              name="Manual Watch"
              stroke={C_MANUAL}
              strokeWidth={2.2}
              dot={false}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export default function TriageChart() {
  const history = useWardStore((s) => s.sim.history);

  return (
    <div className="panel-subtle p-3.5">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <span className="panel-title">Over the Clinic Surge · Identical Patient Events</span>
        <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4 rounded bg-[#00F0FF] shadow-[0_0_8px_#00F0FF]" />
            With AegisMed AI
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4 rounded bg-[#FF5E00] shadow-[0_0_8px_#FF5E00]" />
            Manual Watch
          </span>
        </div>
      </div>

      {history.length < 2 ? (
        <div className="rounded-xl border border-dashed border-cyan-400/25 bg-[#040914]/70 px-3 py-6 text-center text-xs text-slate-400">
          Press <strong className="text-cyan-300">Run Surge Sim</strong> to compare real-time AI vs. Manual nurse detection curves.
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          <ChartBox
            title="Avg Nurse Detection Latency (seconds)"
            data={history}
            keys={{ ai: "aiAvgResp", manual: "manualAvgResp" }}
            fmt={(v) => `${Math.round(v)}s`}
          />
          <ChartBox
            title="Unattended Distressed Patients"
            data={history}
            keys={{ ai: "aiUnattended", manual: "manualUnattended" }}
            fmt={(v) => String(Math.round(v))}
          />
        </div>
      )}
    </div>
  );
}
