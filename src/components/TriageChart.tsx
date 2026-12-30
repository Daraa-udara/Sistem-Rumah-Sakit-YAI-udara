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

export const C_AI = "#0284C7";
export const C_MANUAL = "#EA580C";
const GRID = "#E2E8F0";
const AXIS = { stroke: "#475569", fontSize: 10.5, tickLine: false, axisLine: false } as const;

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
    <div className="rounded-xl border border-slate-200 bg-white p-3">
      <div className="mb-1.5 text-[11px] font-semibold text-slate-800">{title}</div>
      <div className="h-[145px] min-w-0">
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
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
              cursor={{ stroke: "#0284C7", strokeOpacity: 0.35, strokeWidth: 1 }}
              content={({ active, payload, label }) =>
                active && payload?.length ? (
                  <div className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-[11px] shadow-lg">
                    <div className="mb-1 font-mono font-bold text-sky-700">
                      Clinic Sim {formatClock(Number(label) * 1000)}
                    </div>
                    {payload.map((p) => (
                      <div key={String(p.dataKey)} className="flex items-center gap-2 text-slate-700">
                        <span
                          className="inline-block h-1.5 w-3 rounded"
                          style={{ background: p.color }}
                        />
                        <span>{p.name}</span>
                        <span className="ml-auto pl-3 font-mono font-bold text-slate-900">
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
              name="With WatchGuard AI"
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
        <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-700">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-1 w-4 rounded bg-sky-600" />
            With WatchGuard AI
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-1 w-4 rounded bg-orange-600" />
            Manual Watch
          </span>
        </div>
      </div>

      {history.length < 2 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-3 py-6 text-center text-xs text-slate-500">
          Press <strong className="text-sky-700">Run Surge Sim</strong> to compare real-time AI vs. Manual nurse detection curves.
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
