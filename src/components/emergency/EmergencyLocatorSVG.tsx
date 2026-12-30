"use client";

import { memo, useMemo } from "react";
import { EMERGENCY_SEAT_IDS } from "@/lib/emergency/config";
import {
  EMERGENCY_DOCTOR_DOOR,
  EMERGENCY_FRONTDESK,
  EMERGENCY_SEAT_COORDS,
  computeEmergencyNurseRoute,
} from "@/lib/emergency/routes";
import type { EmergencyEpisode } from "@/lib/emergency/types";

interface Props {
  episodes: EmergencyEpisode[];
  focusedSeatId: string | null;
  routePreviewSeatId: string | null;
  showReturnLeg: boolean;
  isDemo: boolean;
  onFocusSeat?: (seatId: string) => void;
}

// Room coordinate projection matching WaitingRoomInterior.tsx (-5.8..+5.8 x, -5.6..+3.8 z)
const SVG_W = 460;
const SVG_H = 310;
const PAD = 24;
const X_MIN = -5.6;
const X_MAX = 5.6;
const Z_MIN = -5.5;
const Z_MAX = 3.6;

function sx(x: number): number {
  return PAD + ((x - X_MIN) / (X_MAX - X_MIN)) * (SVG_W - PAD * 2);
}
function sz(z: number): number {
  return PAD + ((z - Z_MIN) / (Z_MAX - Z_MIN)) * (SVG_H - PAD * 2);
}

/**
 * WebGL-free top-down SVG Waiting Room Locator & Modeled Route display.
 * Shares exact geometry with the 3D hospital (`EMERGENCY_SEAT_COORDS` & `computeEmergencyNurseRoute`).
 * Used for Demo mode, Live Camera / Demo CCTV, mobile viewports, and WebGL-unavailable fallbacks.
 */
function EmergencyLocatorSVG({
  episodes,
  focusedSeatId,
  routePreviewSeatId,
  showReturnLeg,
  isDemo,
  onFocusSeat,
}: Props) {
  const bySeat = useMemo(() => {
    const m = new Map<string, EmergencyEpisode>();
    for (const ep of episodes) m.set(ep.seatId, ep);
    return m;
  }, [episodes]);

  // Build active route layers: confirmed dispatched routes + optional explicit pre-dispatch preview
  const routesToDraw = useMemo(() => {
    const list: {
      seatId: string;
      kind: "dispatched" | "preview";
      isFocused: boolean;
      outboundPts: string;
      returnPts: string;
      lengthUnits: number;
    }[] = [];

    for (const ep of episodes) {
      if (ep.phase === "dispatched") {
        const r = computeEmergencyNurseRoute(ep.seatId);
        if (r) {
          list.push({
            seatId: ep.seatId,
            kind: "dispatched",
            isFocused: ep.seatId === focusedSeatId,
            outboundPts: r.outboundPoints.map((p) => `${sx(p[0]).toFixed(1)},${sz(p[2]).toFixed(1)}`).join(" "),
            returnPts: r.returnPoints.map((p) => `${sx(p[0]).toFixed(1)},${sz(p[2]).toFixed(1)}`).join(" "),
            lengthUnits: r.outboundLengthUnits,
          });
        }
      }
    }

    if (
      routePreviewSeatId &&
      !list.some((item) => item.seatId === routePreviewSeatId)
    ) {
      const r = computeEmergencyNurseRoute(routePreviewSeatId);
      if (r) {
        list.push({
          seatId: routePreviewSeatId,
          kind: "preview",
          isFocused: routePreviewSeatId === focusedSeatId,
          outboundPts: r.outboundPoints.map((p) => `${sx(p[0]).toFixed(1)},${sz(p[2]).toFixed(1)}`).join(" "),
          returnPts: r.returnPoints.map((p) => `${sx(p[0]).toFixed(1)},${sz(p[2]).toFixed(1)}`).join(" "),
          lengthUnits: r.outboundLengthUnits,
        });
      }
    }

    // Draw focused route last so it stays clearly legible when routes share the center aisle
    return list.sort((a, b) => Number(a.isFocused) - Number(b.isFocused));
  }, [episodes, focusedSeatId, routePreviewSeatId]);

  const focusedRoute = focusedSeatId ? computeEmergencyNurseRoute(focusedSeatId) : null;

  return (
    <div
      data-emergency-locator="svg"
      className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-3 py-1.5 font-mono text-[10px]">
        <span className="font-bold uppercase tracking-wider text-slate-700">
          {isDemo ? "Waiting Room · Demo Locator" : "Waiting Room · Locator & Route"}
        </span>
        {focusedRoute && (
          <span className="text-slate-600 tabular-nums">
            Modeled route ({focusedRoute.seatId}):{" "}
            <strong className="text-slate-900">{focusedRoute.outboundLengthUnits.toFixed(2)} units</strong>
          </span>
        )}
      </div>

      <svg
        viewBox={`0 0 ${SVG_W} ${SVG_H}`}
        role="img"
        aria-label="Top-down waiting room emergency locator and modeled nurse route"
        className="h-auto w-full select-none bg-[#F8FAFC]"
      >
        {/* Architectural floor perimeter */}
        <rect
          x={PAD - 6}
          y={PAD - 6}
          width={SVG_W - (PAD - 6) * 2}
          height={SVG_H - (PAD - 6) * 2}
          rx="10"
          fill="#FFFFFF"
          stroke="#CBD5E1"
          strokeWidth="1.6"
        />

        {/* Center aisle guide */}
        <line
          x1={sx(0)}
          x2={sx(0)}
          y1={sz(-3.2)}
          y2={sz(2.9)}
          stroke="#E2E8F0"
          strokeWidth="14"
          strokeLinecap="round"
        />

        {/* Frontdesk Nurse Station */}
        <rect
          x={sx(EMERGENCY_FRONTDESK.x - EMERGENCY_FRONTDESK.width / 2)}
          y={sz(EMERGENCY_FRONTDESK.z - EMERGENCY_FRONTDESK.depth / 2)}
          width={sx(EMERGENCY_FRONTDESK.x + EMERGENCY_FRONTDESK.width / 2) - sx(EMERGENCY_FRONTDESK.x - EMERGENCY_FRONTDESK.width / 2)}
          height={sz(EMERGENCY_FRONTDESK.z + EMERGENCY_FRONTDESK.depth / 2) - sz(EMERGENCY_FRONTDESK.z - EMERGENCY_FRONTDESK.depth / 2)}
          rx="6"
          fill="#EFF6FF"
          stroke="#93C5FD"
          strokeWidth="1.4"
        />
        <text
          x={sx(EMERGENCY_FRONTDESK.x)}
          y={sz(EMERGENCY_FRONTDESK.z) + 3.5}
          textAnchor="middle"
          fill="#1E40AF"
          fontSize="9"
          fontWeight="700"
          fontFamily="monospace"
        >
          FRONTDESK
        </text>

        {/* Emergency / Doctor Bay Door */}
        <rect
          x={sx(EMERGENCY_DOCTOR_DOOR.x - 1.25)}
          y={sz(EMERGENCY_DOCTOR_DOOR.z) - 4}
          width={sx(EMERGENCY_DOCTOR_DOOR.x + 1.25) - sx(EMERGENCY_DOCTOR_DOOR.x - 1.25)}
          height="14"
          rx="4"
          fill="#FFF1F2"
          stroke="#FDA4AF"
          strokeWidth="1.3"
        />
        <text
          x={sx(EMERGENCY_DOCTOR_DOOR.x)}
          y={sz(EMERGENCY_DOCTOR_DOOR.z) + 6}
          textAnchor="middle"
          fill="#9F1239"
          fontSize="8.5"
          fontWeight="700"
          fontFamily="monospace"
        >
          DOCTOR / ER BAY
        </text>

        {/* Zone Labels */}
        <text x={sx(-2.95)} y={sz(3.15)} textAnchor="middle" fill="#64748B" fontSize="9.5" fontWeight="700" fontFamily="monospace">
          ZONE A · CARDIOLOGY
        </text>
        <text x={sx(2.95)} y={sz(3.15)} textAnchor="middle" fill="#64748B" fontSize="9.5" fontWeight="700" fontFamily="monospace">
          ZONE B · GENERAL
        </text>

        {/* Modeled Nurse Routes (outbound + optional return leg) */}
        {routesToDraw.map((r) => (
          <g key={`route-${r.seatId}`} pointerEvents="none">
            {showReturnLeg && (
              <polyline
                points={r.returnPts}
                fill="none"
                stroke={r.isFocused ? "#E11D48" : "#94A3B8"}
                strokeWidth={r.isFocused ? 2 : 1.5}
                strokeDasharray="4 4"
                opacity={r.isFocused ? 0.7 : 0.45}
              />
            )}
            <polyline
              points={r.outboundPts}
              fill="none"
              stroke={
                r.kind === "preview"
                  ? "#0284C7"
                  : r.isFocused
                    ? "#7C3AED"
                    : "#94A3B8"
              }
              strokeWidth={r.isFocused ? 3.2 : 2}
              strokeDasharray={r.kind === "preview" ? "6 4" : undefined}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        ))}

        {/* Frontdesk Dispatch Origin Dot */}
        <circle
          cx={sx(EMERGENCY_FRONTDESK.routeStartX)}
          cy={sz(EMERGENCY_FRONTDESK.routeStartZ)}
          r="4.5"
          fill="#0284C7"
          stroke="#FFFFFF"
          strokeWidth="1.5"
        />

        {/* All 8 Seats (A1–B4) */}
        {EMERGENCY_SEAT_IDS.map((seatId) => {
          const [x, z] = EMERGENCY_SEAT_COORDS[seatId];
          const cx = sx(x);
          const cy = sz(z);
          const ep = bySeat.get(seatId);
          const isFocused = seatId === focusedSeatId;
          const isCritical = ep?.phase === "critical_active";
          const isDispatched = ep?.phase === "dispatched";
          const isCompleted = ep?.phase === "task_completed";

          const fill = isCritical
            ? "#FFE4E6"
            : isDispatched
              ? "#F3E8FF"
              : isCompleted
                ? "#ECFDF5"
                : "#FFFFFF";
          const stroke = isCritical
            ? "#E11D48"
            : isDispatched
              ? "#7C3AED"
              : isCompleted
                ? "#059669"
                : "#CBD5E1";
          const textColor = isCritical
            ? "#9F1239"
            : isDispatched
              ? "#5B21B6"
              : isCompleted
                ? "#065F46"
                : "#334155";

          return (
            <g
              key={seatId}
              role={ep && onFocusSeat ? "button" : undefined}
              tabIndex={ep && onFocusSeat ? 0 : undefined}
              aria-label={`Seat ${seatId}${ep ? ` (${ep.phase.replace("_", " ")})` : ""}`}
              onClick={() => ep && onFocusSeat?.(seatId)}
              onKeyDown={(e) => {
                if (ep && onFocusSeat && (e.key === "Enter" || e.key === " ")) {
                  e.preventDefault();
                  onFocusSeat(seatId);
                }
              }}
              style={{ cursor: ep && onFocusSeat ? "pointer" : "default" }}
            >
              {/* Restrained focus ring */}
              {isFocused && (
                <circle
                  cx={cx}
                  cy={cy}
                  r="24"
                  fill="none"
                  stroke={isCritical ? "#E11D48" : "#7C3AED"}
                  strokeWidth="2"
                  strokeDasharray="4 3"
                />
              )}
              <rect
                x={cx - 20}
                y={cy - 15}
                width="40"
                height="30"
                rx="7"
                fill={fill}
                stroke={stroke}
                strokeWidth={isFocused || isCritical || isDispatched ? 2.2 : 1.3}
              />
              <text
                x={cx}
                y={cy + (ep ? -1 : 3.5)}
                textAnchor="middle"
                fill={textColor}
                fontSize="10.5"
                fontWeight="800"
                fontFamily="monospace"
              >
                {seatId}
              </text>
              {ep && (
                <text
                  x={cx}
                  y={cy + 9.5}
                  textAnchor="middle"
                  fill={textColor}
                  fontSize="7.5"
                  fontWeight="700"
                  fontFamily="monospace"
                >
                  {isCritical ? "CODE BLUE" : isDispatched ? "DISPATCH" : isCompleted ? "DONE" : "ENDED"}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {/* Compact Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50 px-3 py-1.5 font-mono text-[9.5px] text-slate-600">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-rose-600" /> Code Blue
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-violet-600" /> Dispatched route
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-0.5 w-3 border-t-2 border-dashed border-sky-600" /> Route preview
          </span>
        </div>
        <span>Modeled waypoints (not live staff GPS)</span>
      </div>
    </div>
  );
}

export default memo(EmergencyLocatorSVG);
