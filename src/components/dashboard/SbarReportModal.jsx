import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  ClipboardCopy,
  FileText,
  HeartPulse,
  Loader2,
  Printer,
  Sparkles,
  X,
} from 'lucide-react';
import { generateSbarReport } from '../../services/geminiTriageService';

export function SbarReportModal({ incidentData, onClose }) {
  const [report, setReport] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!incidentData) {
      setReport(null);
      return undefined;
    }

    let cancelled = false;
    setIsLoading(true);

    generateSbarReport(incidentData)
      .then((res) => {
        if (!cancelled) {
          setReport(res);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [incidentData]);

  if (!incidentData || typeof document === 'undefined') return null;

  const metrics = incidentData.metrics || incidentData.metricsSnapshot || {};
  const timestampStr = new Date(
    incidentData.timestamp || incidentData.lastUpdated || Date.now()
  ).toLocaleString();

  const handlePrintPdf = () => {
    window.print();
  };

  const handleCopyText = async () => {
    if (!report) return;
    const plain = [
      `WAITING GUARD — CLINICAL SBAR HANDOFF REPORT`,
      `Incident ID: ${incidentData.id || 'INC-LIVE'} | Seat: ${incidentData.seatId} (${incidentData.zone || 'Waiting Room'})`,
      `Patient Code: ${incidentData.patientCode || 'UNASSIGNED'} | Logged: ${timestampStr}`,
      `Priority: ${report.priorityCode}`,
      ``,
      `[S] SITUATION:`,
      report.situation,
      ``,
      `[B] BACKGROUND:`,
      report.background,
      ``,
      `[A] ASSESSMENT:`,
      report.assessment,
      `(Vitals Snapshot — EAR: ${Number(metrics.ear ?? 0).toFixed(2)}, Head Tilt: ${Number(
        metrics.headTiltDeg ?? 0
      ).toFixed(1)}°, Pain Index: ${Math.round(metrics.painScore ?? 0)}%, Luminance: ${Math.round(
        metrics.luminancePct ?? 74
      )}%)`,
      ``,
      `[R] RECOMMENDATION:`,
      report.recommendation,
      ``,
      `Synthesized via: ${report.poweredBy}`,
    ].join('\n');

    try {
      await navigator.clipboard.writeText(plain);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Ignore clipboard failure
    }
  };

  return createPortal(
    <div
      id="sbar-print-portal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-md overflow-y-auto"
      onClick={onClose}
    >
      <div
        id="sbar-printable-sheet"
        onClick={(e) => e.stopPropagation()}
        className="my-auto w-full max-w-2xl rounded-3xl border border-[#A6E3E9] dark:border-slate-700 bg-white dark:bg-[#0B1120] p-6 sm:p-8 text-slate-900 dark:text-slate-100 shadow-2xl"
      >
        {/* Top Document Header */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5 sbar-print-header">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#71C9CE] to-teal-500 text-white sbar-print-badge">
              <HeartPulse className="h-6 w-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white sbar-print-title">
                  Waiting Guard • SBAR Clinical Handoff
                </h2>
                {report?.poweredBy && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-0.5 font-mono-tech text-[10px] font-bold text-teal-700 dark:text-cyan-300 sbar-print-pill">
                    <Sparkles className="h-3 w-3" />
                    {report.poweredBy}
                  </span>
                )}
              </div>
              <p className="mt-0.5 font-mono-tech text-xs text-slate-500 dark:text-slate-400 sbar-print-meta">
                ID: {incidentData.id || 'INC-LIVE'} • Seat {incidentData.seatId} (
                {incidentData.zone || 'Waiting Hall'}) • {incidentData.patientCode || 'UNASSIGNED'}{' '}
                • {timestampStr}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-white transition cursor-pointer no-print"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Loading State */}
        {isLoading || !report ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <Loader2 className="h-9 w-9 animate-spin text-cyan-500" />
            <p className="mt-4 font-display text-sm font-bold text-slate-800 dark:text-white">
              Synthesizing Clinical SBAR with Gemini Flash...
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Structuring Situation, Background, Assessment, and Recommendation protocol
            </p>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            {/* Priority Banner */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/30 px-4 py-2.5 sbar-print-box">
              <span className="font-mono-tech text-xs font-bold uppercase tracking-wider text-rose-800 dark:text-rose-200 sbar-print-strong">
                TRIAGE PRIORITY: {report.priorityCode}
              </span>
              {incidentData.responseTimeSec && (
                <span className="font-mono-tech text-xs font-semibold text-slate-700 dark:text-slate-300 sbar-print-meta">
                  Frontdesk Response: {incidentData.responseTimeSec}s
                </span>
              )}
            </div>

            {/* Biometric Snapshot Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sbar-print-grid">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 px-3 py-2 sbar-print-box">
                <span className="block text-[10px] font-semibold uppercase text-slate-500">
                  Ocular EAR
                </span>
                <span className="font-mono-tech text-sm font-bold text-slate-900 dark:text-cyan-300 sbar-print-strong">
                  {Number(metrics.ear ?? 0.12).toFixed(2)}
                </span>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 px-3 py-2 sbar-print-box">
                <span className="block text-[10px] font-semibold uppercase text-slate-500">
                  Head Slump (θ)
                </span>
                <span className="font-mono-tech text-sm font-bold text-slate-900 dark:text-rose-300 sbar-print-strong">
                  {Number(metrics.headTiltDeg ?? 34).toFixed(1)}°
                </span>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 px-3 py-2 sbar-print-box">
                <span className="block text-[10px] font-semibold uppercase text-slate-500">
                  Pain Grimace
                </span>
                <span className="font-mono-tech text-sm font-bold text-slate-900 dark:text-orange-300 sbar-print-strong">
                  {Math.round(metrics.painScore ?? 72)}%
                </span>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 px-3 py-2 sbar-print-box">
                <span className="block text-[10px] font-semibold uppercase text-slate-500">
                  Ambient Light
                </span>
                <span className="font-mono-tech text-sm font-bold text-slate-900 dark:text-emerald-300 sbar-print-strong">
                  {Math.round(metrics.luminancePct ?? 74)}%
                </span>
              </div>
            </div>

            {/* 4 SBAR Protocol Blocks */}
            {[
              { code: 'S', title: 'Situation', body: report.situation },
              { code: 'B', title: 'Background', body: report.background },
              { code: 'A', title: 'Assessment', body: report.assessment },
              { code: 'R', title: 'Recommendation', body: report.recommendation },
            ].map((sec) => (
              <div
                key={sec.code}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/55 p-4 sbar-print-box"
              >
                <div className="flex items-center gap-2 mb-1.5">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-[#71C9CE] dark:bg-cyan-500/25 font-mono-tech text-xs font-bold text-white dark:text-cyan-200 sbar-print-letter">
                    {sec.code}
                  </span>
                  <h4 className="font-display text-sm font-bold uppercase tracking-wide text-slate-800 dark:text-white sbar-print-strong">
                    {sec.title}
                  </h4>
                </div>
                <p className="text-xs sm:text-sm leading-relaxed text-slate-700 dark:text-slate-200 sbar-print-body">
                  {sec.body}
                </p>
              </div>
            ))}

            {/* Print Signature Footer (Visible on Print) */}
            <div className="hidden print:flex items-center justify-between border-t border-slate-300 pt-4 mt-6 text-xs text-slate-600">
              <span>Waiting Guard Automated Edge-AI Triage System (HIPAA Zero-Video)</span>
              <span>Clinician Signature: ___________________________</span>
            </div>

            {/* Modal Action Bar (Hidden when Printing PDF) */}
            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 no-print">
              <button
                type="button"
                onClick={handleCopyText}
                className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-4 py-2.5 text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-500" />
                    <span>Copied Clinical Text!</span>
                  </>
                ) : (
                  <>
                    <ClipboardCopy className="h-4 w-4 text-cyan-500" />
                    <span>📋 Copy Clinical Text</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handlePrintPdf}
                className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-[#71C9CE] to-teal-500 dark:from-cyan-500 dark:to-teal-500 px-5 py-2.5 text-xs font-bold text-white dark:text-slate-950 shadow-md shadow-cyan-500/20 hover:opacity-95 transition cursor-pointer"
              >
                <Printer className="h-4 w-4" />
                <span>🖨️ Export / Print PDF</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}

export default SbarReportModal;
