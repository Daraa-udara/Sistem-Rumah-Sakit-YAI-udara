"use client";

import React, { useMemo } from "react";
import { ACADEMY_SEAT_IDS, type AcademySeatId } from "@/lib/academy/config";
import { ACADEMY_SEAT_COORDS, computeAcademyNurseRoute } from "@/lib/academy/routes";
import { formatExerciseClock } from "@/lib/academy/engine";
import type { AcademyCaseRuntimeState, AcademyEvaluatedState } from "@/lib/academy/types";

interface AcademyRoom2DProps {
  evaluated: AcademyEvaluatedState;
  selectedCaseId: string | null;
  onSelectCase: (caseId: string) => void;
  compact?: boolean;
}

function worldToSvg(x: number, z: number): { sx: number; sy: number } {
  const sx = ((x + 5.6) / 11.2) * 488 + 26;
  const sy = ((z + 4.4) / 7.6) * 290 + 18;
  return { sx, sy };
}

function seatVisual(activeCase: AcademyCaseRuntimeState | undefined): {
  fill: string;
  stroke: string;
  text: string;
  symbol: string;
  tag: string;
} {
  if (!activeCase || !activeCase.visible) {
    return {
      fill: "#FFFFFF",
      stroke: "#CBD5E1",
      text: "#64748B",
      symbol: "○",
      tag: "Neutral",
    };
  }
  const done = activeCase.fulfilledAtMs !== null;
  if (done) {
    return {
      fill: "#ECFDF5",
      stroke: "#10B981",
      text: "#047857",
      symbol: "✓",
      tag: activeCase.assignedNurseIndex ? `N${activeCase.assignedNurseIndex} assigned` : "Logged",
    };
  }
  switch (activeCase.spec.kind) {
    case "code_blue":
      return {
        fill: "#FFE4E6",
        stroke: "#E11D48",
        text: "#9F1239",
        symbol: "!",
        tag: "CODE BLUE",
      };
    case "discomfort":
      return {
        fill: "#FFF7ED",
        stroke: "#EA580C",
        text: "#9A3412",
        symbol: "●",
        tag: "Discomfort",
      };
    case "sleeping_check":
      return {
        fill: "#FEF3C7",
        stroke: "#D97706",
        text: "#92400E",
        symbol: "◐",
        tag: "Sleep check",
      };
    case "phone_guard":
      return {
        fill: "#E0F2FE",
        stroke: "#0284C7",
        text: "#075985",
        symbol: "◉",
        tag: "Phone guard",
      };
    case "signal_gap":
      return {
        fill: "#F1F5F9",
        stroke: "#475569",
        text: "#334155",
        symbol: "⊘",
        tag: "Signal gap",
      };
    case "patient_request":
      return {
        fill: "#CCFBF1",
        stroke: "#0D9488",
        text: "#115E59",
        symbol: "✋",
        tag: "Help button",
      };
  }
}

export default function AcademyRoom2D({
  evaluated,
  selectedCaseId,
  onSelectCase,
  compact = false,
}: AcademyRoom2DProps) {
  const visibleCaseBySeat = useMemo(() => {
    const map = new Map<AcademySeatId, AcademyCaseRuntimeState>();
    for (const c of Object.values(evaluated.cases)) {
      if (c.visible) map.set(c.spec.seatId, c);
    }
    return map;
  }, [evaluated.cases]);

  const frontdesk = worldToSvg(-1.6, -3.75);
  const doctorDoor = worldToSvg(3.1, -3.75);
  const aisle = worldToSvg(0, 0);

  return (
    <div className="space-y-2" data-academy-room-2d="true">
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
        <svg
          viewBox="0 0 540 330"
          className={`w-full select-none ${compact ? "max-h-[240px]" : "max-h-[320px]"}`}
          role="img"
          aria-label="WatchGuard Academy Simulated Waiting Room 2D Map"
        >
          {/* Floor shell */}
          <rect x="10" y="10" width="520" height="310" rx="12" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />

          {/* Central walkway aisle */}
          <line x1={aisle.sx} y1="78" x2={aisle.sx} y2="306" stroke="#E0E7FF" strokeWidth="22" strokeLinecap="round" />
          <text x={aisle.sx} y="311" textAnchor="middle" fontSize="8" fontFamily="monospace" fill="#6366F1" fontWeight="700">
            CENTRAL AISLE
          </text>

          {/* Zone labels */}
          <text x="132" y="306" textAnchor="middle" fontSize="9" fontFamily="monospace" fontWeight="800" fill="#475569">
            ZONE A
          </text>
          <text x="408" y="306" textAnchor="middle" fontSize="9" fontFamily="monospace" fontWeight="800" fill="#475569">
            ZONE B
          </text>

          {/* Frontdesk Dispatch */}
          <rect
            x={frontdesk.sx - 80}
            y={frontdesk.sy - 18}
            width="160"
            height="34"
            rx="8"
            fill="#EEF2FF"
            stroke="#4F46E5"
            strokeWidth="1.5"
          />
          <text x={frontdesk.sx} y={frontdesk.sy - 2} textAnchor="middle" fontSize="8.5" fontFamily="monospace" fontWeight="800" fill="#312E81">
            FRONTDESK DISPATCH
          </text>
          <text x={frontdesk.sx} y={frontdesk.sy + 10} textAnchor="middle" fontSize="7.5" fontFamily="monospace" fill="#4F46E5">
            TRAINING · N1 &amp; N2 BASE
          </text>

          {/* Doctor Bay Door reference */}
          <rect
            x={doctorDoor.sx - 68}
            y={doctorDoor.sy - 16}
            width="136"
            height="30"
            rx="7"
            fill="#F8FAFC"
            stroke="#94A3B8"
            strokeWidth="1.2"
          />
          <text x={doctorDoor.sx} y={doctorDoor.sy + 3} textAnchor="middle" fontSize="8" fontFamily="monospace" fontWeight="700" fill="#475569">
            DOCTOR / ER BAY
          </text>

          {/* Active Nurse Polylines */}
          {evaluated.nurses.map((nurse) => {
            if (nurse.status === "free" || !nurse.seatId) return null;
            const route = computeAcademyNurseRoute(nurse.seatId);
            const pathD = route.points
              .map((pt, i) => {
                const p = worldToSvg(pt[0], pt[2]);
                return `${i === 0 ? "M" : "L"}${p.sx.toFixed(1)},${p.sy.toFixed(1)}`;
              })
              .join(" ");
            return (
              <path
                key={`npath-${nurse.nurseIndex}`}
                d={pathD}
                fill="none"
                stroke={nurse.nurseIndex === 1 ? "#4F46E5" : "#0F766E"}
                strokeWidth="2.4"
                strokeDasharray={nurse.status === "returning" ? "4 4" : "6 3"}
                opacity="0.8"
              />
            );
          })}

          {/* 8 Waiting Seats */}
          {ACADEMY_SEAT_IDS.map((seatId) => {
            const [wx, wz] = ACADEMY_SEAT_COORDS[seatId];
            const { sx, sy } = worldToSvg(wx, wz);
            const activeCase = visibleCaseBySeat.get(seatId);
            const vis = seatVisual(activeCase);
            const selected = Boolean(activeCase && selectedCaseId === activeCase.spec.caseId);

            return (
              <g
                key={seatId}
                role={activeCase ? "button" : undefined}
                tabIndex={activeCase ? 0 : undefined}
                aria-label={
                  activeCase
                    ? `Seat ${seatId}: ${activeCase.spec.title}`
                    : `Seat ${seatId}: Neutral`
                }
                onClick={() => activeCase && onSelectCase(activeCase.spec.caseId)}
                onKeyDown={(e) => {
                  if (activeCase && (e.key === "Enter" || e.key === " ")) {
                    e.preventDefault();
                    onSelectCase(activeCase.spec.caseId);
                  }
                }}
                className={activeCase ? "cursor-pointer outline-none" : ""}
              >
                <rect
                  x={sx - 44}
                  y={sy - 26}
                  width="88"
                  height="52"
                  rx="10"
                  fill={vis.fill}
                  stroke={selected ? "#312E81" : vis.stroke}
                  strokeWidth={selected ? "3" : "1.8"}
                />
                <text
                  x={sx - 35}
                  y={sy - 8}
                  fontSize="11"
                  fontWeight="800"
                  fontFamily="monospace"
                  fill="#0F172A"
                >
                  {seatId}
                </text>
                <text
                  x={sx + 35}
                  y={sy - 8}
                  textAnchor="end"
                  fontSize="11"
                  fontWeight="800"
                  fontFamily="monospace"
                  fill={vis.text}
                >
                  {vis.symbol}
                </text>
                <text
                  x={sx}
                  y={sy + 8}
                  textAnchor="middle"
                  fontSize="8.5"
                  fontWeight="700"
                  fontFamily="monospace"
                  fill={vis.text}
                >
                  {vis.tag}
                </text>
                {activeCase && activeCase.extraAssignmentNurseIndex && (
                  <text
                    x={sx}
                    y={sy + 20}
                    textAnchor="middle"
                    fontSize="7.2"
                    fontWeight="700"
                    fontFamily="monospace"
                    fill="#B45309"
                  >
                    +N{activeCase.extraAssignmentNurseIndex} extra
                  </text>
                )}
              </g>
            );
          })}

          {/* Two Distinct Modeled Virtual Nurses (N1 Indigo, N2 Teal) */}
          {evaluated.nurses.map((nurse) => {
            const { sx, sy } = worldToSvg(nurse.x, nurse.z);
            const color = nurse.nurseIndex === 1 ? "#4F46E5" : "#0F766E";
            const busy = nurse.status !== "free";
            return (
              <g key={`ntok-${nurse.nurseIndex}`}>
                <circle
                  cx={sx}
                  cy={sy}
                  r="11.5"
                  fill={color}
                  stroke="#FFFFFF"
                  strokeWidth="2.2"
                />
                <text
                  x={sx}
                  y={sy + 3.5}
                  textAnchor="middle"
                  fontSize="8.5"
                  fontWeight="800"
                  fontFamily="monospace"
                  fill="#FFFFFF"
                >
                  {nurse.label}
                </text>
                {busy && nurse.seatId && (
                  <g>
                    <rect x={sx + 13} y={sy - 9} width="54" height="17" rx="4" fill="#0F172A" opacity="0.92" />
                    <text
                      x={sx + 40}
                      y={sy + 2.5}
                      textAnchor="middle"
                      fontSize="7.5"
                      fontWeight="700"
                      fontFamily="monospace"
                      fill="#FFFFFF"
                    >
                      {nurse.status === "returning" ? "ret" : nurse.seatId} · {formatExerciseClock(nurse.freeMs ?? 0)}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Explicit Shape + Color Legend */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px] text-slate-600">
        <span>○ Neutral</span>
        <span className="text-sky-700 font-semibold">◉ Phone guard</span>
        <span className="text-amber-700 font-semibold">◐ Sleep check</span>
        <span className="text-orange-700 font-semibold">● Discomfort</span>
        <span className="text-rose-700 font-bold">! Code Blue</span>
        <span className="text-emerald-700 font-semibold">✓ Completed</span>
        <span className="inline-flex items-center gap-1 text-indigo-700 font-bold">
          <span className="inline-block h-2 w-2 rounded-full bg-indigo-600" /> N1
        </span>
        <span className="inline-flex items-center gap-1 text-teal-700 font-bold">
          <span className="inline-block h-2 w-2 rounded-full bg-teal-600" /> N2
        </span>
      </div>
    </div>
  );
}
