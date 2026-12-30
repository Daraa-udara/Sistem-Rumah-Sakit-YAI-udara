"use client";

import React, { useMemo, useState } from "react";
import { CameraOff, RotateCcw, Users, Video } from "lucide-react";
import { SANDBOX_SEAT_ORDER, type SandboxCameraId, type SandboxSeatId } from "@/lib/sandbox/config";
import {
  computeRouteForAnchor,
  SANDBOX_CAMERA_TABLE,
  SANDBOX_PHYSICAL_ANCHORS,
} from "@/lib/sandbox/layout";
import type {
  SandboxAnchorId,
  SandboxPlanConfig,
  SandboxPlaybackSnapshot,
  SandboxSnapshotParticipant,
} from "@/lib/sandbox/types";

interface SandboxRoomSVGProps {
  plan: SandboxPlanConfig;
  snapshot: SandboxPlaybackSnapshot;
  travelSpeed: number;
  editable?: boolean;
  onMoveSeat?: (seatId: SandboxSeatId, targetAnchor: SandboxAnchorId) => void;
  onResetLayout?: () => void;
  onSelectIncident?: (eventId: string) => void;
  selectedIncidentId?: string | null;
  compact?: boolean;
}

// World bounds: x in [-5.8, 7.6], z in [-4.8, 3.2] -> SVG viewBox 540 x 360
function worldToSvg(x: number, z: number): { sx: number; sy: number } {
  const sx = ((x + 5.8) / 13.6) * 516 + 12;
  const sy = ((z + 4.8) / 8.2) * 336 + 12;
  return { sx, sy };
}

function stageBadge(p: SandboxSnapshotParticipant | undefined): {
  fill: string;
  stroke: string;
  text: string;
  symbol: string;
  label: string;
} {
  if (!p) {
    return {
      fill: "#F8FAFC",
      stroke: "#CBD5E1",
      text: "#64748B",
      symbol: "·",
      label: "Empty",
    };
  }
  if (p.incidentStage === "none" || p.incidentStage === "completed") {
    return {
      fill: "#ECFDF5",
      stroke: "#10B981",
      text: "#047857",
      symbol: "✓",
      label: "Safe",
    };
  }
  if (p.incidentStage === "unnoticed") {
    return {
      fill: "#FEF2F2",
      stroke: "#F43F5E",
      text: "#BE123C",
      symbol: "?",
      label: p.incidentKind === "code_blue" ? "Unnoticed CB" : "Unnoticed",
    };
  }
  if (p.incidentStage === "awaiting_nurse") {
    return {
      fill: "#FFE4E6",
      stroke: "#E11D48",
      text: "#9F1239",
      symbol: "!",
      label: "Needs nurse",
    };
  }
  if (p.incidentStage === "nurse_en_route") {
    return {
      fill: "#FFF7ED",
      stroke: "#F97316",
      text: "#C2410C",
      symbol: "→",
      label: "Nurse en route",
    };
  }
  if (p.incidentStage === "on_scene") {
    return {
      fill: "#EEF2FF",
      stroke: "#4F46E5",
      text: "#3730A3",
      symbol: "●",
      label: "On scene",
    };
  }
  if (p.incidentStage === "awaiting_bay") {
    return {
      fill: "#FEF3C7",
      stroke: "#D97706",
      text: "#92400E",
      symbol: `Q${p.bayQueuePosition ?? 1}`,
      label: "Awaiting bay",
    };
  }
  return {
    fill: "#F1F5F9",
    stroke: "#94A3B8",
    text: "#334155",
    symbol: "·",
    label: "Active",
  };
}

export default function SandboxRoomSVG({
  plan,
  snapshot,
  travelSpeed,
  editable = false,
  onMoveSeat,
  onResetLayout,
  onSelectIncident,
  selectedIncidentId,
  compact = false,
}: SandboxRoomSVGProps) {
  const [selectedSeatForMove, setSelectedSeatForMove] = useState<SandboxSeatId | null>(null);
  const [showIntakeList, setShowIntakeList] = useState(false);

  const anchorToSeat = useMemo(() => {
    const map = new Map<SandboxAnchorId, SandboxSeatId>();
    for (const seatId of SANDBOX_SEAT_ORDER) {
      map.set(plan.layout[seatId], seatId);
    }
    return map;
  }, [plan.layout]);

  const activeOutageSet = useMemo(
    () => new Set<SandboxCameraId>(snapshot.activeOutageCameras),
    [snapshot.activeOutageCameras],
  );

  // Camera coverage status per anchor
  const cameraStates = useMemo(() => {
    return (Object.keys(SANDBOX_CAMERA_TABLE) as SandboxCameraId[]).map((camId) => {
      const def = SANDBOX_CAMERA_TABLE[camId];
      const enabled = plan.cameras[camId].enabled;
      const outaged = activeOutageSet.has(camId);
      const active = plan.observationMode === "assisted" && enabled && !outaged;
      return { camId, def, enabled, outaged, active };
    });
  }, [plan.cameras, plan.observationMode, activeOutageSet]);

  const handleAnchorClick = (anchorId: SandboxAnchorId) => {
    const occupantSeat = anchorToSeat.get(anchorId);
    if (!editable) {
      if (occupantSeat) {
        const p = snapshot.seatedBySeatId[occupantSeat];
        if (p?.incidentId && onSelectIncident) onSelectIncident(p.incidentId);
      }
      return;
    }

    if (!selectedSeatForMove) {
      if (occupantSeat) setSelectedSeatForMove(occupantSeat);
      return;
    }

    if (occupantSeat === selectedSeatForMove) {
      setSelectedSeatForMove(null);
      return;
    }

    if (onMoveSeat) {
      onMoveSeat(selectedSeatForMove, anchorId);
    }
    setSelectedSeatForMove(null);
  };

  const frontdeskPt = worldToSvg(-1.58, -4.05);
  const intakePt = worldToSvg(-4.4, -4.05);
  const aislePt = worldToSvg(0, 0);

  return (
    <div className="flex flex-col gap-2">
      {/* Interactive edit helper strip */}
      {editable && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-indigo-200 bg-indigo-50/70 px-2.5 py-1.5 text-[11px] text-indigo-900">
          <span>
            {selectedSeatForMove
              ? `Moving Seat ${selectedSeatForMove} — click another seat to swap or an open X1/X2 floor anchor.`
              : "Click any seat chair to reposition or swap it. Nurse routes & camera zones update automatically."}
          </span>
          <div className="flex items-center gap-1.5">
            {selectedSeatForMove && (
              <button
                type="button"
                onClick={() => setSelectedSeatForMove(null)}
                className="rounded border border-indigo-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-indigo-700 hover:bg-indigo-50 cursor-pointer"
              >
                Cancel
              </button>
            )}
            {onResetLayout && (
              <button
                type="button"
                onClick={() => {
                  setSelectedSeatForMove(null);
                  onResetLayout();
                }}
                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                Reset layout
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main SVG room */}
      <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-50/80">
        <svg
          viewBox="0 0 540 360"
          className={`w-full select-none ${compact ? "max-h-[250px]" : "max-h-[320px]"}`}
          role="img"
          aria-label={`${plan.name} simulated waiting room layout`}
        >
          {/* Room floor grid */}
          <rect x="8" y="8" width="524" height="344" rx="10" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
          <line x1={aislePt.sx} y1="88" x2={aislePt.sx} y2="338" stroke="#E2E8F0" strokeWidth="18" strokeLinecap="round" />
          <text x={aislePt.sx} y="345" textAnchor="middle" fontSize="8" fontFamily="monospace" fill="#94A3B8">
            CENTRAL AISLE
          </text>

          {/* Assumed Camera Coverage Footprints (V1..V4) */}
          {cameraStates.map(({ camId, def, active, outaged, enabled }) => {
            const camSvg = worldToSvg(def.x, def.z);
            const coveredAnchorIds = (Object.keys(SANDBOX_PHYSICAL_ANCHORS) as SandboxAnchorId[]).filter(
              (aid) => SANDBOX_PHYSICAL_ANCHORS[aid].coveredByCameras.includes(camId),
            );
            const pts = coveredAnchorIds.map((aid) => {
              const a = SANDBOX_PHYSICAL_ANCHORS[aid];
              return worldToSvg(a.x, a.z);
            });
            const minX = Math.min(...pts.map((p) => p.sx)) - 32;
            const maxX = Math.max(...pts.map((p) => p.sx)) + 32;
            const minY = Math.min(...pts.map((p) => p.sy)) - 24;
            const maxY = Math.max(...pts.map((p) => p.sy)) + 24;
            return (
              <g key={camId}>
                <rect
                  x={minX}
                  y={minY}
                  width={maxX - minX}
                  height={maxY - minY}
                  rx="8"
                  fill={active ? "rgba(79,70,229,0.05)" : outaged || !enabled ? "rgba(225,29,72,0.05)" : "rgba(148,163,184,0.04)"}
                  stroke={active ? "rgba(79,70,229,0.28)" : outaged || !enabled ? "rgba(225,29,72,0.4)" : "#CBD5E1"}
                  strokeWidth="1"
                  strokeDasharray={active ? "none" : "4 3"}
                />
                <circle
                  cx={camSvg.sx}
                  cy={Math.max(22, Math.min(338, camSvg.sy))}
                  r="7"
                  fill={active ? "#4F46E5" : outaged || !enabled ? "#E11D48" : "#94A3B8"}
                />
                <text
                  x={camSvg.sx}
                  y={Math.max(22, Math.min(338, camSvg.sy)) + 3}
                  textAnchor="middle"
                  fontSize="7"
                  fontWeight="700"
                  fill="#FFFFFF"
                  fontFamily="monospace"
                >
                  {camId}
                </text>
              </g>
            );
          })}

          {/* Frontdesk / Nurse Dispatch Station */}
          <rect
            x={frontdeskPt.sx - 66}
            y={frontdeskPt.sy - 20}
            width="132"
            height="36"
            rx="7"
            fill="#F8FAFC"
            stroke="#4F46E5"
            strokeWidth="1.5"
          />
          <text
            x={frontdeskPt.sx}
            y={frontdeskPt.sy - 4}
            textAnchor="middle"
            fontSize="8.5"
            fontWeight="700"
            fill="#1E293B"
            fontFamily="monospace"
          >
            FRONTDESK DISPATCH
          </text>
          <text
            x={frontdeskPt.sx}
            y={frontdeskPt.sy + 9}
            textAnchor="middle"
            fontSize="7.5"
            fill="#4F46E5"
            fontFamily="monospace"
          >
            {plan.nurses} NURSE{plan.nurses > 1 ? "S" : ""} · {plan.observationMode.toUpperCase()}
          </text>

          {/* Intake Queue Zone */}
          <rect
            x={intakePt.sx - 44}
            y={intakePt.sy - 18}
            width="88"
            height="42"
            rx="7"
            fill={snapshot.intakeQueueIds.length > 0 ? "#FEF3C7" : "#F8FAFC"}
            stroke={snapshot.intakeQueueIds.length > 0 ? "#D97706" : "#CBD5E1"}
            strokeWidth="1.3"
          />
          <text
            x={intakePt.sx}
            y={intakePt.sy - 3}
            textAnchor="middle"
            fontSize="7.5"
            fontWeight="700"
            fill="#475569"
            fontFamily="monospace"
          >
            INTAKE QUEUE
          </text>
          <text
            x={intakePt.sx}
            y={intakePt.sy + 12}
            textAnchor="middle"
            fontSize="11"
            fontWeight="800"
            fill={snapshot.intakeQueueIds.length > 0 ? "#B45309" : "#64748B"}
            fontFamily="monospace"
          >
            {snapshot.intakeQueueIds.length} waiting
          </text>

          {/* Doctor Bays (1..4) */}
          <g>
            <rect
              x="408"
              y="26"
              width="116"
              height={32 + plan.doctorBays * 34}
              rx="8"
              fill="#F8FAFC"
              stroke="#0284C7"
              strokeWidth="1.5"
            />
            <text
              x="466"
              y="42"
              textAnchor="middle"
              fontSize="8"
              fontWeight="700"
              fill="#0369A1"
              fontFamily="monospace"
            >
              DOCTOR BAYS ({plan.doctorBays})
            </text>
            {Array.from({ length: plan.doctorBays }, (_, i) => {
              const occ = snapshot.bays[i];
              const by = 52 + i * 32;
              return (
                <g key={i}>
                  <rect
                    x="414"
                    y={by}
                    width="104"
                    height="26"
                    rx="5"
                    fill={occ ? "#E0F2FE" : "#FFFFFF"}
                    stroke={occ ? "#0284C7" : "#CBD5E1"}
                    strokeWidth="1.2"
                  />
                  <text
                    x="420"
                    y={by + 16}
                    fontSize="7.8"
                    fontWeight="700"
                    fill="#0F172A"
                    fontFamily="monospace"
                  >
                    B{i + 1}: {occ ? `${occ.participantId} (${occ.incidentId})` : "Free"}
                  </text>
                </g>
              );
            })}
            {snapshot.awaitingBayEventIds.length > 0 && (
              <g>
                <rect
                  x="414"
                  y={52 + plan.doctorBays * 32 + 6}
                  width="104"
                  height="22"
                  rx="5"
                  fill="#FEF3C7"
                  stroke="#D97706"
                  strokeWidth="1.2"
                />
                <text
                  x="466"
                  y={52 + plan.doctorBays * 32 + 20}
                  textAnchor="middle"
                  fontSize="8"
                  fontWeight="700"
                  fill="#92400E"
                  fontFamily="monospace"
                >
                  Bay Queue: {snapshot.awaitingBayEventIds.length}
                </text>
              </g>
            )}
          </g>

          {/* Active Nurse Routes */}
          {snapshot.nurses.map((nurse) => {
            if (nurse.status === "idle" || !nurse.seatOrIntake) return null;
            const anchorForNurse: SandboxAnchorId | "INTAKE" =
              nurse.seatOrIntake === "INTAKE" || nurse.seatOrIntake === "Intake"
                ? "INTAKE"
                : plan.layout[nurse.seatOrIntake as SandboxSeatId] ?? "A1";
            const route = computeRouteForAnchor(anchorForNurse, travelSpeed);
            const pathD = route.points
              .map((pt, idx) => {
                const s = worldToSvg(pt[0], pt[2]);
                return `${idx === 0 ? "M" : "L"}${s.sx.toFixed(1)},${s.sy.toFixed(1)}`;
              })
              .join(" ");
            return (
              <path
                key={`route-${nurse.nurseIndex}`}
                d={pathD}
                fill="none"
                stroke={nurse.status === "returning" ? "#94A3B8" : "#4F46E5"}
                strokeWidth="2.2"
                strokeDasharray="5 3"
                opacity="0.75"
              />
            );
          })}

          {/* Physical Anchors & Seated Participants */}
          {(Object.keys(SANDBOX_PHYSICAL_ANCHORS) as SandboxAnchorId[]).map((anchorId) => {
            const anchor = SANDBOX_PHYSICAL_ANCHORS[anchorId];
            const occupantSeat = anchorToSeat.get(anchorId);
            // Hide empty X1/X2 extra anchors unless in edit mode
            if (!occupantSeat && !editable) return null;

            const { sx, sy } = worldToSvg(anchor.x, anchor.z);
            const participant = occupantSeat ? snapshot.seatedBySeatId[occupantSeat] : undefined;
            const style = occupantSeat
              ? stageBadge(participant)
              : {
                  fill: "#EEF2FF",
                  stroke: "#818CF8",
                  text: "#4338CA",
                  symbol: "+",
                  label: "Open slot",
                };
            const routePreview = computeRouteForAnchor(anchorId, travelSpeed);
            const isSelectedMove = occupantSeat && selectedSeatForMove === occupantSeat;
            const isSelectedInc =
              participant?.incidentId && selectedIncidentId === participant.incidentId;

            return (
              <g
                key={anchorId}
                onClick={() => handleAnchorClick(anchorId)}
                className="cursor-pointer"
              >
                <rect
                  x={sx - 28}
                  y={sy - 20}
                  width="56"
                  height="40"
                  rx="7"
                  fill={style.fill}
                  stroke={isSelectedMove ? "#4F46E5" : isSelectedInc ? "#0F172A" : style.stroke}
                  strokeWidth={isSelectedMove || isSelectedInc ? "2.6" : "1.5"}
                  strokeDasharray={!occupantSeat ? "3 2" : "none"}
                />
                <text
                  x={sx - 22}
                  y={sy - 6}
                  fontSize="9.5"
                  fontWeight="800"
                  fill="#0F172A"
                  fontFamily="monospace"
                >
                  {occupantSeat ?? anchorId}
                </text>
                <text
                  x={sx + 22}
                  y={sy - 6}
                  textAnchor="end"
                  fontSize="9.5"
                  fontWeight="800"
                  fill={style.text}
                  fontFamily="monospace"
                >
                  {style.symbol}
                </text>
                <text
                  x={sx}
                  y={sy + 7}
                  textAnchor="middle"
                  fontSize="7.5"
                  fontWeight="600"
                  fill={style.text}
                  fontFamily="monospace"
                >
                  {occupantSeat ? (participant ? participant.participantId : "Open") : `Snap ${anchorId}`}
                </text>
                <text
                  x={sx}
                  y={sy + 16}
                  textAnchor="middle"
                  fontSize="6.8"
                  fill="#64748B"
                  fontFamily="monospace"
                >
                  {editable
                    ? `${routePreview.travelSec}s · ${anchor.coveredByCameras[0] ?? "none"}`
                    : occupantSeat && anchorId !== occupantSeat
                      ? `@${anchorId} (${routePreview.travelSec}s)`
                      : style.label}
                </text>
              </g>
            );
          })}

          {/* Animated Nurse Tokens */}
          {snapshot.nurses.map((nurse) => {
            const { sx, sy } = worldToSvg(nurse.x, nurse.z);
            const active = nurse.status !== "idle";
            return (
              <g key={`nurse-${nurse.nurseIndex}`}>
                <circle
                  cx={sx}
                  cy={sy}
                  r="10"
                  fill={active ? "#4F46E5" : "#0F172A"}
                  stroke="#FFFFFF"
                  strokeWidth="2"
                />
                <text
                  x={sx}
                  y={sy + 3.2}
                  textAnchor="middle"
                  fontSize="8"
                  fontWeight="800"
                  fill="#FFFFFF"
                  fontFamily="monospace"
                >
                  N{nurse.nurseIndex}
                </text>
                {active && nurse.seatOrIntake && (
                  <g>
                    <rect
                      x={sx + 11}
                      y={sy - 9}
                      width="44"
                      height="16"
                      rx="4"
                      fill="#1E1B4B"
                      opacity="0.92"
                    />
                    <text
                      x={sx + 33}
                      y={sy + 2}
                      textAnchor="middle"
                      fontSize="7"
                      fontWeight="700"
                      fill="#FFFFFF"
                      fontFamily="monospace"
                    >
                      {nurse.status === "returning" ? "ret" : nurse.seatOrIntake}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Compact Legend & Expandable Intake Queue List */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-600">
        <div className="flex flex-wrap items-center gap-2 font-mono">
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-2 w-2 rounded-full bg-emerald-500" /> ✓ Safe
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-2 w-2 rounded-full bg-rose-600" /> ! Needs nurse
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-2 w-2 rounded-full bg-orange-500" /> → En route
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-2 w-2 rounded-full bg-indigo-600" /> ● On scene
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-2 w-2 rounded-full bg-amber-500" /> Q Bay wait
          </span>
          <span className="inline-flex items-center gap-1 text-slate-500">
            {snapshot.activeOutageCameras.length > 0 ? (
              <>
                <CameraOff className="h-3 w-3 text-rose-600" />
                Outage: {snapshot.activeOutageCameras.join(", ")}
              </>
            ) : (
              <>
                <Video className="h-3 w-3 text-indigo-600" />
                Assumed cams
              </>
            )}
          </span>
        </div>

        {snapshot.intakeQueueIds.length > 0 && (
          <button
            type="button"
            onClick={() => setShowIntakeList((v) => !v)}
            className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-800 hover:bg-amber-100 cursor-pointer"
          >
            <Users className="h-3 w-3" />
            {showIntakeList ? "Hide" : "Show"} {snapshot.intakeQueueIds.length} intake
          </button>
        )}
      </div>

      {showIntakeList && snapshot.intakeQueueIds.length > 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50/60 px-2.5 py-2 font-mono text-[10px] text-amber-900">
          <div className="font-semibold mb-1">Intake Overflow Queue (FIFO):</div>
          <div className="flex flex-wrap gap-1">
            {snapshot.intakeQueueIds.map((pid) => (
              <span key={pid} className="rounded bg-white px-1.5 py-0.5 border border-amber-200">
                {pid}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
