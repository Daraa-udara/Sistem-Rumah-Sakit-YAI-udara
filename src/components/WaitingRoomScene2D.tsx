"use client";

import { memo } from "react";
import { getStatusMeta, isAlertStatus } from "@/lib/status";
import { formatClock } from "@/lib/clinicalMath";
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

  return (
    <svg
      viewBox={`0 0 ${SCENE_W} ${SCENE_H}`}
      className="block h-auto w-full min-w-[700px] select-none sm:min-w-0"
      role="img"
      aria-label="High-Neon 2D Hospital Waiting Room Floor Map"
    >
      <defs>
        <pattern id="hn-grid" width="32" height="32" patternUnits="userSpaceOnUse">
          <rect width="32" height="32" fill="#050A16" />
          <path d="M32 0H0V32" fill="none" stroke="#00F0FF" strokeOpacity="0.09" strokeWidth="1" />
        </pattern>
        <linearGradient id="hn-strip-cyan" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#00F0FF" stopOpacity="0.18" />
          <stop offset="50%" stopColor="#00F0FF" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#00FF9D" stopOpacity="0.4" />
        </linearGradient>
        <linearGradient id="hn-strip-er" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#00F0FF" stopOpacity="0.65" />
          <stop offset="60%" stopColor="#B537F2" stopOpacity="0.8" />
          <stop offset="100%" stopColor="#FF0055" stopOpacity="0.95" />
        </linearGradient>
        <filter id="hn-glow" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="4" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Outer Obsidian Architectural Shell */}
      <rect width={SCENE_W} height={SCENE_H} fill="#03060D" />
      <rect
        x={14}
        y={14}
        width={SCENE_W - 28}
        height={SCENE_H - 28}
        rx={16}
        fill="url(#hn-grid)"
        stroke="#00F0FF"
        strokeOpacity={0.28}
        strokeWidth={1.5}
      />

      {/* Illuminated Neon Floor Guidance Pathways to Emergency / Doctor Door */}
      <path
        d="M 500 560 L 500 135 L 795 135 L 795 106"
        fill="none"
        stroke="url(#hn-strip-er)"
        strokeWidth={4}
        strokeDasharray="10 6"
        filter="url(#hn-glow)"
      >
        <animate attributeName="stroke-dashoffset" values="32;0" dur="1.5s" repeatCount="indefinite" />
      </path>
      <path
        d="M 245 110 L 245 140 L 795 140"
        fill="none"
        stroke="url(#hn-strip-cyan)"
        strokeWidth={2}
        strokeOpacity={0.6}
      />

      {/* Frontdesk / Nurse Triage Console (Top-Left) */}
      <g>
        <rect
          x={26}
          y={22}
          width={310}
          height={90}
          rx={12}
          fill="#071225"
          stroke="#00F0FF"
          strokeOpacity={0.55}
          strokeWidth={1.5}
        />
        <rect
          x={40}
          y={76}
          width={282}
          height={22}
          rx={6}
          fill="#0C213E"
          stroke="#00F0FF"
          strokeWidth={1.2}
        />
        {/* Dual Telemetry Consoles */}
        <rect x={68} y={42} width={56} height={24} rx={4} fill="#031222" stroke="#00F0FF" strokeWidth={1.2} />
        <path d="M74 54 H86 L91 47 L97 60 L102 51 L107 54 H118" fill="none" stroke="#00FF9D" strokeWidth={1.6} />
        <rect x={144} y={42} width={56} height={24} rx={4} fill="#031222" stroke="#B537F2" strokeWidth={1.2} />
        <rect x={152} y={49} width={18} height={4} rx={1} fill="#B537F2" />
        <rect x={152} y={56} width={34} height={4} rx={1} fill="#00F0FF" opacity={0.7} />
        {/* On-Duty Frontdesk Nurse */}
        <circle cx={264} cy={54} r={10} fill="#00F0FF" fillOpacity={0.22} stroke="#00F0FF" strokeWidth={1.5} />
        <circle cx={264} cy={54} r={5.5} fill="#E0F9FF" />
        <text x={38} y={37} fill="#00F0FF" fontSize="10" fontWeight={800} letterSpacing="0.16em">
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
          fill="#060E1F"
          stroke="#B537F2"
          strokeOpacity={0.45}
          strokeWidth={1.2}
        />
        <text x={476} y={56} textAnchor="middle" fill="#D48BFF" fontSize="9.5" fontWeight={800} letterSpacing="0.16em">
          AEGISMED OPTICAL TELEMETRY
        </text>
        <text x={476} y={76} textAnchor="middle" fill="#E8FCFF" fontSize="12" fontWeight={700} fontFamily="ui-monospace, monospace">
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
          fill="#160718"
          stroke="#FF0055"
          strokeOpacity={0.65}
          strokeWidth={1.6}
        />
        <rect
          x={728}
          y={94}
          width={132}
          height={14}
          rx={4}
          fill="#FF0055"
          fillOpacity={0.32}
          stroke="#FF0055"
          strokeWidth={1.4}
          filter="url(#hn-glow)"
        />
        {/* Medical Cross Icon */}
        <rect x={636} y={45} width={22} height={8} rx={2} fill="#FF0055" filter="url(#hn-glow)" />
        <rect x={643} y={38} width={8} height={22} rx={2} fill="#FF0055" filter="url(#hn-glow)" />
        <text x={672} y={48} fill="#FF85AE" fontSize="10.5" fontWeight={800} letterSpacing="0.15em">
          EMERGENCY · DOCTOR TREATMENT BAY
        </text>
        <text x={672} y={68} fill="#E2F1FF" fontSize="11" fontWeight={600} fontFamily="ui-monospace, monospace">
          {doctorCount > 0 ? `${doctorCount} PATIENT(S) IN RAPID CARE` : "BAY READY · IMMEDIATE TRANSFER"}
        </text>
      </g>

      {/* Zone Dividers & Labels */}
      <line
        x1={500}
        y1={164}
        x2={500}
        y2={556}
        stroke="#00F0FF"
        strokeOpacity={0.2}
        strokeDasharray="6 6"
      />
      <text x={58} y={584} fill="#00F0FF" fillOpacity={0.75} fontSize="10.5" fontWeight={800} letterSpacing="0.18em">
        ZONE A · CARDIOLOGY PRIORITY (A1–A4)
      </text>
      <text
        x={942}
        y={584}
        textAnchor="end"
        fill="#B537F2"
        fillOpacity={0.85}
        fontSize="10.5"
        fontWeight={800}
        letterSpacing="0.18em"
      >
        ZONE B · GENERAL OBSERVATION (B1–B4)
      </text>

      {/* Wall-Mounted Smart CCTV Cameras + Translucent Neon FOV Cones */}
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
              fill="#00F0FF"
              fillOpacity={0.075}
            />
            <circle cx={cam.x} cy={cam.y} r={8} fill="#071225" stroke="#00F0FF" strokeWidth={2} />
            <circle cx={cam.x} cy={cam.y} r={3} fill="#00FF9D" />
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
            {/* Animated Neon Radar Shockwave Rings around Distressed Seats */}
            {alert && (
              <g pointerEvents="none">
                <circle
                  cx={cx}
                  cy={cy}
                  r={46}
                  fill="none"
                  stroke={meta.hex}
                  strokeWidth={isCodeBlue ? 3 : 2}
                  opacity={0.8}
                >
                  <animate
                    attributeName="r"
                    values="42;88"
                    dur={isCodeBlue ? "1.1s" : "1.8s"}
                    repeatCount="indefinite"
                  />
                  <animate
                    attributeName="opacity"
                    values="0.85;0"
                    dur={isCodeBlue ? "1.1s" : "1.8s"}
                    repeatCount="indefinite"
                  />
                </circle>
                {isCodeBlue && (
                  <circle cx={cx} cy={cy} r={42} fill="none" stroke="#FF0055" strokeWidth={2.2}>
                    <animate
                      attributeName="r"
                      values="42;96"
                      dur="1.1s"
                      begin="0.55s"
                      repeatCount="indefinite"
                    />
                    <animate
                      attributeName="opacity"
                      values="0.85;0"
                      dur="1.1s"
                      begin="0.55s"
                      repeatCount="indefinite"
                    />
                  </circle>
                )}
              </g>
            )}

            {/* Glowing Seat Bay Frame */}
            <rect
              x={b.x}
              y={b.y}
              width={b.w}
              height={b.h}
              rx={14}
              fill={meta.hex}
              fillOpacity={isCodeBlue ? 0.17 : alert ? 0.12 : 0.06}
              stroke={meta.hex}
              strokeOpacity={isSel ? 1 : alert ? 0.92 : 0.55}
              strokeWidth={isSel ? 3 : isCodeBlue ? 2.6 : 1.6}
              filter={isSel || alert ? "url(#hn-glow)" : undefined}
            />

            {/* Futuristic Waiting Chair Geometry */}
            <rect
              x={cx - 34}
              y={b.y + 18}
              width={68}
              height={12}
              rx={5}
              fill="#0E1B36"
              stroke={meta.hex}
              strokeOpacity={0.5}
              strokeWidth={1}
            />
            <rect
              x={cx - 30}
              y={b.y + 32}
              width={60}
              height={40}
              rx={9}
              fill="#0A152B"
              stroke="#1E355E"
              strokeWidth={1.2}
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
                  fill={isCodeBlue ? "#4A0B24" : isPain ? "#4A2008" : "#122B4A"}
                  stroke={meta.hex}
                  strokeWidth={1.6}
                />
                {/* Arms (clutched inward on Pain) */}
                <ellipse
                  cx={isPain ? -9 : -16}
                  cy={isPain ? 9 : 7}
                  rx={4.5}
                  ry={6}
                  fill="#94B9D8"
                />
                <ellipse
                  cx={isPain ? 9 : 16}
                  cy={isPain ? 9 : 7}
                  rx={4.5}
                  ry={6}
                  fill="#94B9D8"
                />
                {/* Head (shifted forward/sideways when slumped) */}
                <circle
                  cx={isCodeBlue ? 8 : 0}
                  cy={isCodeBlue ? 6 : 2}
                  r={10.5}
                  fill="#071124"
                  stroke={meta.hex}
                  strokeWidth={2}
                />
                <circle cx={isCodeBlue ? 8 : 0} cy={isCodeBlue ? 6 : 2} r={5} fill={meta.hex} fillOpacity={0.65} />
              </g>
            )}

            {/* Status Telemetry Plate inside Bay */}
            <g pointerEvents="none">
              <rect
                x={b.x + 8}
                y={b.y + b.h - 48}
                width={b.w - 16}
                height={40}
                rx={8}
                fill="#040914"
                fillOpacity={0.92}
                stroke={meta.hex}
                strokeOpacity={0.6}
                strokeWidth={1}
              />
              <circle cx={b.x + 18} cy={b.y + b.h - 34} r={3.6} fill={meta.hex} />
              <text
                x={b.x + 26}
                y={b.y + b.h - 30}
                fill="#FFFFFF"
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
                fill={alert ? meta.hex : "#8FB8D8"}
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
            ? "#FF0055"
            : job?.kind === "pain"
              ? "#FF5E00"
              : "#00F0FF";

        return (
          <g
            key={idx}
            style={{
              transform: `translate(${pos.x}px, ${pos.y}px)`,
              transition: "transform 650ms cubic-bezier(.4,0,.2,1)",
            }}
            pointerEvents="none"
          >
            <circle r={15} fill={color} fillOpacity={0.18} stroke={color} strokeWidth={1.6} />
            <circle r={7} fill="#FFFFFF" />
            <path d="M-3.5 0 H3.5 M0 -3.5 V3.5" stroke={color} strokeWidth={2} strokeLinecap="round" />
          </g>
        );
      })}

      {/* Bottom Entrance & Legend Strip */}
      <text x={500} y={616} textAnchor="middle" fill="#6D93B5" fontSize="10" fontWeight={700} letterSpacing="0.16em">
        CLICK ANY WAITING SEAT TO TRIGGER CLINICAL SCENARIOS OR DISPATCH FRONTDESK NURSE
      </text>
    </svg>
  );
}

export default memo(WaitingRoomScene2D);
