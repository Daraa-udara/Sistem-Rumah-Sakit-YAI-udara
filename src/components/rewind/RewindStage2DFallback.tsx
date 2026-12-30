"use client";

import { memo } from "react";
import { AlertTriangle, CheckCircle2, EyeOff, Smartphone } from "lucide-react";
import { getStatusMeta } from "@/lib/status";
import type { RewindEvaluatedFrame } from "@/lib/rewind/types";

function SingleFigureSvg({
  label,
  subtitle,
  frame,
  showPoseOverlay,
}: {
  label: string;
  subtitle?: string;
  frame: RewindEvaluatedFrame;
  showPoseOverlay: boolean;
}) {
  const { pose } = frame;
  const meta = getStatusMeta(frame.status);
  const torsoDeg = Math.round((pose.torsoRollRad * 180) / Math.PI);
  const headDeg = Math.round((pose.headRollRad * 180) / Math.PI);
  const pitchOffsetY = Math.round(pose.headPitchRad * 18);

  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-gradient-to-b from-slate-50 to-slate-100/80 p-3">
      <div className="mb-1.5 flex w-full items-center justify-between gap-2 text-[11px]">
        <div>
          <span className="font-display font-bold text-slate-900">{label}</span>
          {subtitle && <span className="ml-1.5 text-slate-500">{subtitle}</span>}
        </div>
        {frame.reliable ? (
          <span
            className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[9.5px] font-bold"
            style={{
              borderColor: `${meta.hex}45`,
              backgroundColor: `${meta.hex}14`,
              color: meta.hex,
            }}
          >
            {frame.status === "CRITICAL_FAINT" ? (
              <AlertTriangle className="h-2.5 w-2.5" />
            ) : pose.holdingPhone ? (
              <Smartphone className="h-2.5 w-2.5" />
            ) : (
              <CheckCircle2 className="h-2.5 w-2.5" />
            )}
            {meta.shortLabel}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-slate-200/80 px-2 py-0.5 font-mono text-[9.5px] font-bold text-slate-600">
            <EyeOff className="h-2.5 w-2.5" />
            No reliable observation
          </span>
        )}
      </div>

      <svg
        viewBox="0 0 220 210"
        role="img"
        aria-label={`${label} reconstructed seated posture (2D fallback)`}
        className="h-44 w-full max-w-[230px] select-none"
      >
        {/* Floor shadow */}
        <ellipse cx="110" cy="190" rx="68" ry="10" fill="#CBD5E1" opacity="0.65" />

        {/* WatchGuard Blue Seating */}
        <rect x="52" y="138" width="116" height="14" rx="5" fill="#304A70" />
        <rect x="60" y="68" width="100" height="72" rx="10" fill="#3B5984" />
        <rect x="46" y="106" width="10" height="44" rx="3" fill="#64748B" />
        <rect x="164" y="106" width="10" height="44" rx="3" fill="#64748B" />
        <line x1="64" y1="152" x2="60" y2="188" stroke="#94A3B8" strokeWidth="5" strokeLinecap="round" />
        <line x1="156" y1="152" x2="160" y2="188" stroke="#94A3B8" strokeWidth="5" strokeLinecap="round" />

        {/* Seated legs */}
        <g opacity={frame.reliable ? 1 : 0.25}>
          <rect x="82" y="138" width="20" height="42" rx="8" fill="#2E3848" />
          <rect x="118" y="138" width="20" height="42" rx="8" fill="#2E3848" />

          {/* Articulated Upper Torso + Head */}
          <g transform={`translate(110, 136) rotate(${-torsoDeg})`}>
            {/* Torso */}
            <rect x="-24" y="-56" width="48" height="58" rx="14" fill="#647E91" />
            {/* Arms */}
            {pose.holdingPhone ? (
              <>
                <path d="M -22 -44 L -28 -16 L -8 -18" fill="none" stroke="#647E91" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M 22 -44 L 28 -16 L 8 -18" fill="none" stroke="#647E91" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
                <rect x="-10" y="-26" width="20" height="14" rx="2" fill="#0F172A" />
                <rect x="-8" y="-24" width="16" height="10" rx="1" fill="#38BDF8" />
              </>
            ) : pose.clutchingChest ? (
              <>
                <path d="M -22 -44 L -30 -20 L 2 -32" fill="none" stroke="#647E91" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M 22 -44 L 26 -14 L 10 -12" fill="none" stroke="#647E91" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
              </>
            ) : (
              <>
                <path d="M -22 -44 L -30 -14 L -16 -6" fill="none" stroke="#647E91" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M 22 -44 L 30 -14 L 16 -6" fill="none" stroke="#647E91" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
              </>
            )}

            {/* Head */}
            <g transform={`translate(0, ${-72 + pitchOffsetY * 0.45}) rotate(${-headDeg})`}>
              <circle cx="0" cy="0" r="18" fill="#D49668" />
              <path d="M -18 -4 A 18 18 0 0 1 18 -4 Z" fill="#282321" />
              {/* Eyes */}
              {pose.eyesClosed ? (
                <>
                  <line x1="-9" y1="2" x2="-3" y2="2" stroke="#1E293B" strokeWidth="2.2" strokeLinecap="round" />
                  <line x1="3" y1="2" x2="9" y2="2" stroke="#1E293B" strokeWidth="2.2" strokeLinecap="round" />
                </>
              ) : (
                <>
                  <circle cx="-6" cy="2" r="2.2" fill="#1E293B" />
                  <circle cx="6" cy="2" r="2.2" fill="#1E293B" />
                </>
              )}
            </g>

            {/* Optional simplified pose vector overlay */}
            {showPoseOverlay && frame.reliable && (
              <g stroke={pose.holdingPhone ? "#10B981" : frame.status === "CRITICAL_FAINT" ? "#E11D48" : "#0284C7"} strokeWidth="2" fill="none">
                <line x1="0" y1="-4" x2="0" y2="-48" />
                <line x1="-22" y1="-44" x2="22" y2="-44" />
                <line x1="0" y1="-48" x2="0" y2={-72 + pitchOffsetY * 0.45} strokeDasharray="3 2" />
                <circle cx="0" cy="-48" r="3" fill="#FFFFFF" />
                <circle cx="-22" cy="-44" r="3" fill="#FFFFFF" />
                <circle cx="22" cy="-44" r="3" fill="#FFFFFF" />
              </g>
            )}
          </g>
        </g>

        {!frame.reliable && (
          <g>
            <rect x="28" y="88" width="164" height="32" rx="8" fill="#FFFFFF" stroke="#CBD5E1" />
            <text x="110" y="108" textAnchor="middle" fill="#475569" fontSize="11" fontWeight="700">
              No reliable observation
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}

function RewindStage2DFallback({
  mode,
  primaryLabel,
  primarySubtitle,
  primaryFrame,
  secondaryLabel,
  secondarySubtitle,
  secondaryFrame,
  showPoseOverlay,
  reasonNote,
}: {
  mode: "single" | "compare";
  primaryLabel: string;
  primarySubtitle?: string;
  primaryFrame: RewindEvaluatedFrame;
  secondaryLabel?: string;
  secondarySubtitle?: string;
  secondaryFrame?: RewindEvaluatedFrame;
  showPoseOverlay: boolean;
  reasonNote?: string;
}) {
  return (
    <div
      data-rewind-fallback="2d"
      className="flex min-h-[270px] flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/90 p-3"
    >
      <div className={`grid flex-1 gap-3 ${mode === "compare" ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1"}`}>
        <SingleFigureSvg
          label={primaryLabel}
          subtitle={primarySubtitle}
          frame={primaryFrame}
          showPoseOverlay={showPoseOverlay}
        />
        {mode === "compare" && secondaryFrame && (
          <SingleFigureSvg
            label={secondaryLabel ?? "Seat B1"}
            subtitle={secondarySubtitle}
            frame={secondaryFrame}
            showPoseOverlay={showPoseOverlay}
          />
        )}
      </div>
      {reasonNote && (
        <div className="mt-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] text-slate-600">
          {reasonNote}
        </div>
      )}
    </div>
  );
}

export default memo(RewindStage2DFallback);
