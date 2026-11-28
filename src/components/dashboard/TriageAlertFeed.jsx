import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  BellRing,
  CheckCircle2,
  Clock,
  FileText,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import useWaitingRoomStore from '../../store/useWaitingRoomStore';
import { stopAlarm } from '../../core/audio/medicalAlarmSynth';
import { cancelAnnouncement } from '../../core/audio/voicePaSystem';
import SbarReportModal from './SbarReportModal';
import SlaAnalyticsPanel from './SlaAnalyticsPanel';

const SEVERITY_RANK = {
  RED: 0,
  ORANGE: 1,
  YELLOW: 2,
  CYAN: 3,
};

function formatElapsed(triggeredAt, nowMs) {
  if (!triggeredAt) return '0s';
  const diffSec = Math.max(0, Math.floor((nowMs - triggeredAt) / 1000));
  if (diffSec >= 60) {
    const m = Math.floor(diffSec / 60);
    const s = diffSec % 60;
    return `${m}m ${String(s).padStart(2, '0')}s`;
  }
  return `${diffSec}s`;
}

function formatClock(ts) {
  if (!ts) return '--:--:--';
  return new Date(ts).toLocaleTimeString([], {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatIncidentTypeLabel(type) {
  switch (type) {
    case 'CRITICAL_FAINT':
      return {
        label: 'Code Blue Faint',
        color: 'text-rose-700 dark:text-rose-300 bg-rose-100 dark:bg-rose-500/15',
      };
    case 'PAIN_DISTRESS':
      return {
        label: 'Pain Distress',
        color: 'text-orange-700 dark:text-orange-300 bg-orange-100 dark:bg-orange-500/15',
      };
    case 'SLEEPING_WARNING':
      return {
        label: 'Sleep Check-In',
        color: 'text-amber-800 dark:text-amber-300 bg-amber-100 dark:bg-amber-500/15',
      };
    default:
      return {
        label: type,
        color: 'text-teal-700 dark:text-cyan-300 bg-cyan-100 dark:bg-cyan-500/15',
      };
  }
}

export function TriageAlertFeed({ expanded = false }) {
  const seats = useWaitingRoomStore((s) => s.seats);
  const selectedSeatId = useWaitingRoomStore((s) => s.selectedSeatId);
  const incidentLogs = useWaitingRoomStore((s) => s.incidentLogs);
  const setSelectedSeatId = useWaitingRoomStore((s) => s.setSelectedSeatId);
  const dispatchMedicalTeam = useWaitingRoomStore((s) => s.dispatchMedicalTeam);
  const markSeatChecked = useWaitingRoomStore((s) => s.markSeatChecked);

  const [activeTab, setActiveTab] = useState('ACTIVE'); // 'ACTIVE' | 'HISTORY' | 'SLA'
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [sbarTarget, setSbarTarget] = useState(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const activeAlerts = useMemo(() => {
    return Object.values(seats)
      .filter((seat) => ['RED', 'ORANGE', 'YELLOW', 'CYAN'].includes(seat.alertLevel))
      .sort((a, b) => {
        const rankDiff =
          (SEVERITY_RANK[a.alertLevel] ?? 99) - (SEVERITY_RANK[b.alertLevel] ?? 99);
        if (rankDiff !== 0) return rankDiff;
        return (a.alertTriggeredAt || a.lastUpdated) - (b.alertTriggeredAt || b.lastUpdated);
      });
  }, [seats]);

  const handleDispatch = (seatId) => {
    stopAlarm();
    cancelAnnouncement();
    dispatchMedicalTeam(seatId);
  };

  const handleMarkChecked = (seatId) => {
    markSeatChecked(seatId);
  };

  const handleOpenSeatSbar = (seat) => {
    setSbarTarget({
      id: `INC-LIVE-${seat.id}`,
      seatId: seat.id,
      zone: seat.zone,
      patientCode: seat.patientCode,
      type: seat.status === 'DISPATCHED' ? 'CRITICAL_FAINT' : seat.status,
      status: seat.status,
      timestamp: seat.alertTriggeredAt || seat.lastUpdated,
      metrics: seat.metrics,
    });
  };

  const handleOpenLogSbar = (log) => {
    const fallbackSeat = seats[log.seatId];
    setSbarTarget({
      ...log,
      zone: log.zone || fallbackSeat?.zone || 'Waiting Hall',
      metricsSnapshot: log.metricsSnapshot || fallbackSeat?.metrics || {},
    });
  };

  return (
    <>
      <section className="rounded-3xl border border-[#A6E3E9]/80 dark:border-slate-800/80 bg-white/75 dark:bg-slate-900/60 p-6 backdrop-blur-xl shadow-xs flex flex-col transition-colors duration-300">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-rose-100 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400">
              <BellRing className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-slate-800 dark:text-white">
                Triage Action Feed
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Clinical priority queue, SBAR handoff reports &amp; SLA analytics
              </p>
            </div>
          </div>

          {/* 3 Clean Segmented Tabs: Active | History | SLA Analytics */}
          <div className="flex items-center gap-1 rounded-2xl border border-[#A6E3E9]/80 dark:border-slate-800 bg-[#E3FDFD]/75 dark:bg-slate-950/75 p-1">
            <button
              type="button"
              onClick={() => setActiveTab('ACTIVE')}
              className={`rounded-xl px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                activeTab === 'ACTIVE'
                  ? 'bg-[#71C9CE] dark:bg-cyan-500/20 text-white dark:text-cyan-200'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Active ({activeAlerts.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('HISTORY')}
              className={`rounded-xl px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                activeTab === 'HISTORY'
                  ? 'bg-[#71C9CE] dark:bg-cyan-500/20 text-white dark:text-cyan-200'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              History ({incidentLogs.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('SLA')}
              className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                activeTab === 'SLA'
                  ? 'bg-[#71C9CE] dark:bg-cyan-500/20 text-white dark:text-cyan-200'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <BarChart3 className="h-3 w-3" />
              <span>SLA</span>
            </button>
          </div>
        </div>

        {/* Feed Body */}
        <div className={`${expanded ? '' : 'max-h-[480px] overflow-y-auto pr-1'} space-y-3.5`}>
          {activeTab === 'SLA' ? (
            <SlaAnalyticsPanel />
          ) : activeTab === 'ACTIVE' ? (
            activeAlerts.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-emerald-200 dark:border-emerald-500/20 bg-emerald-50/70 dark:bg-emerald-950/10 py-12 px-5 text-center">
                <ShieldCheck className="h-9 w-9 text-emerald-600 dark:text-emerald-400" />
                <p className="mt-3 font-display text-sm font-bold text-emerald-800 dark:text-emerald-200">
                  All Waiting Room Bays Nominal
                </p>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 max-w-xs">
                  Zero active alerts. Passive 60 FPS Edge-AI monitoring continues silently.
                </p>
              </div>
            ) : (
              <div className={expanded ? 'grid grid-cols-1 gap-4 md:grid-cols-2' : 'space-y-3.5'}>
                {activeAlerts.map((seat) => {
                  const isRed = seat.alertLevel === 'RED';
                  const isOrange = seat.alertLevel === 'ORANGE';
                  const isYellow = seat.alertLevel === 'YELLOW';
                  const isDispatched = seat.status === 'DISPATCHED' || seat.alertLevel === 'CYAN';

                  const cardBorder = isRed
                    ? 'border-rose-300 dark:border-rose-500/60 bg-rose-50/85 dark:bg-rose-950/20'
                    : isOrange
                    ? 'border-orange-300 dark:border-orange-500/55 bg-orange-50/85 dark:bg-orange-950/20'
                    : isYellow
                    ? 'border-amber-300 dark:border-amber-500/45 bg-amber-50/85 dark:bg-amber-950/15'
                    : 'border-cyan-300 dark:border-cyan-500/45 bg-cyan-50/85 dark:bg-cyan-950/15';

                  const pillStyle = isRed
                    ? 'bg-rose-200/80 dark:bg-rose-500/20 text-rose-800 dark:text-rose-200'
                    : isOrange
                    ? 'bg-orange-200/80 dark:bg-orange-500/20 text-orange-800 dark:text-orange-200'
                    : isYellow
                    ? 'bg-amber-200/80 dark:bg-amber-500/20 text-amber-900 dark:text-amber-200'
                    : 'bg-cyan-200/80 dark:bg-cyan-500/20 text-cyan-900 dark:text-cyan-200';

                  const pillText = isRed
                    ? 'Code Blue'
                    : isOrange
                    ? 'Pain Distress'
                    : isYellow
                    ? 'Sleep Check-In'
                    : 'Dispatched';

                  return (
                    <article
                      key={seat.id}
                      className={`rounded-2xl border p-4 transition ${cardBorder} ${
                        selectedSeatId === seat.id
                          ? 'ring-1 ring-cyan-500/60 dark:ring-cyan-400/60'
                          : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedSeatId(seat.id)}
                          className="text-left group cursor-pointer"
                        >
                          <div className="flex items-center gap-2">
                            <span className="font-display text-sm font-bold text-slate-800 dark:text-white group-hover:text-teal-700 dark:group-hover:text-cyan-300 transition">
                              Seat {seat.id}
                            </span>
                            <span
                              className={`rounded-lg px-2 py-0.5 text-[10px] font-bold ${pillStyle}`}
                            >
                              {pillText}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                            {seat.patientCode} • {seat.zone}
                          </p>
                        </button>

                        <span className="inline-flex items-center gap-1 rounded-lg bg-white/80 dark:bg-slate-950/60 px-2 py-1 font-mono-tech text-[11px] text-slate-700 dark:text-slate-300 shrink-0">
                          <Clock className="h-3 w-3 text-teal-600 dark:text-cyan-400" />
                          {formatElapsed(seat.alertTriggeredAt || seat.lastUpdated, nowMs)}
                        </span>
                      </div>

                      {/* Clean AI Clinical Triage Note */}
                      <div className="mt-3 rounded-xl bg-white/80 dark:bg-[#060A12]/70 p-3">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-teal-700 dark:text-cyan-300 mb-1">
                          <Sparkles className="h-3 w-3" />
                          <span>AI Triage Note</span>
                        </div>
                        <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                          {seat.aiTriageNote}
                        </p>
                      </div>

                      {/* Action Buttons + SBAR Report Button */}
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        {(isRed || isOrange) && (
                          <button
                            type="button"
                            onClick={() => handleDispatch(seat.id)}
                            className={`flex-1 rounded-xl py-2.5 px-3 text-xs font-bold transition cursor-pointer ${
                              isRed
                                ? 'bg-rose-500 hover:bg-rose-600 dark:hover:bg-rose-400 text-white shadow-md shadow-rose-500/20'
                                : 'bg-orange-500 hover:bg-orange-600 dark:hover:bg-orange-400 text-white shadow-md shadow-orange-500/20'
                            }`}
                          >
                            🚨 Dispatch Team
                          </button>
                        )}

                        {(isYellow || isDispatched) && (
                          <button
                            type="button"
                            onClick={() => handleMarkChecked(seat.id)}
                            className="flex-1 rounded-xl border border-emerald-400 dark:border-emerald-500/50 bg-emerald-100 dark:bg-emerald-500/15 hover:bg-emerald-200 dark:hover:bg-emerald-500/25 py-2.5 px-3 text-xs font-bold text-emerald-800 dark:text-emerald-200 transition cursor-pointer"
                          >
                            ✅ Mark Checked
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => handleOpenSeatSbar(seat)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white/90 dark:bg-slate-800/90 hover:border-cyan-400 px-3 py-2.5 text-xs font-bold text-slate-700 dark:text-cyan-200 transition cursor-pointer shrink-0"
                          title="Generate SBAR Medical Handoff Report"
                        >
                          <FileText className="h-3.5 w-3.5 text-teal-600 dark:text-cyan-400" />
                          <span>SBAR Report</span>
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )
          ) : incidentLogs.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500">
              No incident audit records logged yet.
            </div>
          ) : (
            <div className={expanded ? 'grid grid-cols-1 gap-3.5 md:grid-cols-2' : 'space-y-2.5'}>
              {incidentLogs.map((log) => {
                const typeMeta = formatIncidentTypeLabel(log.type);
                const isResolved = log.status === 'RESOLVED';

                return (
                  <div
                    key={log.id}
                    className="rounded-2xl border border-[#A6E3E9]/70 dark:border-slate-800/80 bg-[#F4FCFD] dark:bg-slate-950/60 p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-display text-sm font-bold text-slate-800 dark:text-white">
                          Seat {log.seatId}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {log.patientCode}
                        </span>
                      </div>
                      <span
                        className={`rounded-lg px-2 py-0.5 text-[10px] font-semibold ${typeMeta.color}`}
                      >
                        {typeMeta.label}
                      </span>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span>{formatClock(log.timestamp)}</span>
                      <span className="font-mono-tech text-teal-700 dark:text-cyan-300 font-semibold">
                        Response {log.responseTimeSec}s
                      </span>
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            isResolved
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-teal-700 dark:text-cyan-300'
                          }`}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {log.status}
                        </span>

                        <button
                          type="button"
                          onClick={() => handleOpenLogSbar(log)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-[10.5px] font-bold text-slate-700 dark:text-cyan-200 hover:border-cyan-400 transition cursor-pointer"
                        >
                          <FileText className="h-3 w-3 text-teal-600 dark:text-cyan-400" />
                          <span>SBAR</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* SBAR Medical Report Modal (Rendered via Portal for Clean A4 PDF Printing) */}
      <SbarReportModal incidentData={sbarTarget} onClose={() => setSbarTarget(null)} />
    </>
  );
}

export default TriageAlertFeed;
