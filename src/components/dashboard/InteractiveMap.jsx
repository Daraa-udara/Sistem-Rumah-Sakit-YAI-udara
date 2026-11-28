import React from 'react';
import { MapPin } from 'lucide-react';
import useWaitingRoomStore from '../../store/useWaitingRoomStore';

// Spacious 12-Bay Hospital Waiting Room Layout (3 Wings × 4 Seats)
const SEAT_LAYOUT = [
  // Wing A: Cardiology Priority
  { id: 'A1', x: 52, y: 126 },
  { id: 'A2', x: 220, y: 126 },
  { id: 'A3', x: 388, y: 126 },
  { id: 'A4', x: 556, y: 126 },
  // Wing B: General Observation
  { id: 'B1', x: 52, y: 244 },
  { id: 'B2', x: 220, y: 244 },
  { id: 'B3', x: 388, y: 244 },
  { id: 'B4', x: 556, y: 244 },
  // Wing C: Outpatient & Pediatric Triage
  { id: 'C1', x: 52, y: 362 },
  { id: 'C2', x: 220, y: 362 },
  { id: 'C3', x: 388, y: 362 },
  { id: 'C4', x: 556, y: 362 },
];

const DARK_SEAT_STYLES = {
  GREEN: {
    fill: 'rgba(16, 185, 129, 0.12)',
    stroke: '#10B981',
    text: '#34D399',
    badge: 'SAFE',
    badgeBg: 'rgba(6, 78, 59, 0.85)',
  },
  YELLOW: {
    fill: 'rgba(245, 158, 11, 0.16)',
    stroke: '#F59E0B',
    text: '#FBBF24',
    badge: 'SLEEP',
    badgeBg: 'rgba(120, 53, 15, 0.9)',
  },
  ORANGE: {
    fill: 'rgba(249, 115, 22, 0.2)',
    stroke: '#F97316',
    text: '#FB923C',
    badge: 'PAIN',
    badgeBg: 'rgba(124, 45, 18, 0.92)',
  },
  RED: {
    fill: 'rgba(244, 63, 94, 0.22)',
    stroke: '#F43F5E',
    text: '#FB7185',
    badge: 'FAINT',
    badgeBg: 'rgba(136, 19, 55, 0.92)',
  },
  CYAN: {
    fill: 'rgba(6, 182, 212, 0.18)',
    stroke: '#06B6D4',
    text: '#22D3EE',
    badge: 'DISPATCH',
    badgeBg: 'rgba(22, 78, 99, 0.92)',
  },
  IDLE: {
    fill: 'rgba(30, 41, 59, 0.35)',
    stroke: '#334155',
    text: '#94A3B8',
    badge: 'EMPTY',
    badgeBg: 'rgba(15, 23, 42, 0.85)',
  },
};

const LIGHT_SEAT_STYLES = {
  GREEN: {
    fill: 'rgba(16, 185, 129, 0.12)',
    stroke: '#059669',
    text: '#047857',
    badge: 'SAFE',
    badgeBg: 'rgba(209, 250, 229, 0.95)',
  },
  YELLOW: {
    fill: 'rgba(245, 158, 11, 0.16)',
    stroke: '#D97706',
    text: '#B45309',
    badge: 'SLEEP',
    badgeBg: 'rgba(254, 243, 199, 0.95)',
  },
  ORANGE: {
    fill: 'rgba(249, 115, 22, 0.16)',
    stroke: '#EA580C',
    text: '#C2410C',
    badge: 'PAIN',
    badgeBg: 'rgba(255, 237, 213, 0.95)',
  },
  RED: {
    fill: 'rgba(244, 63, 94, 0.16)',
    stroke: '#E11D48',
    text: '#BE123C',
    badge: 'FAINT',
    badgeBg: 'rgba(255, 228, 230, 0.95)',
  },
  CYAN: {
    fill: 'rgba(6, 182, 212, 0.16)',
    stroke: '#0891B2',
    text: '#0E7490',
    badge: 'DISPATCH',
    badgeBg: 'rgba(207, 250, 254, 0.95)',
  },
  IDLE: {
    fill: 'rgba(241, 245, 249, 0.85)',
    stroke: '#CBD5E1',
    text: '#64748B',
    badge: 'EMPTY',
    badgeBg: 'rgba(226, 232, 240, 0.9)',
  },
};

function formatClosedTimer(sec) {
  const s = Math.max(0, Math.round(sec || 0));
  if (s >= 60) {
    const mins = Math.floor(s / 60);
    const rem = s % 60;
    return `${mins}m ${rem}s`;
  }
  return `${s}s`;
}

export function InteractiveMap() {
  const seats = useWaitingRoomStore((s) => s.seats);
  const selectedSeatId = useWaitingRoomStore((s) => s.selectedSeatId);
  const theme = useWaitingRoomStore((s) => s.theme);
  const setSelectedSeatId = useWaitingRoomStore((s) => s.setSelectedSeatId);

  const isLight = theme === 'light';
  const styleMap = isLight ? LIGHT_SEAT_STYLES : DARK_SEAT_STYLES;

  const occupiedCount = Object.values(seats).filter((s) => s.status !== 'EMPTY').length;

  return (
    <section className="rounded-3xl border border-[#A6E3E9]/80 dark:border-slate-800/80 bg-white/75 dark:bg-slate-900/60 p-6 backdrop-blur-xl shadow-xs flex flex-col justify-between transition-colors duration-300">
      {/* Calm Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#CBF1F5] dark:bg-cyan-500/10 text-teal-600 dark:text-cyan-400">
            <MapPin className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-slate-800 dark:text-white">
              Hospital Waiting Hall • Main Floor Plan (12 Bays)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              3 Edge-AI Optical Monitoring Wings • Click any bay to bind live camera &amp; telemetry
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-950/60 px-3 py-1 font-mono-tech text-xs text-slate-600 dark:text-slate-300">
            {occupiedCount}/12 Occupied
          </span>
          <span className="rounded-xl border border-[#A6E3E9] dark:border-cyan-500/30 bg-[#E3FDFD] dark:bg-cyan-500/10 px-3 py-1 font-mono-tech text-xs font-semibold text-teal-700 dark:text-cyan-300">
            Target: Seat {selectedSeatId}
          </span>
        </div>
      </div>

      {/* Grand Spacious Architectural SVG Floor Plan (880 × 472) */}
      <div className="w-full overflow-hidden rounded-2xl border border-[#A6E3E9]/70 dark:border-slate-800/80 bg-[#F4FCFD] dark:bg-[#050911]">
        <svg
          viewBox="0 0 880 472"
          className="h-auto w-full block"
          role="img"
          aria-label="Spacious 12-Bay Hospital Waiting Room Interactive Floor Plan"
        >
          <defs>
            <pattern id="floorGridWide" width="28" height="28" patternUnits="userSpaceOnUse">
              <path
                d="M 28 0 L 0 0 0 28"
                fill="none"
                stroke={isLight ? 'rgba(148, 163, 184, 0.22)' : 'rgba(30, 41, 59, 0.35)'}
                strokeWidth="0.75"
              />
            </pattern>
            <linearGradient id="cctvCone" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop
                offset="0%"
                stopColor={isLight ? 'rgba(8, 145, 178, 0.14)' : 'rgba(6, 182, 212, 0.12)'}
              />
              <stop offset="100%" stopColor="rgba(6, 182, 212, 0)" />
            </linearGradient>
            <filter id="glowRedWide" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          <rect x="0" y="0" width="880" height="472" fill={isLight ? '#F4FCFD' : '#060A12'} />
          <rect x="0" y="0" width="880" height="472" fill="url(#floorGridWide)" />

          {/* Outer Hospital Hall Perimeter */}
          <rect
            x="16"
            y="14"
            width="848"
            height="444"
            rx="18"
            fill={isLight ? 'rgba(255, 255, 255, 0.55)' : 'rgba(15, 23, 42, 0.22)'}
            stroke={isLight ? '#A6E3E9' : '#1E293B'}
            strokeWidth="1.6"
          />

          {/* Subtle Ceiling CCTV Camera Coverage Cones */}
          <path d="M 32 84 L 280 210 L 140 310 Z" fill="url(#cctvCone)" pointerEvents="none" />
          <path d="M 718 84 L 460 210 L 600 320 Z" fill="url(#cctvCone)" pointerEvents="none" />

          {/* TOP-LEFT: Registration & Pharmacy Counter */}
          <g>
            <rect
              x="44"
              y="26"
              width="210"
              height="44"
              rx="12"
              fill={isLight ? 'rgba(226, 232, 240, 0.65)' : 'rgba(30, 41, 59, 0.45)'}
              stroke={isLight ? '#CBD5E1' : '#334155'}
              strokeWidth="1.2"
            />
            <text
              x="149"
              y="46"
              textAnchor="middle"
              fill={isLight ? '#334155' : '#CBD5E1'}
              fontSize="10"
              fontWeight="700"
              fontFamily="Space Grotesk, sans-serif"
              letterSpacing="0.8"
            >
              REGISTRATION &amp; PHARMACY
            </text>
            <text
              x="149"
              y="60"
              textAnchor="middle"
              fill={isLight ? '#64748B' : '#64748B'}
              fontSize="8"
              fontFamily="JetBrains Mono, monospace"
            >
              CHECK-IN COUNTER
            </text>
          </g>

          {/* TOP-CENTER: Main Frontdesk / Nurse Station */}
          <g>
            <rect
              x="284"
              y="24"
              width="360"
              height="48"
              rx="13"
              fill={isLight ? 'rgba(113, 201, 206, 0.24)' : 'rgba(6, 182, 212, 0.1)'}
              stroke={isLight ? '#71C9CE' : 'rgba(6, 182, 212, 0.4)'}
              strokeWidth="1.3"
            />
            <circle cx="306" cy="48" r="4" fill={isLight ? '#0891B2' : '#06B6D4'}>
              <animate attributeName="opacity" values="1;0.3;1" dur="2.2s" repeatCount="indefinite" />
            </circle>
            <text
              x="464"
              y="45"
              textAnchor="middle"
              fill={isLight ? '#0F172A' : '#E2E8F0'}
              fontSize="11.5"
              fontWeight="700"
              fontFamily="Space Grotesk, sans-serif"
              letterSpacing="1.1"
            >
              FRONTDESK / CENTRAL NURSE STATION
            </text>
            <text
              x="464"
              y="60"
              textAnchor="middle"
              fill={isLight ? '#0E7490' : '#38BDF8'}
              fontSize="8.5"
              fontFamily="JetBrains Mono, monospace"
            >
              12 EDGE-AI OPTICAL NODES • 60 FPS REAL-TIME TRIAGE
            </text>
          </g>

          {/* RIGHT CORRIDOR: ER Entrance + Ambulance Access + Wheelchair Bay */}
          <g>
            {/* ER Entrance */}
            <rect
              x="744"
              y="98"
              width="102"
              height="200"
              rx="13"
              fill={isLight ? 'rgba(244, 63, 94, 0.08)' : 'rgba(244, 63, 94, 0.06)'}
              stroke={isLight ? 'rgba(225, 29, 72, 0.35)' : 'rgba(244, 63, 94, 0.32)'}
              strokeWidth="1.3"
              strokeDasharray="5 4"
            />
            <line
              x1="864"
              y1="158"
              x2="864"
              y2="238"
              stroke={isLight ? '#F4FCFD' : '#060A12'}
              strokeWidth="4"
            />
            <line x1="864" y1="158" x2="864" y2="238" stroke="#F43F5E" strokeWidth="2.2" />

            <text
              x="795"
              y="186"
              textAnchor="middle"
              fill={isLight ? '#BE123C' : '#FDA4AF'}
              fontSize="11.5"
              fontWeight="700"
              fontFamily="Space Grotesk, sans-serif"
            >
              ER
            </text>
            <text
              x="795"
              y="202"
              textAnchor="middle"
              fill={isLight ? '#BE123C' : '#FDA4AF'}
              fontSize="9"
              fontWeight="600"
              fontFamily="JetBrains Mono, monospace"
            >
              ENTRANCE
            </text>
            <text
              x="795"
              y="218"
              textAnchor="middle"
              fill={isLight ? '#9F1239' : '#FB7185'}
              fontSize="7.5"
              fontFamily="JetBrains Mono, monospace"
            >
              RAPID ACCESS
            </text>

            {/* Wheelchair & Stretcher Waiting Zone */}
            <rect
              x="744"
              y="322"
              width="102"
              height="112"
              rx="13"
              fill={isLight ? 'rgba(113, 201, 206, 0.14)' : 'rgba(15, 23, 42, 0.55)'}
              stroke={isLight ? '#A6E3E9' : '#334155'}
              strokeWidth="1.2"
              strokeDasharray="4 4"
            />
            <text
              x="795"
              y="374"
              textAnchor="middle"
              fill={isLight ? '#0E7490' : '#94A3B8'}
              fontSize="9"
              fontWeight="700"
              fontFamily="Space Grotesk, sans-serif"
            >
              WHEELCHAIR
            </text>
            <text
              x="795"
              y="388"
              textAnchor="middle"
              fill={isLight ? '#475569' : '#64748B'}
              fontSize="8"
              fontFamily="JetBrains Mono, monospace"
            >
              &amp; STRETCHER BAY
            </text>
          </g>

          {/* Wing Section Headers & Corridor Dividers */}
          <text
            x="52"
            y="112"
            fill={isLight ? '#475569' : '#64748B'}
            fontSize="10"
            fontWeight="700"
            fontFamily="Inter, sans-serif"
            letterSpacing="0.9"
          >
            WING A — CARDIOLOGY PRIORITY (A1 – A4)
          </text>

          <line
            x1="44"
            y1="216"
            x2="718"
            y2="216"
            stroke={isLight ? 'rgba(148, 163, 184, 0.42)' : 'rgba(51, 65, 85, 0.42)'}
            strokeWidth="1"
            strokeDasharray="5 5"
          />

          <text
            x="52"
            y="232"
            fill={isLight ? '#475569' : '#64748B'}
            fontSize="10"
            fontWeight="700"
            fontFamily="Inter, sans-serif"
            letterSpacing="0.9"
          >
            WING B — GENERAL OBSERVATION (B1 – B4)
          </text>

          <line
            x1="44"
            y1="334"
            x2="718"
            y2="334"
            stroke={isLight ? 'rgba(148, 163, 184, 0.42)' : 'rgba(51, 65, 85, 0.42)'}
            strokeWidth="1"
            strokeDasharray="5 5"
          />

          <text
            x="52"
            y="350"
            fill={isLight ? '#475569' : '#64748B'}
            fontSize="10"
            fontWeight="700"
            fontFamily="Inter, sans-serif"
            letterSpacing="0.9"
          >
            WING C — OUTPATIENT &amp; PEDIATRIC TRIAGE (C1 – C4)
          </text>

          {/* 12 Clickable Waiting Room Bays */}
          {SEAT_LAYOUT.map(({ id, x, y }) => {
            const seat = seats[id];
            if (!seat) return null;

            const style = styleMap[seat.alertLevel] || styleMap.GREEN;
            const isSelected = selectedSeatId === id;
            const w = 148;
            const h = 74;
            const cx = x + w / 2;
            const cy = y + h / 2;

            return (
              <g
                key={id}
                onClick={() => setSelectedSeatId(id)}
                className="cursor-pointer"
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedSeatId(id);
                  }
                }}
              >
                {seat.alertLevel === 'RED' && (
                  <g pointerEvents="none">
                    <circle
                      cx={cx}
                      cy={cy}
                      r="30"
                      fill="none"
                      stroke="#F43F5E"
                      strokeWidth="2.2"
                      opacity="0.7"
                    >
                      <animate attributeName="r" from="28" to="76" dur="1.6s" repeatCount="indefinite" />
                      <animate attributeName="opacity" from="0.82" to="0" dur="1.6s" repeatCount="indefinite" />
                    </circle>
                  </g>
                )}

                {seat.alertLevel === 'ORANGE' && (
                  <rect
                    x={x - 3}
                    y={y - 3}
                    width={w + 6}
                    height={h + 6}
                    rx="15"
                    fill="none"
                    stroke="#F97316"
                    strokeWidth="1.8"
                    pointerEvents="none"
                  >
                    <animate attributeName="opacity" values="0.85;0.2;0.85" dur="1.1s" repeatCount="indefinite" />
                  </rect>
                )}

                <rect
                  x={x}
                  y={y}
                  width={w}
                  height={h}
                  rx="12"
                  fill={style.fill}
                  stroke={style.stroke}
                  strokeWidth={seat.alertLevel === 'RED' ? '2' : '1.4'}
                  filter={seat.alertLevel === 'RED' && !isLight ? 'url(#glowRedWide)' : undefined}
                />

                <circle cx={x + 15} cy={y + 20} r="3.6" fill={style.stroke} />
                <text
                  x={x + 26}
                  y={y + 24}
                  fill={isLight ? '#0F172A' : '#F8FAFC'}
                  fontSize="13.5"
                  fontWeight="700"
                  fontFamily="Space Grotesk, sans-serif"
                >
                  {id}
                </text>

                <rect
                  x={x + w - 66}
                  y={y + 10}
                  width="56"
                  height="18"
                  rx="6"
                  fill={style.badgeBg}
                />
                <text
                  x={x + w - 38}
                  y={y + 22}
                  textAnchor="middle"
                  fill={style.text}
                  fontSize="7.8"
                  fontWeight="700"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {style.badge}
                </text>

                <text
                  x={x + 13}
                  y={y + 45}
                  fill={isLight ? '#334155' : '#CBD5E1'}
                  fontSize="9.5"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {seat.patientCode}
                </text>

                <text
                  x={x + 13}
                  y={y + 62}
                  fill={isLight ? '#475569' : seat.alertLevel === 'IDLE' ? '#64748B' : '#94A3B8'}
                  fontSize="8.8"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {seat.alertLevel === 'YELLOW'
                    ? `Closed ${formatClosedTimer(seat.metrics?.eyesClosedSec)}`
                    : seat.alertLevel === 'ORANGE'
                    ? `Pain ${Math.round(seat.metrics?.painScore ?? 0)}%${
                        seat.metrics?.chestClutchDetected ? ' • Clutch' : ''
                      }`
                    : seat.alertLevel === 'RED'
                    ? `Tilt ${(seat.metrics?.headTiltDeg ?? 0).toFixed(1)}° • EAR ${(
                        seat.metrics?.ear ?? 0
                      ).toFixed(2)}`
                    : seat.alertLevel === 'CYAN'
                    ? 'Nurse en route'
                    : seat.alertLevel === 'IDLE'
                    ? 'Unoccupied'
                    : `EAR ${(seat.metrics?.ear ?? 0.31).toFixed(2)} • Tilt ${(
                        seat.metrics?.headTiltDeg ?? 3
                      ).toFixed(1)}°`}
                </text>

                {isSelected && (
                  <g
                    stroke={isLight ? '#0891B2' : '#22D3EE'}
                    strokeWidth="2.3"
                    fill="none"
                    pointerEvents="none"
                  >
                    <path d={`M ${x - 6} ${y + 11} L ${x - 6} ${y - 6} L ${x + 11} ${y - 6}`} />
                    <path
                      d={`M ${x + w - 11} ${y - 6} L ${x + w + 6} ${y - 6} L ${x + w + 6} ${
                        y + 11
                      }`}
                    />
                    <path
                      d={`M ${x + w + 6} ${y + h - 11} L ${x + w + 6} ${y + h + 6} L ${
                        x + w - 11
                      } ${y + h + 6}`}
                    />
                    <path
                      d={`M ${x + 11} ${y + h + 6} L ${x - 6} ${y + h + 6} L ${x - 6} ${
                        y + h - 11
                      }`}
                    />
                  </g>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Minimal Legend */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-500 dark:bg-emerald-400" /> Safe
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-amber-500 dark:bg-amber-400" /> Sleep
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-orange-500" /> Pain
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-rose-500" /> Faint
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-cyan-500 dark:bg-cyan-400" /> Dispatched
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-slate-400 dark:bg-slate-600" /> Empty
          </span>
        </div>
        <span className="font-mono-tech text-[11px] text-slate-500">
          3 WINGS • 12 BAYS MONITORED
        </span>
      </div>
    </section>
  );
}

export default InteractiveMap;
