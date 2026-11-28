import React, { useMemo } from 'react';
import katex from 'katex';
import { Calculator, CheckCircle2, XCircle } from 'lucide-react';
import useWaitingRoomStore from '../../store/useWaitingRoomStore';

const OUTPUT_BADGES = {
  SAFE: {
    label: 'SAFE',
    classes:
      'border-emerald-300 dark:border-emerald-500/40 bg-emerald-100 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300',
  },
  SLEEPING_WARNING: {
    label: 'YELLOW CHECK-IN',
    classes:
      'border-amber-300 dark:border-amber-500/50 bg-amber-100 dark:bg-amber-500/15 text-amber-800 dark:text-amber-200',
  },
  PAIN_DISTRESS: {
    label: 'ORANGE PAIN DISTRESS',
    classes:
      'border-orange-300 dark:border-orange-500/55 bg-orange-100 dark:bg-orange-500/15 text-orange-800 dark:text-orange-200',
  },
  CRITICAL_FAINT: {
    label: 'RED CODE BLUE',
    classes:
      'border-rose-300 dark:border-rose-500/60 bg-rose-100 dark:bg-rose-500/20 text-rose-800 dark:text-rose-200',
  },
  DISPATCHED: {
    label: 'TEAM DISPATCHED',
    classes:
      'border-cyan-300 dark:border-cyan-400/50 bg-cyan-100 dark:bg-cyan-500/15 text-cyan-800 dark:text-cyan-200',
  },
  EMPTY: {
    label: 'IDLE',
    classes:
      'border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-400',
  },
};

export function MathInspector() {
  const selectedSeatId = useWaitingRoomStore((s) => s.selectedSeatId);
  const seats = useWaitingRoomStore((s) => s.seats);
  const timeWarpMode = useWaitingRoomStore((s) => s.timeWarpMode);

  const seat = seats[selectedSeatId] || seats.A4;
  const metrics = seat?.metrics || {
    ear: 0,
    headTiltDeg: 0,
    painScore: 0,
    eyesClosedSec: 0,
    chestClutchDetected: false,
  };

  const earFormulaHtml = useMemo(
    () =>
      katex.renderToString(
        'EAR = \\frac{\\|p_2 - p_6\\| + \\|p_3 - p_5\\|}{2\\|p_1 - p_4\\|}',
        { throwOnError: false, displayMode: true }
      ),
    []
  );

  const tiltFormulaHtml = useMemo(
    () =>
      katex.renderToString(
        '\\theta = \\arctan2(|y_{eye\\_R} - y_{eye\\_L}|, |x_{eye\\_R} - x_{eye\\_L}|)',
        { throwOnError: false, displayMode: true }
      ),
    []
  );

  const sleepLimitSec = timeWarpMode === 'JUDGE_5S' ? 5 : 300;
  const isEmpty = seat?.status === 'EMPTY';

  const checks = [
    {
      label: 'EAR < 0.18',
      valueText: isEmpty ? '--' : (metrics.ear ?? 0).toFixed(2),
      isTrue: !isEmpty && metrics.ear > 0 && metrics.ear < 0.18,
      accent: 'amber',
    },
    {
      label: 'Head Tilt ≥ 28°',
      valueText: isEmpty ? '--' : `${(metrics.headTiltDeg ?? 0).toFixed(1)}°`,
      isTrue: !isEmpty && (metrics.headTiltDeg ?? 0) >= 28,
      accent: 'rose',
    },
    {
      label: 'Pain ≥ 62% or Clutch',
      valueText: isEmpty
        ? '--'
        : `${Math.round(metrics.painScore ?? 0)}%${metrics.chestClutchDetected ? ' • Clutch' : ''}`,
      isTrue:
        !isEmpty &&
        ((metrics.painScore ?? 0) >= 62 || Boolean(metrics.chestClutchDetected)),
      accent: 'orange',
    },
    {
      label: `Sleep Timer ≥ ${sleepLimitSec}s`,
      valueText: isEmpty ? '--' : `${Math.round(metrics.eyesClosedSec ?? 0)}s`,
      isTrue: !isEmpty && (metrics.eyesClosedSec ?? 0) >= sleepLimitSec,
      accent: 'amber',
    },
  ];

  const outputBadge = OUTPUT_BADGES[seat?.status] || OUTPUT_BADGES.SAFE;

  return (
    <section className="rounded-3xl border border-[#A6E3E9]/80 dark:border-slate-800/80 bg-white/75 dark:bg-slate-900/60 p-6 backdrop-blur-xl shadow-xs transition-colors duration-300">
      {/* Header */}
      <div className="flex items-center gap-3 mb-5">
        <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#CBF1F5] dark:bg-cyan-500/10 text-teal-600 dark:text-cyan-400">
          <Calculator className="h-4 w-4" />
        </div>
        <div>
          <h2 className="font-display text-base font-bold text-slate-800 dark:text-white">
            Clinical Algorithm
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Live KaTeX evaluation • Seat {selectedSeatId}
          </p>
        </div>
      </div>

      {/* KaTeX Equations */}
      <div className="space-y-3 mb-5">
        <div className="rounded-2xl border border-[#A6E3E9]/70 dark:border-slate-800/80 bg-[#F4FCFD] dark:bg-[#050911] px-4 py-3 overflow-x-auto">
          <div className="text-[11px] font-semibold text-teal-700 dark:text-cyan-400 mb-1">
            Eye Aspect Ratio
          </div>
          <div
            className="text-slate-800 dark:text-slate-100 text-xs [&_.katex-display]:my-1"
            dangerouslySetInnerHTML={{ __html: earFormulaHtml }}
          />
        </div>

        <div className="rounded-2xl border border-[#A6E3E9]/70 dark:border-slate-800/80 bg-[#F4FCFD] dark:bg-[#050911] px-4 py-3 overflow-x-auto">
          <div className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 mb-1">
            Head Slump Angle
          </div>
          <div
            className="text-slate-800 dark:text-slate-100 text-xs [&_.katex-display]:my-1"
            dangerouslySetInnerHTML={{ __html: tiltFormulaHtml }}
          />
        </div>
      </div>

      {/* Clean Boolean Decision Matrix */}
      <div className="space-y-2 mb-5">
        {checks.map((row) => {
          const trueClasses =
            row.accent === 'rose'
              ? 'border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200'
              : row.accent === 'orange'
              ? 'border-orange-300 dark:border-orange-500/40 bg-orange-50 dark:bg-orange-950/30 text-orange-800 dark:text-orange-200'
              : 'border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200';

          return (
            <div
              key={row.label}
              className={`flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-xs transition-colors ${
                row.isTrue
                  ? trueClasses
                  : 'border-slate-200 dark:border-slate-800/80 bg-white/75 dark:bg-slate-950/55 text-slate-600 dark:text-slate-400'
              }`}
            >
              <span className="font-medium truncate">{row.label}</span>
              <div className="flex items-center gap-2.5 shrink-0 font-mono-tech">
                <span className="text-[11px] text-slate-700 dark:text-slate-300">
                  {row.valueText}
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-bold ${
                    row.isTrue
                      ? 'bg-black/10 dark:bg-white/10 text-current'
                      : 'bg-slate-200/80 dark:bg-slate-800/70 text-slate-500'
                  }`}
                >
                  {row.isTrue ? (
                    <CheckCircle2 className="h-3 w-3" />
                  ) : (
                    <XCircle className="h-3 w-3" />
                  )}
                  {row.isTrue ? 'TRUE' : 'FALSE'}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Final Computed Triage Output */}
      <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#A6E3E9]/70 dark:border-slate-800/80 bg-[#F4FCFD] dark:bg-slate-950/70 px-4 py-3">
        <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
          Computed Output
        </span>
        <span
          className={`rounded-xl border px-3 py-1 font-mono-tech text-xs font-bold ${outputBadge.classes}`}
        >
          {outputBadge.label}
        </span>
      </div>
    </section>
  );
}

export default MathInspector;
