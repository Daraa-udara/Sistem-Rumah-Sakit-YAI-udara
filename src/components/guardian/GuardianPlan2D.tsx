"use client";

import { memo, useMemo } from "react";
import {
  ROOM_BOUNDS,
  SEAT_ANCHORS,
  STATIC_ROOM_OBSTACLES,
  type PrivacyScreenState,
  type VirtualCameraConfig,
} from "@/lib/guardian/roomMetadata";
import {
  computeCameraFrustumCorners,
  type RoomCoverageEvaluation,
  type SeatCoverageClass,
} from "@/lib/guardian/geometry";

const SVG_W = 560;
const SVG_H = 440;
const PAD = 28;

function toSvgX(worldX: number): number {
  const ratio = (worldX - ROOM_BOUNDS.minX) / (ROOM_BOUNDS.maxX - ROOM_BOUNDS.minX);
  return PAD + ratio * (SVG_W - PAD * 2);
}

function toSvgY(worldZ: number): number {
  const ratio = (worldZ - ROOM_BOUNDS.minZ) / (ROOM_BOUNDS.maxZ - ROOM_BOUNDS.minZ);
  return PAD + ratio * (SVG_H - PAD * 2);
}

function scaleX(meters: number): number {
  return (meters / (ROOM_BOUNDS.maxX - ROOM_BOUNDS.minX)) * (SVG_W - PAD * 2);
}

function scaleZ(meters: number): number {
  return (meters / (ROOM_BOUNDS.maxZ - ROOM_BOUNDS.minZ)) * (SVG_H - PAD * 2);
}

function styleForClass(cls: SeatCoverageClass): {
  stroke: string;
  fill: string;
  text: string;
  symbol: string;
} {
  switch (cls) {
    case "clear":
      return { stroke: "#0D9488", fill: "#CCFBF1", text: "#115E59", symbol: "✓" };
    case "partial":
      return { stroke: "#D97706", fill: "#FEF3C7", text: "#92400E", symbol: "◐" };
    case "blocked":
      return { stroke: "#E11D48", fill: "url(#guardian-blocked-hatch)", text: "#9F1239", symbol: "✕" };
    default:
      return { stroke: "#94A3B8", fill: "#F8FAFC", text: "#64748B", symbol: "—" };
  }
}

export interface GuardianPlan2DProps {
  cameras: readonly VirtualCameraConfig[];
  screen: PrivacyScreenState;
  coverage: RoomCoverageEvaluation;
  selectedCameraId: VirtualCameraConfig["id"];
  focusedSeatId: string;
  isPreview?: boolean;
  onSelectCamera: (id: VirtualCameraConfig["id"]) => void;
  onSelectSeat: (seatId: string) => void;
}

/**
 * Pure WebGL-free top-down SVG Coverage Planner map.
 * Consumes the exact same `evaluateRoomCoverage` and `computeCameraFrustumCorners`
 * calculations as the 3D overlay so 2D and 3D always agree 100%.
 */
function GuardianPlan2D({
  cameras,
  screen,
  coverage,
  selectedCameraId,
  focusedSeatId,
  isPreview = false,
  onSelectCamera,
  onSelectSeat,
}: GuardianPlan2DProps) {
  const selectedCam = cameras.find((c) => c.id === selectedCameraId) ?? cameras[0];

  const frustumSvgPoints = useMemo(() => {
    if (!selectedCam || !selectedCam.enabled) return null;
    const { floorPolygon } = computeCameraFrustumCorners(selectedCam, 0.02);
    return floorPolygon
      .map(([wx, wz]) => `${toSvgX(wx).toFixed(1)},${toSvgY(wz).toFixed(1)}`)
      .join(" ");
  }, [selectedCam]);

  const focusedCamResult = selectedCam
    ? coverage.byCamera[selectedCam.id]?.[focusedSeatId]
    : undefined;

  return (
    <div
      data-guardian-plan="2d"
      className="relative overflow-hidden rounded-xl border border-slate-200 bg-white"
    >
      {/* Persistent Simulation Watermark Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-1.5 text-[10.5px]">
        <div className="flex items-center gap-1.5">
          <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[9.5px] font-bold uppercase tracking-wider text-white">
            SIMULATION
          </span>
          <span className="font-semibold text-slate-700">
            Virtual coverage · Estimated from room geometry
          </span>
        </div>
        {isPreview && (
          <span className="rounded-full border border-sky-300 bg-sky-50 px-2 py-0.5 font-mono text-[9.5px] font-bold text-sky-800">
            PREVIEWING CANDIDATE ANGLE
          </span>
        )}
      </div>

      <svg
        viewBox={`0 0 ${SVG_W} ${SVG_H}`}
        role="img"
        aria-label="Top-down virtual waiting room camera coverage plan"
        className="h-auto w-full select-none bg-[#F8FAFC]"
      >
        <defs>
          <pattern
            id="guardian-blocked-hatch"
            width="8"
            height="8"
            patternTransform="rotate(45 0 0)"
            patternUnits="userSpaceOnUse"
          >
            <rect width="8" height="8" fill="#FFE4E6" />
            <line x1="0" y1="0" x2="0" y2="8" stroke="#E11D48" strokeWidth="2" opacity="0.55" />
          </pattern>
          <clipPath id="guardian-room-clip">
            <rect
              x={PAD + 1}
              y={PAD + 1}
              width={SVG_W - PAD * 2 - 2}
              height={SVG_H - PAD * 2 - 2}
              rx="9"
            />
          </clipPath>
        </defs>

        {/* Room architectural floor & walls */}
        <rect
          x={PAD}
          y={PAD}
          width={SVG_W - PAD * 2}
          height={SVG_H - PAD * 2}
          rx="10"
          fill="#FFFFFF"
          stroke="#CBD5E1"
          strokeWidth="2"
        />

        {/* Zone labels */}
        <text x={toSvgX(-2.9)} y={toSvgY(4.25)} textAnchor="middle" fill="#64748B" fontSize="11" fontWeight="700" fontFamily="monospace">
          ZONE A · CARDIOLOGY
        </text>
        <text x={toSvgX(2.9)} y={toSvgY(4.25)} textAnchor="middle" fill="#64748B" fontSize="11" fontWeight="700" fontFamily="monospace">
          ZONE B · GENERAL
        </text>
        <text x={toSvgX(3.1)} y={toSvgY(-4.85)} textAnchor="middle" fill="#BE123C" fontSize="10" fontWeight="700" fontFamily="monospace">
          ER / DOCTOR DOOR
        </text>

        {/* Selected camera floor viewing footprint (clipped cleanly to room interior) */}
        {frustumSvgPoints && selectedCam?.enabled && (
          <g pointerEvents="none" clipPath="url(#guardian-room-clip)">
            <polygon
              points={frustumSvgPoints}
              fill={isPreview ? "rgba(2, 132, 199, 0.14)" : "rgba(13, 148, 136, 0.11)"}
              stroke={isPreview ? "#0284C7" : "#0D9488"}
              strokeWidth="1.5"
              strokeDasharray="6 4"
            />
          </g>
        )}

        {/* Static opaque room obstacles */}
        {STATIC_ROOM_OBSTACLES.map((obs) => {
          const cx = toSvgX(obs.center[0]);
          const cy = toSvgY(obs.center[2]);
          const w = scaleX(obs.size[0]);
          const h = scaleZ(obs.size[2]);
          return (
            <g key={obs.id} transform={`translate(${cx}, ${cy}) rotate(${-obs.yawDeg})`}>
              <rect
                x={-w / 2}
                y={-h / 2}
                width={w}
                height={h}
                rx="4"
                fill="#E2E8F0"
                stroke="#94A3B8"
                strokeWidth="1.2"
              />
              {obs.id === "frontdesk-counter" && (
                <text x="0" y="4" textAnchor="middle" fill="#475569" fontSize="10" fontWeight="700">
                  FRONTDESK
                </text>
              )}
            </g>
          );
        })}

        {/* Movable Privacy Screen obstacle */}
        {screen.enabled && (
          <g pointerEvents="none">
            <g
              transform={`translate(${toSvgX(screen.x)}, ${toSvgY(screen.z)}) rotate(${-screen.yawDeg})`}
            >
              <rect
                x={-scaleX(screen.widthM) / 2}
                y={-Math.max(7, scaleZ(screen.depthM)) / 2}
                width={scaleX(screen.widthM)}
                height={Math.max(7, scaleZ(screen.depthM))}
                rx="3"
                fill="#475569"
                stroke="#0F172A"
                strokeWidth="1.5"
              />
            </g>
            <text
              x={toSvgX(screen.x)}
              y={Math.min(SVG_H - PAD - 12, toSvgY(screen.z) + 34)}
              textAnchor="middle"
              fill="#334155"
              stroke="#FFFFFF"
              strokeWidth="3.5"
              paintOrder="stroke"
              fontSize="9"
              fontWeight="700"
              fontFamily="monospace"
            >
              SCREEN
            </text>
          </g>
        )}

        {/* 8 Monitored Seats colored strictly by room geometry classification */}
        {SEAT_ANCHORS.map((seat) => {
          const summary = coverage.seats[seat.seatId];
          const cls = summary?.classification ?? "outside_view";
          const st = styleForClass(cls);
          const cx = toSvgX(seat.seatPos[0]);
          const cy = toSvgY(seat.seatPos[1]);
          const isFocused = seat.seatId === focusedSeatId;

          return (
            <g
              key={seat.seatId}
              role="button"
              tabIndex={0}
              aria-label={`Inspect geometry coverage for Seat ${seat.seatId}: ${cls}`}
              onClick={() => onSelectSeat(seat.seatId)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectSeat(seat.seatId);
                }
              }}
              className="cursor-pointer focus:outline-none"
            >
              {isFocused && (
                <rect
                  x={cx - 27}
                  y={cy - 22}
                  width={54}
                  height={44}
                  rx="10"
                  fill="none"
                  stroke="#0284C7"
                  strokeWidth="2.5"
                />
              )}
              <rect
                x={cx - 22}
                y={cy - 17}
                width={44}
                height={34}
                rx="7"
                fill={st.fill}
                stroke={st.stroke}
                strokeWidth="2"
                strokeDasharray={cls === "outside_view" || cls === "disabled" ? "4 3" : undefined}
              />
              <text
                x={cx}
                y={cy - 2}
                textAnchor="middle"
                fill="#0F172A"
                fontSize="11"
                fontWeight="800"
                fontFamily="monospace"
              >
                {seat.seatId}
              </text>
              <text
                x={cx}
                y={cy + 11}
                textAnchor="middle"
                fill={st.text}
                fontSize="10"
                fontWeight="700"
              >
                {st.symbol} {summary?.redundant ? "2×" : ""}
              </text>
            </g>
          );
        })}

        {/* Crisp sightlines from selected camera to focused seat (stopping at first obstacle hit!) */}
        {selectedCam && selectedCam.enabled && focusedCamResult && (
          <g pointerEvents="none">
            {[focusedCamResult.head, focusedCamResult.chest].map((ray) => {
              const x1 = toSvgX(selectedCam.lensPos[0]);
              const y1 = toSvgY(selectedCam.lensPos[2]);
              const endPt = ray.hitPoint ?? ray.target;
              const x2 = toSvgX(endPt[0]);
              const y2 = toSvgY(endPt[2]);
              const color = ray.visible
                ? "#0D9488"
                : ray.reason === "blocked_by_obstacle"
                  ? "#E11D48"
                  : "#94A3B8";
              return (
                <g key={ray.anchor}>
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke={color}
                    strokeWidth={ray.anchor === "head" ? 2.2 : 1.5}
                    strokeDasharray={ray.visible ? undefined : "5 4"}
                  />
                  {ray.hitPoint && (
                    <g transform={`translate(${x2}, ${y2})`}>
                      <circle r="5.5" fill="#E11D48" stroke="#FFFFFF" strokeWidth="1.5" />
                      <line x1="-2.5" y1="-2.5" x2="2.5" y2="2.5" stroke="#FFFFFF" strokeWidth="1.4" />
                      <line x1="2.5" y1="-2.5" x2="-2.5" y2="2.5" stroke="#FFFFFF" strokeWidth="1.4" />
                    </g>
                  )}
                </g>
              );
            })}
          </g>
        )}

        {/* 4 Virtual Ceiling Domes (V1–V4) */}
        {cameras.map((cam) => {
          const cx = toSvgX(cam.lensPos[0]);
          const cy = toSvgY(cam.lensPos[2]);
          const selected = cam.id === selectedCameraId;
          const rad = (cam.yawDeg * Math.PI) / 180;
          const dirX = Math.sin(rad) * 16;
          const dirY = -Math.cos(rad) * 16;

          return (
            <g
              key={cam.id}
              role="button"
              tabIndex={0}
              aria-label={`Select virtual camera ${cam.id} (${cam.enabled ? "enabled" : "disabled"})`}
              onClick={() => onSelectCamera(cam.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectCamera(cam.id);
                }
              }}
              className="cursor-pointer focus:outline-none"
            >
              {cam.enabled && (
                <line
                  x1={cx}
                  y1={cy}
                  x2={cx + dirX}
                  y2={cy + dirY}
                  stroke={selected ? "#0284C7" : "#475569"}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              )}
              <circle
                cx={cx}
                cy={cy}
                r={selected ? 13 : 11}
                fill={cam.enabled ? (selected ? "#0284C7" : "#0F172A") : "#CBD5E1"}
                stroke={selected ? "#BAE6FD" : "#FFFFFF"}
                strokeWidth="2.5"
              />
              <text
                x={cx}
                y={cy + 3.5}
                textAnchor="middle"
                fill={cam.enabled ? "#FFFFFF" : "#475569"}
                fontSize="9.5"
                fontWeight="800"
                fontFamily="monospace"
              >
                {cam.id}
              </text>
            </g>
          );
        })}
      </svg>

      {/* Legend Strip */}
      <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-[10px] text-slate-600">
        <span className="inline-flex items-center gap-1 font-bold text-teal-700">✓ Clear (2/2 anchors)</span>
        <span className="inline-flex items-center gap-1 font-bold text-amber-700">◐ Partial (1/2)</span>
        <span className="inline-flex items-center gap-1 font-bold text-rose-700">✕ Blocked</span>
        <span className="inline-flex items-center gap-1 text-slate-500">— Outside view</span>
        <span className="ml-auto text-slate-500">2× = redundant</span>
      </div>
    </div>
  );
}

export default memo(GuardianPlan2D);
