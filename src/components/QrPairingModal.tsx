"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { QRCodeSVG } from "qrcode.react";
import { Check, Copy, ExternalLink, QrCode, Radio, Smartphone, Wifi, X } from "lucide-react";
import { useWardStore } from "@/store/useWardStore";

export default function QrPairingModal({ onClose }: { onClose: () => void }) {
  const seats = useWardStore((s) => s.seats);
  const selectedSeatId = useWardStore((s) => s.selectedSeatId);
  const syncTransport = useWardStore((s) => s.syncTransport);

  const [targetSeat, setTargetSeat] = useState(selectedSeatId || "A4");
  const [copied, setCopied] = useState(false);
  const [origin, setOrigin] = useState("https://watchguard.dara-1205127.workers.dev");

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin);
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const pairUrl = `${origin}/?mode=camera&seat=${targetSeat}`;
  const seatObj = seats.find((s) => s.id === targetSeat);
  const remoteConnected = seatObj?.sourceNode === "MOBILE_NODE";

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(pairUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* ignore */
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 grid place-items-center bg-slate-900/45 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label="Pair Mobile Smart CCTV Camera Node"
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 8 }}
        className="panel w-full max-w-md p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3.5">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-lg border border-sky-200 bg-sky-50 text-sky-700">
              <QrCode className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Pair Mobile CCTV Camera Node
              </h2>
              <p className="text-[11px] text-slate-500">
                Turn any phone into a Zero-Video Edge AI waiting-room sensor
              </p>
            </div>
          </div>
          <button onClick={onClose} className="btn-ghost !h-8 !w-8 !p-0" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Seat Target Selector */}
        <div className="mt-4">
          <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Bind Camera Node to Waiting Seat
          </label>
          <div className="mt-1.5 grid grid-cols-4 gap-1.5">
            {seats.map((s) => {
              const active = targetSeat === s.id;
              return (
                <button
                  key={s.id}
                  onClick={() => setTargetSeat(s.id)}
                  className={`rounded-md border px-2 py-1.5 font-mono text-xs font-bold transition-colors ${
                    active
                      ? "border-sky-600 bg-sky-600 text-white"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:border-sky-300 hover:bg-white"
                  }`}
                >
                  {s.id}
                </button>
              );
            })}
          </div>
        </div>

        {/* Crisp QR Code Box */}
        <div className="mt-4 flex flex-col items-center rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="rounded-lg border border-slate-200 bg-white p-3 shadow-2xs">
            <QRCodeSVG
              value={pairUrl}
              size={172}
              level="M"
              bgColor="#FFFFFF"
              fgColor="#0F172A"
            />
          </div>

          <div className="mt-3 flex items-center gap-2 text-[11px]">
            {remoteConnected ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 font-mono font-bold text-emerald-700">
                <Wifi className="h-3 w-3" />
                LIVE MOBILE NODE CONNECTED · {targetSeat}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 font-mono font-semibold text-slate-600">
                <Radio className="h-3 w-3 text-sky-600" />
                {syncTransport === "FIREBASE_RTDB"
                  ? "Firebase RTDB + Local Sync Ready"
                  : "Local BroadcastChannel Ready"}
              </span>
            )}
          </div>
        </div>

        {/* Deep-Link URL & Actions */}
        <div className="mt-3.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-[10.5px] text-slate-600 break-all">
          {pairUrl}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button onClick={() => void copyLink()} className="btn-ghost flex-1 !py-2 text-xs">
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            <span>{copied ? "Copied Link" : "Copy Deep Link"}</span>
          </button>
          <a
            href={pairUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-primary flex-1 !py-2 text-xs"
          >
            <Smartphone className="h-3.5 w-3.5" />
            <span>Open Node Tab</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </motion.div>
    </motion.div>
  );
}
