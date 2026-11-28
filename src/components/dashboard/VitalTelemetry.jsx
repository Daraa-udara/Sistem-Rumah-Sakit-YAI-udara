import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Title,
  Tooltip,
} from 'chart.js';
import { Line } from 'react-chartjs-2';
import { Activity } from 'lucide-react';
import useWaitingRoomStore from '../../store/useWaitingRoomStore';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Filler,
  Legend
);

const MAX_POINTS = 20;

const METRIC_CONFIG = {
  ear: {
    key: 'ear',
    label: 'EAR',
    fullLabel: 'Eye Aspect Ratio (EAR)',
    min: 0,
    max: 0.45,
    threshold: 0.18,
    thresholdLabel: 'Threshold (0.18)',
    stroke: '#0891B2',
    darkStroke: '#22D3EE',
    fillTop: 'rgba(6, 182, 212, 0.25)',
    fillBottom: 'rgba(6, 182, 212, 0.01)',
    thresholdColor: 'rgba(217, 119, 6, 0.85)',
    unit: '',
  },
  headTiltDeg: {
    key: 'headTiltDeg',
    label: 'Head Tilt',
    fullLabel: 'Head Slump Angle (θ)',
    min: 0,
    max: 65,
    threshold: 28,
    thresholdLabel: 'Critical (28°)',
    stroke: '#E11D48',
    darkStroke: '#FB7185',
    fillTop: 'rgba(244, 63, 94, 0.25)',
    fillBottom: 'rgba(244, 63, 94, 0.01)',
    thresholdColor: 'rgba(225, 29, 72, 0.85)',
    unit: '°',
  },
  painScore: {
    key: 'painScore',
    label: 'Pain %',
    fullLabel: 'Pain Grimace Index',
    min: 0,
    max: 100,
    threshold: 62,
    thresholdLabel: 'Distress (62%)',
    stroke: '#EA580C',
    darkStroke: '#FB923C',
    fillTop: 'rgba(249, 115, 22, 0.25)',
    fillBottom: 'rgba(249, 115, 22, 0.01)',
    thresholdColor: 'rgba(234, 88, 12, 0.85)',
    unit: '%',
  },
};

function formatTimeLabel(date) {
  return date.toLocaleTimeString([], {
    hour12: false,
    minute: '2-digit',
    second: '2-digit',
  });
}

function seedHistoryForSeat(seat) {
  const m = seat?.metrics || { ear: 0.31, headTiltDeg: 3.5, painScore: 9 };
  const isSafe = seat?.status === 'SAFE';
  const now = Date.now();
  const labels = [];
  const ear = [];
  const headTiltDeg = [];
  const painScore = [];

  for (let i = MAX_POINTS - 1; i >= 0; i -= 1) {
    const t = new Date(now - i * 1000);
    labels.push(formatTimeLabel(t));
    const wave = Math.sin(i * 0.7);
    ear.push(
      Number(
        Math.max(0, Math.min(0.45, (m.ear ?? 0.3) + (isSafe ? wave * 0.012 : wave * 0.005))).toFixed(
          3
        )
      )
    );
    headTiltDeg.push(
      Number(
        Math.max(
          0,
          Math.min(65, (m.headTiltDeg ?? 3) + (isSafe ? wave * 0.7 : wave * 0.35))
        ).toFixed(1)
      )
    );
    painScore.push(
      Number(
        Math.max(0, Math.min(100, (m.painScore ?? 8) + (isSafe ? wave * 1.4 : wave * 0.8))).toFixed(
          1
        )
      )
    );
  }

  return { labels, ear, headTiltDeg, painScore };
}

export function VitalTelemetry() {
  const selectedSeatId = useWaitingRoomStore((s) => s.selectedSeatId);
  const seats = useWaitingRoomStore((s) => s.seats);
  const theme = useWaitingRoomStore((s) => s.theme);
  const seat = seats[selectedSeatId] || seats.A4;
  const isLight = theme === 'light';

  const [activeMetric, setActiveMetric] = useState('ear');
  const [history, setHistory] = useState(() => seedHistoryForSeat(seat));

  const latestSeatRef = useRef(seat);
  useEffect(() => {
    latestSeatRef.current = seat;
  }, [seat]);

  useEffect(() => {
    setHistory(seedHistoryForSeat(latestSeatRef.current));
  }, [selectedSeatId]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const current = latestSeatRef.current;
      const m = current?.metrics || { ear: 0, headTiltDeg: 0, painScore: 0 };
      const isSafe = current?.status === 'SAFE';
      const isEmpty = current?.status === 'EMPTY';

      const jitterEar = isEmpty ? 0 : (Math.random() - 0.5) * (isSafe ? 0.022 : 0.008);
      const jitterTilt = isEmpty ? 0 : (Math.random() - 0.5) * (isSafe ? 1.4 : 0.6);
      const jitterPain = isEmpty ? 0 : (Math.random() - 0.5) * (isSafe ? 2.8 : 1.4);

      const nextEar = Number(Math.max(0, Math.min(0.45, (m.ear ?? 0) + jitterEar)).toFixed(3));
      const nextTilt = Number(
        Math.max(0, Math.min(65, (m.headTiltDeg ?? 0) + jitterTilt)).toFixed(1)
      );
      const nextPain = Number(
        Math.max(0, Math.min(100, (m.painScore ?? 0) + jitterPain)).toFixed(1)
      );

      setHistory((prev) => ({
        labels: [...prev.labels.slice(-(MAX_POINTS - 1)), formatTimeLabel(new Date())],
        ear: [...prev.ear.slice(-(MAX_POINTS - 1)), nextEar],
        headTiltDeg: [...prev.headTiltDeg.slice(-(MAX_POINTS - 1)), nextTilt],
        painScore: [...prev.painScore.slice(-(MAX_POINTS - 1)), nextPain],
      }));
    }, 1000);

    return () => window.clearInterval(timer);
  }, []);

  const cfg = METRIC_CONFIG[activeMetric] || METRIC_CONFIG.ear;
  const lineColor = isLight ? cfg.stroke : cfg.darkStroke;

  const chartData = useMemo(() => {
    const values = history[cfg.key] || [];
    const thresholdSeries = history.labels.map(() => cfg.threshold);

    return {
      labels: history.labels,
      datasets: [
        {
          label: cfg.fullLabel,
          data: values,
          borderColor: lineColor,
          borderWidth: 2.2,
          tension: 0.38,
          fill: true,
          pointRadius: 2,
          pointHoverRadius: 4,
          pointBackgroundColor: lineColor,
          backgroundColor: (context) => {
            const chart = context.chart;
            const { ctx, chartArea } = chart;
            if (!chartArea) return cfg.fillTop;
            const gradient = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
            gradient.addColorStop(0, cfg.fillTop);
            gradient.addColorStop(1, cfg.fillBottom);
            return gradient;
          },
        },
        {
          label: cfg.thresholdLabel,
          data: thresholdSeries,
          borderColor: cfg.thresholdColor,
          borderWidth: 1.4,
          borderDash: [5, 5],
          pointRadius: 0,
          fill: false,
          tension: 0,
        },
      ],
    };
  }, [cfg, history, lineColor]);

  const chartOptions = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 260 },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          display: true,
          position: 'bottom',
          labels: {
            color: isLight ? '#475569' : '#94A3B8',
            boxWidth: 12,
            boxHeight: 2,
            padding: 14,
            font: { family: 'Inter, sans-serif', size: 11 },
          },
        },
        tooltip: {
          backgroundColor: isLight ? 'rgba(15, 23, 42, 0.92)' : 'rgba(6, 10, 18, 0.94)',
          borderColor: isLight ? 'rgba(113, 201, 206, 0.5)' : 'rgba(51, 65, 85, 0.8)',
          borderWidth: 1,
          titleColor: '#F8FAFC',
          bodyColor: '#E2E8F0',
          padding: 10,
          cornerRadius: 10,
        },
      },
      scales: {
        x: {
          grid: { color: isLight ? 'rgba(148, 163, 184, 0.22)' : 'rgba(30, 41, 59, 0.3)' },
          ticks: {
            color: isLight ? '#64748B' : '#64748B',
            maxTicksLimit: 5,
            font: { family: 'JetBrains Mono, monospace', size: 10 },
          },
        },
        y: {
          min: cfg.min,
          max: cfg.max,
          grid: { color: isLight ? 'rgba(148, 163, 184, 0.25)' : 'rgba(30, 41, 59, 0.35)' },
          ticks: {
            color: isLight ? '#475569' : '#94A3B8',
            font: { family: 'JetBrains Mono, monospace', size: 10 },
            callback: (val) => `${val}${cfg.unit}`,
          },
        },
      },
    }),
    [cfg, isLight]
  );

  const metrics = seat?.metrics || {
    ear: 0,
    headTiltDeg: 0,
    painScore: 0,
    eyesClosedSec: 0,
  };

  return (
    <section className="rounded-3xl border border-[#A6E3E9]/80 dark:border-slate-800/80 bg-white/75 dark:bg-slate-900/60 p-6 backdrop-blur-xl shadow-xs flex flex-col justify-between transition-colors duration-300">
      {/* Header + Metric Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-emerald-100 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <Activity className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-slate-800 dark:text-white">
              ICU Vital Monitor • Seat {selectedSeatId}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Rolling 20s waveform telemetry
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 rounded-2xl border border-[#A6E3E9]/80 dark:border-slate-800 bg-[#E3FDFD]/75 dark:bg-slate-950/75 p-1">
          {Object.values(METRIC_CONFIG).map((item) => {
            const isActive = activeMetric === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveMetric(item.key)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  isActive
                    ? 'bg-[#71C9CE] dark:bg-cyan-500/20 text-white dark:text-cyan-200'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 4 Clean KPI Pills */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 mb-5">
        <div className="rounded-2xl border border-[#A6E3E9]/70 dark:border-slate-800/80 bg-[#F4FCFD] dark:bg-slate-950/60 px-4 py-3">
          <span className="block text-[11px] text-slate-500 dark:text-slate-400">EAR</span>
          <span
            className={`mt-0.5 block font-mono-tech text-lg font-bold ${
              metrics.ear > 0 && metrics.ear < 0.18
                ? 'text-amber-600 dark:text-amber-300'
                : 'text-teal-700 dark:text-cyan-300'
            }`}
          >
            {(metrics.ear ?? 0).toFixed(2)}
          </span>
        </div>
        <div className="rounded-2xl border border-[#A6E3E9]/70 dark:border-slate-800/80 bg-[#F4FCFD] dark:bg-slate-950/60 px-4 py-3">
          <span className="block text-[11px] text-slate-500 dark:text-slate-400">Head Tilt</span>
          <span
            className={`mt-0.5 block font-mono-tech text-lg font-bold ${
              (metrics.headTiltDeg ?? 0) >= 28
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-slate-800 dark:text-white'
            }`}
          >
            {(metrics.headTiltDeg ?? 0).toFixed(1)}°
          </span>
        </div>
        <div className="rounded-2xl border border-[#A6E3E9]/70 dark:border-slate-800/80 bg-[#F4FCFD] dark:bg-slate-950/60 px-4 py-3">
          <span className="block text-[11px] text-slate-500 dark:text-slate-400">Pain Index</span>
          <span
            className={`mt-0.5 block font-mono-tech text-lg font-bold ${
              (metrics.painScore ?? 0) >= 62
                ? 'text-orange-600 dark:text-orange-400'
                : 'text-emerald-600 dark:text-emerald-300'
            }`}
          >
            {Math.round(metrics.painScore ?? 0)}%
          </span>
        </div>
        <div className="rounded-2xl border border-[#A6E3E9]/70 dark:border-slate-800/80 bg-[#F4FCFD] dark:bg-slate-950/60 px-4 py-3">
          <span className="block text-[11px] text-slate-500 dark:text-slate-400">Eyes Closed</span>
          <span
            className={`mt-0.5 block font-mono-tech text-lg font-bold ${
              (metrics.eyesClosedSec ?? 0) >= 5
                ? 'text-amber-600 dark:text-amber-300'
                : 'text-slate-800 dark:text-slate-200'
            }`}
          >
            {Math.round(metrics.eyesClosedSec ?? 0)}s
          </span>
        </div>
      </div>

      {/* Spacious Chart Area */}
      <div className="h-64 w-full rounded-2xl border border-[#A6E3E9]/70 dark:border-slate-800/80 bg-white/90 dark:bg-[#050911] p-4">
        <Line data={chartData} options={chartOptions} />
      </div>
    </section>
  );
}

export default VitalTelemetry;
