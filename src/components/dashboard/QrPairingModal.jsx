import React, { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Check,
  Copy,
  ExternalLink,
  Info,
  Radio,
  Smartphone,
  Wifi,
  X,
} from 'lucide-react';
import useWaitingRoomStore from '../../store/useWaitingRoomStore';
import { isRtdbReady } from '../../config/firebase.config';

export function QrPairingModal({ isOpen, onClose }) {
  const selectedSeatId = useWaitingRoomStore((s) => s.selectedSeatId);
  const seats = useWaitingRoomStore((s) => s.seats);
  const remoteNodesConnected = useWaitingRoomStore((s) => s.remoteNodesConnected);

  const [targetSeat, setTargetSeat] = useState(selectedSeatId || 'A4');
  const [copied, setCopied] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());

  useEffect(() => {
    if (isOpen && selectedSeatId) {
      setTargetSeat(selectedSeatId);
    }
  }, [isOpen, selectedSeatId]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const id = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [isOpen]);

  if (!isOpen) return null;

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://waiting-guard.web.app';
  const pairingUrl = `${origin}/?mode=camera&seat=${encodeURIComponent(targetSeat)}`;

  const lastPacketTs = remoteNodesConnected?.[targetSeat] || 0;
  const isRemoteConnected = lastPacketTs > 0 && nowTick - lastPacketTs < 15000;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(pairingUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Fallback
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-md no-print"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-3xl border border-[#A6E3E9] dark:border-slate-700/90 bg-white dark:bg-[#0B1120] p-6 sm:p-7 text-slate-800 dark:text-slate-100 shadow-2xl"
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#CBF1F5] dark:bg-cyan-500/15 text-teal-700 dark:text-cyan-400">
              <Smartphone className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Pair Wireless Mobile CCTV Node
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Turn any smartphone or secondary tab into a 60 FPS Edge-AI Seat Camera
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-white transition cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Target Seat Selector */}
        <div className="mt-5">
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-2">
            Bind Mobile Camera to Waiting Room Bay
          </label>
          <select
            value={targetSeat}
            onChange={(e) => setTargetSeat(e.target.value)}
            className="w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 py-2.5 text-sm font-semibold text-slate-800 dark:text-white focus:border-cyan-400 focus:outline-none cursor-pointer"
          >
            {Object.values(seats).map((seat) => (
              <option key={seat.id} value={seat.id}>
                Seat {seat.id} — {seat.zone} ({seat.patientCode})
              </option>
            ))}
          </select>
        </div>

        {/* Crisp QR Code Card */}
        <div className="mt-5 flex flex-col items-center rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#060A12] p-5">
          <div className="rounded-2xl bg-white p-3.5 shadow-md">
            <QRCodeSVG
              value={pairingUrl}
              size={184}
              level="M"
              bgColor="#FFFFFF"
              fgColor="#060A12"
            />
          </div>

          {/* Live Connection Status Indicator */}
          <div
            className={`mt-4 inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 font-mono-tech text-xs font-bold transition-colors ${
              isRemoteConnected
                ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'border-amber-400/50 bg-amber-500/10 text-amber-700 dark:text-amber-300'
            }`}
          >
            {isRemoteConnected ? (
              <>
                <Wifi className="h-3.5 w-3.5 text-emerald-500" />
                <span>🟢 REMOTE NODE CONNECTED (SEAT {targetSeat})</span>
              </>
            ) : (
              <>
                <Radio className="h-3.5 w-3.5 animate-pulse" />
                <span>Waiting for mobile camera telemetry on Seat {targetSeat}...</span>
              </>
            )}
          </div>

          <p className="mt-2 font-mono-tech text-[11px] text-slate-500 text-center break-all px-2">
            {pairingUrl}
          </p>
        </div>

        {/* Action Buttons */}
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-800 py-2.5 px-4 text-xs font-bold text-slate-800 dark:text-slate-100 transition cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4 text-emerald-500" />
                <span>Link Copied!</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4 text-cyan-500" />
                <span>Copy Camera Node Link</span>
              </>
            )}
          </button>

          <a
            href={pairingUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#71C9CE] to-teal-500 dark:from-cyan-500 dark:to-teal-500 py-2.5 px-4 text-xs font-bold text-white dark:text-slate-950 shadow-md shadow-cyan-500/20 hover:opacity-95 transition"
          >
            <ExternalLink className="h-4 w-4" />
            <span>Open in 2nd Tab (Instant Demo)</span>
          </a>
        </div>

        {/* Helpful Presenter Note */}
        <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-cyan-500/25 bg-cyan-500/8 p-3 text-[11.5px] leading-relaxed text-slate-600 dark:text-slate-300">
          <Info className="h-4 w-4 shrink-0 text-cyan-500 mt-0.5" />
          <span>
            <strong>Demo Tip:</strong>{' '}
            {isRtdbReady
              ? 'Firebase RTDB Cloud Sync is LIVE! Scan from any smartphone over HTTPS (e.g. Firebase Hosting) or click "Open in 2nd Tab" for <2ms local sync.'
              : 'Running in Local Sandbox Mode. Click "Open in 2nd Tab" to test real-time cross-tab wireless sync immediately, or deploy via Firebase Hosting (HTTPS) for smartphone camera scanning.'}
          </span>
        </div>
      </div>
    </div>
  );
}

export default QrPairingModal;
