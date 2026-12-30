"use client";

import { memo } from "react";
import { getStatusMeta, isAlertStatus } from "@/lib/status";
import { formatClock } from "@/lib/clinicalMath";
import { isEmergencyCommandEnabled } from "@/lib/emergency/config";
import { useEmergencyStore } from "@/lib/emergency/useEmergencyStore";
import { isSilentSosEnabled } from "@/lib/sos/config";
import { useSosStaffStore } from "@/lib/sos/useSosStaffStore";
import type { BayROI, SeatState, SimScene } from "@/lib/types";

export const SCENE_W = 1000;
export const SCENE_H = 640;

const WAITING_AREA = { x: 40, y: 155, w: 920, h: 405 };

export function toSceneRoi(roi: BayROI): BayROI {
  return {
    x: (WAITING_AREA.x + roi.x * WAITING_AREA.w) / SCENE_W,
    y: (WAITING_AREA.y + roi.y * WAITING_AREA.h) / SCENE_H,
    w: (roi.w * WAITING_AREA.w) / SCENE_W,
    h: (roi.h * WAITING_AREA.h) / SCENE_H,
  };
}

function bayBox(roi: BayROI) {
  return {
    x: WAITING_AREA.x + roi.x * WAITING_AREA.w,
    y: WAITING_AREA.y + roi.y * WAITING_AREA.h,
    w: roi.w * WAITING_AREA.w,
    h: roi.h * WAITING_AREA.h,
  };
}

function nurseSpot(b: { x: number; y: number; w: number; h: number }) {
  const leftSide = b.x + b.w / 2 < SCENE_W / 2;
  return { x: leftSide ? b.x + b.w + 20 : b.x - 20, y: b.y + b.h / 2 };
}

interface Props {
  seats: SeatState[];
  clock: number;
  scene: SimScene;
  aiMode: boolean;
  selectedSeatId: string | null;
  onSelectSeat: (seatId: string) => void;
}

function WaitingRoomScene2D({
  seats,
  clock,
  scene,
  aiMode,
  selectedSeatId,
  onSelectSeat,
}: Props) {
  const byId = new Map(seats.map((s) => [s.id, s]));
  const nurses = scene.nurses ?? [];
  const doctorCount = scene.doctorBaySeats.length;
  const emergencyEnabled = isEmergencyCommandEnabled();
  const sosEnabled = isSilentSosEnabled();
  const sosRequests = useSosStaffStore((s) => s.requests);
  const sosBySeat = new Map<string, { count: number; urgent: boolean }>();
  if (sosEnabled) {
    for (const r of sosRequests) {
      if (r.status === "CLOSED") continue;
      const cur = sosBySeat.get(r.seatId) ?? { count: 0, urgent: false };
      cur.count += 1;
      if (r.urgent) cur.urgent = true;
      sosBySeat.set(r.seatId, cur);
    }
  }
  const emergencyFocusSeatId = useEmergencyStore((s) => {
    if (!emergencyEnabled) return null;
    if (s.demo.active) {
      return (
        s.demo.episodes.find((e) => e.episodeToken === s.demo.focusedEpisodeToken)?.seatId ?? null
      );
    }
    if (s.live.viewMode !== "expanded") return null;
    return (
      s.live.episodes.find((e) => e.episodeToken === s.live.focusedEpisodeToken)?.seatId ?? null
    );
  });

  return (
    <svg
      viewBox={`0 0 ${SCENE_W} ${SCENE_H}`}
      className="block h-auto w-full min-w-[700px] select-none sm:min-w-0"
      role="img"
      aria-label="Bright Clinical 2D Hospital Waiting Room Floor Map"
    >
      <defs>
        <pattern id="hn-grid" width="32" height="32" patternUnits="userSpaceOnUse">
          <rect width="32" height="32" fill="#F8FAFC" />
          <path d="M32 0H0V32" fill="none" stroke="#CBD5E1" strokeOpacity="0.45" strokeWidth="1" />
        </pattern>
        <linearGradient id="hn-strip-cyan" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#0284C7" stopOpacity="0.35" />
          <stop offset="50%" stopColor="#0284C7" stopOpacity="0.8" />
          <stop offset="100%" stopColor="#059669" stopOpacity="0.55" />
        </linearGradient>
        <linearGradient id="hn-strip-er" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#0284C7" stopOpacity="0.7" />
          <stop offset="60%" stopColor="#7C3AED" stopOpacity="0.75" />
          <stop offset="100%" stopColor="#E11D48" stopOpacity="0.9" />
        </linearGradient>
      </defs>

      {/* Outer Clean Architectural Floor Shell */}
      <rect width={SCENE_W} height={SCENE_H} fill="#EEF4FA" />
      <rect
        x={14}
        y={14}
        width={SCENE_W - 28}
        height={SCENE_H - 28}
        rx={16}
        fill="url(#hn-grid)"
        stroke="#CBD5E1"
        strokeWidth={1.6}
      />

      {/* Clinical Floor Guidance Pathways to Emergency / Doctor Door */}
      <path
        d="M 500 560 L 500 135 L 795 135 L 795 106"
        fill="none"
        stroke="url(#hn-strip-er)"
        strokeWidth={3.5}
        strokeDasharray="10 6"
      >
        <animate attributeName="stroke-dashoffset" values="32;0" dur="1.8s" repeatCount="indefinite" />
      </path>
      <path
        d="M 245 110 L 245 140 L 795 140"
        fill="none"
        stroke="url(#hn-strip-cyan)"
        strokeWidth={2}
        strokeOpacity={0.7}
      />

      {/* Frontdesk / Nurse Triage Console (Top-Left) */}
      <g>
        <rect
          x={26}
          y={22}
          width={310}
          height={90}
          rx={12}
          fill="#FFFFFF"
          stroke="#0284C7"
          strokeOpacity={0.45}
          strokeWidth={1.5}
        />
        <rect
          x={40}
          y={76}
          width={282}
          height={22}
          rx={6}
          fill="#E0F2FE"
          stroke="#7DD3FC"
          strokeWidth={1.2}
        />
        {/* Dual Telemetry Consoles */}
        <rect x={68} y={42} width={56} height={24} rx={4} fill="#F1F5F9" stroke="#0284C7" strokeWidth={1.2} />
        <path d="M74 54 H86 L91 47 L97 60 L102 51 L107 54 H118" fill="none" stroke="#059669" strokeWidth={1.8} />
        <rect x={144} y={42} width={56} height={24} rx={4} fill="#F1F5F9" stroke="#7C3AED" strokeWidth={1.2} />
        <rect x={152} y={49} width={18} height={4} rx={1} fill="#7C3AED" />
        <rect x={152} y={56} width={34} height={4} rx={1} fill="#0284C7" opacity={0.75} />
        {/* On-Duty Frontdesk Nurse */}
        <circle cx={264} cy={54} r={10} fill="#E0F2FE" stroke="#0284C7" strokeWidth={1.6} />
        <circle cx={264} cy={54} r={5} fill="#0284C7" />
        <text x={38} y={37} fill="#0369A1" fontSize="10" fontWeight={800} letterSpacing="0.14em">
          FRONTDESK · NURSE TRIAGE CONSOLE
        </text>
      </g>

      {/* Center Status Beacon Pill */}
      <g>
        <rect
          x={366}
          y={34}
          width={220}
          height={64}
          rx={12}
          fill="#FFFFFF"
          stroke="#CBD5E1"
          strokeWidth={1.4}
        />
        <text x={476} y={56} textAnchor="middle" fill="#6D28D9" fontSize="9.5" fontWeight={800} letterSpacing="0.14em">
          WATCHGUARD OPTICAL TELEMETRY
        </text>
        <text x={476} y={76} textAnchor="middle" fill="#0F172A" fontSize="12" fontWeight={700} fontFamily="ui-monospace, monospace">
          {aiMode ? "AI EDGE ACTIVE · 60 FPS" : "MANUAL VISUAL CHECK"}
        </text>
      </g>

      {/* Emergency / Doctor Room Entrance (Top-Right) */}
      <g>
        <rect
          x={614}
          y={22}
          width={360}
          height={90}
          rx={12}
          fill="#FFF1F2"
          stroke="#FB7185"
          strokeWidth={1.6}
        />
        <rect
          x={728}
          y={94}
          width={132}
          height={14}
          rx={4}
          fill="#FFE4E6"
          stroke="#E11D48"
          strokeWidth={1.4}
        />
        {/* Medical Cross Icon */}
        <rect x={636} y={45} width={22} height={8} rx={2} fill="#E11D48" />
        <rect x={643} y={38} width={8} height={22} rx={2} fill="#E11D48" />
        <text x={672} y={48} fill="#BE123C" fontSize="10.5" fontWeight={800} letterSpacing="0.14em">
          EMERGENCY · DOCTOR TREATMENT BAY
        </text>
        <text x={672} y={68} fill="#1E293B" fontSize="11" fontWeight={700} fontFamily="ui-monospace, monospace">
          {doctorCount > 0 ? `${doctorCount} PATIENT(S) IN RAPID CARE` : "BAY READY · IMMEDIATE TRANSFER"}
        </text>
      </g>

      {/* Zone Dividers & Labels */}
      <line
        x1={500}
        y1={164}
        x2={500}
        y2={556}
        stroke="#94A3B8"
        strokeOpacity={0.55}
        strokeDasharray="6 6"
      />
      <text x={58} y={584} fill="#0369A1" fontSize="10.5" fontWeight={800} letterSpacing="0.15em">
        ZONE A · CARDIOLOGY PRIORITY (A1–A4)
      </text>
      <text
        x={942}
        y={584}
        textAnchor="end"
        fill="#6D28D9"
        fontSize="10.5"
        fontWeight={800}
        letterSpacing="0.15em"
      >
        ZONE B · GENERAL OBSERVATION (B1–B4)
      </text>

      {/* Wall-Mounted Smart CCTV Cameras + Subtle Clinical FOV Cones */}
      {aiMode &&
        [
          { x: 30, y: 158, dx: 240, dy: 165 },
          { x: 970, y: 158, dx: -240, dy: 165 },
          { x: 30, y: 556, dx: 240, dy: -165 },
          { x: 970, y: 556, dx: -240, dy: -165 },
        ].map((cam, idx) => (
          <g key={idx} pointerEvents="none">
            <path
              d={`M ${cam.x} ${cam.y} L ${cam.x + cam.dx} ${cam.y + cam.dy * 0.45} L ${cam.x + cam.dx * 0.52} ${cam.y + cam.dy} Z`}
              fill="#0284C7"
              fillOpacity={0.07}
            />
            <circle cx={cam.x} cy={cam.y} r={8} fill="#FFFFFF" stroke="#0284C7" strokeWidth={2} />
            <circle cx={cam.x} cy={cam.y} r={3} fill="#059669" />
          </g>
        ))}

      {/* 8 Interactive Waiting Room Seats (A1–A4, B1–B4) */}
      {seats.map((seat) => {
        const b = bayBox(seat.roi);
        const cx = b.x + b.w / 2;
        const cy = b.y + b.h / 2;
        const meta = getStatusMeta(seat.status);
        const alert = isAlertStatus(seat.status);
        const isCodeBlue = seat.status === "CRITICAL_FAINT";
        const isPain = seat.status === "PAIN_DISTRESS";
        const isSleeping = seat.status === "SLEEPING_WARNING";
        const isEmpty = seat.status === "EMPTY";
        const isSel = selectedSeatId === seat.id;
        const elapsedMs = seat.alertStartedAt
          ? Math.max(0, clock - seat.alertStartedAt)
          : Math.max(0, clock - seat.statusSince);

        return (
          <g
            key={seat.id}
            className="cursor-pointer outline-none"
            role="button"
            tabIndex={0}
            aria-label={`${seat.label}: ${meta.label}, EAR ${seat.metrics.ear.toFixed(2)}, Tilt ${seat.metrics.headTiltDeg.toFixed(1)} degrees`}
            onClick={() => onSelectSeat(seat.id)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onSelectSeat(seat.id);
              }
            }}
          >
            {/* Clean Radar Alert Ring around Distressed Seats */}
            {alert && (
              <g pointerEvents="none">
                <circle
                  cx={cx}
                  cy={cy}
                  r={46}
                  fill="none"
                  stroke={meta.hex}
                  strokeWidth={isCodeBlue ? 2.8 : 2}
                  opacity={0.75}
                >
                  <animate
                    attributeName="r"
                    values="42;84"
                    dur={isCodeBlue ? "1.2s" : "1.9s"}
                    repeatCount="indefinite"
                  />
                  <animate
                    attributeName="opacity"
                    values="0.75;0"
                    dur={isCodeBlue ? "1.2s" : "1.9s"}
                    repeatCount="indefinite"
                  />
                </circle>
              </g>
            )}

            {/* Emergency Command Focus Ring (distinct from selectedSeatId!) */}
            {emergencyFocusSeatId === seat.id && (
              <rect
                x={b.x - 5}
                y={b.y - 5}
                width={b.w + 10}
                height={b.h + 10}
                rx={17}
                fill="none"
                stroke="#E11D48"
                strokeWidth={2.6}
                strokeDasharray="7 4"
                pointerEvents="none"
              />
            )}

            {/* Clean Bright Seat Bay Frame */}
            <rect
              x={b.x}
              y={b.y}
              width={b.w}
              height={b.h}
              rx={14}
              fill={alert ? meta.hex : "#FFFFFF"}
              fillOpacity={isCodeBlue ? 0.14 : alert ? 0.1 : 0.92}
              stroke={isSel ? "#0284C7" : meta.hex}
              strokeOpacity={isSel ? 1 : alert ? 0.9 : 0.45}
              strokeWidth={isSel ? 3 : isCodeBlue ? 2.4 : 1.5}
            />

            {/* Restrained High-Contrast Silent SOS Hand Marker (distinct from clinical status) */}
            {(() => {
              const sos = sosBySeat.get(seat.id);
              if (!sos) return null;
              const badgeColor = sos.urgent ? "#BE123C" : "#0F766E";
              return (
                <g
                  data-sos-2d-marker={seat.id}
                  transform={`translate(${b.x + b.w - 44} ${b.y - 10})`}
                  pointerEvents="none"
                >
                  <rect
                    x={0}
                    y={0}
                    width={46}
                    height={20}
                    rx={10}
                    fill={badgeColor}
                    stroke="#FFFFFF"
                    strokeWidth={1.8}
                  />
                  {/* Simple crisp raised hand glyph */}
                  <path
                    d="M11 13 V7.5 M13.5 13 V6.5 M16 13 V7.2 M18.5 13 V8.5 M11 12.5 C11 14.5 18.5 14.5 18.5 12.5"
                    fill="none"
                    stroke="#FFFFFF"
                    strokeWidth={1.4}
                    strokeLinecap="round"
                  />
                  <text
                    x={31}
                    y={13.5}
                    textAnchor="middle"
                    fill="#FFFFFF"
                    fontSize="9.5"
                    fontWeight={800}
                    fontFamily="ui-monospace, monospace"
                  >
                    {sos.count > 1 ? `×${sos.count}` : "SOS"}
                  </text>
                </g>
              );
            })()}

            {/* Clean Waiting Chair Geometry */}
            <rect
              x={cx - 34}
              y={b.y + 18}
              width={68}
              height={12}
              rx={5}
              fill="#E2E8F0"
              stroke={meta.hex}
              strokeOpacity={0.55}
              strokeWidth={1.2}
            />
            <rect
              x={cx - 30}
              y={b.y + 32}
              width={60}
              height={40}
              rx={9}
              fill="#F1F5F9"
              stroke="#CBD5E1"
              strokeWidth={1.3}
            />

            {/* Seated Patient Silhouette (posture reflects clinical state) */}
            {!isEmpty && (
              <g
                transform={`translate(${cx} ${b.y + 52}) rotate(${
                  isCodeBlue ? 34 : isPain ? -8 : 0
                })`}
              >
                {/* Shoulders */}
                <ellipse
                  cx={0}
                  cy={0}
                  rx={20}
                  ry={11}
                  fill={isCodeBlue ? "#FECDD3" : isPain ? "#FED7AA" : "#BAE6FD"}
                  stroke={meta.hex}
                  strokeWidth={1.8}
                />
                {/* Arms (clutched inward on Pain) */}
                <ellipse
                  cx={isPain ? -9 : -16}
                  cy={isPain ? 9 : 7}
                  rx={4.5}
                  ry={6}
                  fill="#64748B"
                />
                <ellipse
                  cx={isPain ? 9 : 16}
                  cy={isPain ? 9 : 7}
                  rx={4.5}
                  ry={6}
                  fill="#64748B"
                />
                {/* Head */}
                <circle
                  cx={isCodeBlue ? 8 : 0}
                  cy={isCodeBlue ? 6 : 2}
                  r={10.5}
                  fill="#FFFFFF"
                  stroke={meta.hex}
                  strokeWidth={2.2}
                />
                <circle cx={isCodeBlue ? 8 : 0} cy={isCodeBlue ? 6 : 2} r={5} fill={meta.hex} fillOpacity={0.75} />
              </g>
            )}

            {/* Crisp White Status Telemetry Plate inside Bay */}
            <g pointerEvents="none">
              <rect
                x={b.x + 8}
                y={b.y + b.h - 48}
                width={b.w - 16}
                height={40}
                rx={8}
                fill="#FFFFFF"
                fillOpacity={0.96}
                stroke={meta.hex}
                strokeOpacity={0.65}
                strokeWidth={1.2}
              />
              <circle cx={b.x + 18} cy={b.y + b.h - 34} r={3.6} fill={meta.hex} />
              <text
                x={b.x + 26}
                y={b.y + b.h - 30}
                fill="#0F172A"
                fontSize="11.5"
                fontWeight={800}
              >
                {seat.label}
              </text>
              <text
                x={b.x + b.w - 14}
                y={b.y + b.h - 30}
                textAnchor="end"
                fill={meta.hex}
                fontSize="10.5"
                fontWeight={800}
                fontFamily="ui-monospace, monospace"
              >
                {isEmpty ? "OPEN" : alert ? formatClock(elapsedMs) : `EAR ${seat.metrics.ear.toFixed(2)}`}
              </text>
              <text
                x={b.x + 15}
                y={b.y + b.h - 14}
                fill={alert ? meta.hex : "#475569"}
                fontSize="9"
                fontWeight={700}
                fontFamily="ui-monospace, monospace"
              >
                {meta.shortLabel}
                {!isEmpty && ` · ${seat.metrics.headTiltDeg.toFixed(0)}°`}
                {isSleeping && " · ZZZ"}
                {seat.postureContext === "LOOKING_DOWN_PHONE" && seat.status === "SAFE" && " · PHONE OK"}
              </text>
            </g>
          </g>
        );
      })}

      {/* Animated Rapid-Response Nurses Moving from Frontdesk to Active Seats */}
      {nurses.map((job, idx) => {
        const target = job ? byId.get(job.seatId) : undefined;
        const pos = target
          ? nurseSpot(bayBox(target.roi))
          : { x: 110 + idx * 54, y: 126 };
        const color =
          job?.kind === "code_blue"
            ? "#E11D48"
            : job?.kind === "pain"
              ? "#EA580C"
              : "#0284C7";

        return (
          <g
            key={idx}
            style={{
              transform: `translate(${pos.x}px, ${pos.y}px)`,
              transition: "transform 650ms cubic-bezier(.4,0,.2,1)",
            }}
            pointerEvents="none"
          >
            <circle r={15} fill={color} fillOpacity={0.16} stroke={color} strokeWidth={1.8} />
            <circle r={8} fill="#FFFFFF" stroke={color} strokeWidth={1.4} />
            <path d="M-3.5 0 H3.5 M0 -3.5 V3.5" stroke={color} strokeWidth={2.2} strokeLinecap="round" />
          </g>
        );
      })}

      {/* Bottom Entrance & Legend Strip */}
      <text x={500} y={616} textAnchor="middle" fill="#475569" fontSize="10" fontWeight={700} letterSpacing="0.14em">
        CLICK ANY WAITING SEAT TO TRIGGER CLINICAL SCENARIOS OR DISPATCH FRONTDESK NURSE
      </text>
    </svg>
  );
}

export default memo(WaitingRoomScene2D);
