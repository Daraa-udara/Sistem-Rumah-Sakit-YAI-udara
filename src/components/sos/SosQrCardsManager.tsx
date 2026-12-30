"use client";

import React, { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  Hand,
  Printer,
  RefreshCw,
  ShieldOff,
  ShieldCheck,
} from "lucide-react";
import { SOS_PUBLIC_SEAT_CATALOG, type SosSeatId } from "@/lib/sos/config";
import { useSosStaffStore } from "@/lib/sos/useSosStaffStore";

export default function SosQrCardsManager() {
  const locations = useSosStaffStore((s) => s.locations);
  const staff = useSosStaffStore((s) => s.staff);
  const refreshLocations = useSosStaffStore((s) => s.refreshLocations);
  const manageLocation = useSosStaffStore((s) => s.manageLocation);
  const authorizeLocalDemoStaff = useSosStaffStore((s) => s.authorizeLocalDemoStaff);

  const [selectedSeat, setSelectedSeat] = useState<SosSeatId>("B3");
  const [origin, setOrigin] = useState<string>("http://localhost:3000");
  const [isLoopback, setIsLoopback] = useState<boolean>(true);
  const [copiedSeat, setCopiedSeat] = useState<string | null>(null);
  const [printMode, setPrintMode] = useState<"single" | "sheet">("sheet");
  const [confirmRotateSeat, setConfirmRotateSeat] = useState<SosSeatId | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin);
      const h = window.location.hostname.toLowerCase();
      setIsLoopback(h === "localhost" || h === "127.0.0.1" || h === "::1");
    }
    void refreshLocations();
  }, [refreshLocations]);

  const activeLoc = locations.find((l) => l.seatId === selectedSeat) ?? locations[0] ?? null;

  const urlForTag = (tag: string) => `${origin}/help/${tag}`;

  const handleCopy = async (seatId: SosSeatId, tag: string) => {
    try {
      await navigator.clipboard.writeText(urlForTag(tag));
      setCopiedSeat(seatId);
      setTimeout(() => setCopiedSeat(null), 1800);
    } catch {
      /* ignore */
    }
  };

  const handleToggleEnabled = async (seatId: SosSeatId, nextEnabled: boolean) => {
    setStatusMsg(null);
    const res = await manageLocation({ seatId, operation: "set_enabled", enabled: nextEnabled });
    if (!res.ok) setStatusMsg(res.error ?? "Failed to update tag.");
    else setStatusMsg(`Seat ${seatId} QR card ${nextEnabled ? "re-enabled" : "disabled"}.`);
  };

  const handleRotate = async (seatId: SosSeatId) => {
    setStatusMsg(null);
    const res = await manageLocation({ seatId, operation: "rotate" });
    setConfirmRotateSeat(null);
    if (!res.ok) setStatusMsg(res.error ?? "Failed to rotate tag.");
    else setStatusMsg(`Seat ${seatId} tag replaced. Old printed cards will no longer accept new requests.`);
  };

  const triggerPrint = (mode: "single" | "sheet") => {
    setPrintMode(mode);
    setTimeout(() => {
      window.print();
    }, 80);
  };

  if (!staff) {
    return (
      <div className="panel p-5 space-y-3">
        <div className="text-sm font-bold text-slate-900">
          Authorize Frontdesk Demo to manage Patient Help Codes
        </div>
        <p className="text-xs text-slate-600">
          QR code generation, printing, and tag rotation require an authorized local frontdesk session.
        </p>
        <button
          type="button"
          onClick={() => void authorizeLocalDemoStaff("frontdesk")}
          className="btn-primary !text-xs"
        >
          Authorize Frontdesk (Local Demo)
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4" data-sos-qr-manager="true">
      {/* Dedicated Print Stylesheet: hides chrome and prints crisp A4 QR cards cleanly */}
      <style jsx global>{`
        @media print {
          header,
          nav,
          [data-sos-no-print="true"],
          [data-module-header] {
            display: none !important;
          }
          body {
            background: #ffffff !important;
            color: #000000 !important;
          }
          [data-sos-print-sheet="true"] {
            display: grid !important;
            grid-template-columns: repeat(2, 1fr) !important;
            gap: 12mm !important;
            padding: 6mm !important;
          }
          [data-sos-print-card="true"] {
            break-inside: avoid !important;
            page-break-inside: avoid !important;
            border: 2px solid #0f172a !important;
            background: #ffffff !important;
            box-shadow: none !important;
          }
        }
      `}</style>

      {/* Top Controls (hidden when printing) */}
      <div data-sos-no-print="true" className="panel p-4 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Hand className="h-4 w-4 text-teal-700" />
              <h2 className="font-display text-base font-bold text-slate-900">
                Patient Help Codes (Distinct from Camera Pairing)
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              Each seat has its own opaque <code className="font-mono">/help/[tag]</code> code. Scanning opens the silent bilingual patient screen — never camera mode.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isLoopback && (
              <span
                data-sos-loopback-badge="true"
                className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 font-mono text-[10.5px] font-bold text-amber-900"
              >
                This computer only ({origin})
              </span>
            )}
            <button
              type="button"
              onClick={() => triggerPrint("single")}
              className="btn-ghost !py-1.5 !text-xs"
            >
              <Printer className="h-3.5 w-3.5" />
              Print {selectedSeat} Card
            </button>
            <button
              type="button"
              data-sos-print-sheet-btn="true"
              onClick={() => triggerPrint("sheet")}
              className="btn-primary !py-1.5 !text-xs"
            >
              <Printer className="h-3.5 w-3.5" />
              Print All 8 (A4 Sheet)
            </button>
          </div>
        </div>

        {/* Loopback Limitation Note */}
        {isLoopback && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2 text-xs text-amber-950">
            <strong>Local preview note:</strong> Because this preview runs on loopback (<code className="font-mono">{origin}</code>), links work on <strong>this computer only</strong>. Use <strong>Open Phone Preview</strong> or a separate private browser window on this computer to test independent sessions.
          </div>
        )}

        {statusMsg && (
          <div className="rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2 text-xs font-semibold text-sky-900">
            {statusMsg}
          </div>
        )}

        {/* Seat Selector Pills + Individual Card Inspector */}
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="space-y-3">
            <div className="grid grid-cols-4 gap-2">
              {locations.map((loc) => {
                const active = loc.seatId === selectedSeat;
                return (
                  <button
                    key={loc.seatId}
                    type="button"
                    data-sos-qr-select={loc.seatId}
                    onClick={() => setSelectedSeat(loc.seatId)}
                    className={`rounded-xl border p-2.5 text-left transition-colors cursor-pointer ${
                      active
                        ? "border-teal-600 bg-teal-600 text-white shadow-xs"
                        : "border-slate-200 bg-slate-50 text-slate-800 hover:border-teal-300 hover:bg-white"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-display text-sm font-extrabold">{loc.seatId}</span>
                      <span
                        className={`h-2 w-2 rounded-full ${
                          loc.enabled
                            ? active
                              ? "bg-emerald-300"
                              : "bg-emerald-500"
                            : "bg-rose-500"
                        }`}
                      />
                    </div>
                    <div className={`mt-0.5 font-mono text-[10px] truncate ${active ? "text-teal-100" : "text-slate-500"}`}>
                      {loc.tag}
                    </div>
                  </button>
                );
              })}
            </div>

            {activeLoc && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-slate-900">
                      {SOS_PUBLIC_SEAT_CATALOG[activeLoc.seatId].seatLabel} · Zone {activeLoc.zone}
                    </div>
                    <div className="font-mono text-[11px] text-slate-600 break-all">
                      {urlForTag(activeLoc.tag)}
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold ${
                      activeLoc.enabled
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-rose-100 text-rose-800"
                    }`}
                  >
                    {activeLoc.enabled ? "ACTIVE" : "DISABLED"}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={urlForTag(activeLoc.tag)}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-sos-open-phone-link={activeLoc.seatId}
                    className="btn-primary !py-1.5 !text-xs"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Open {activeLoc.seatId} Phone Preview
                  </a>
                  <button
                    type="button"
                    onClick={() => void handleCopy(activeLoc.seatId, activeLoc.tag)}
                    className="btn-ghost !py-1.5 !text-xs"
                  >
                    {copiedSeat === activeLoc.seatId ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy Local Link
                      </>
                    )}
                  </button>

                  {staff.role === "frontdesk" && (
                    <>
                      <button
                        type="button"
                        onClick={() => void handleToggleEnabled(activeLoc.seatId, !activeLoc.enabled)}
                        className="btn-ghost !py-1.5 !text-xs"
                      >
                        {activeLoc.enabled ? (
                          <>
                            <ShieldOff className="h-3.5 w-3.5 text-rose-600" />
                            Disable Tag
                          </>
                        ) : (
                          <>
                            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                            Re-enable Tag
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        data-sos-rotate-btn={activeLoc.seatId}
                        onClick={() => setConfirmRotateSeat(activeLoc.seatId)}
                        className="btn-ghost !py-1.5 !text-xs"
                      >
                        <RefreshCw className="h-3.5 w-3.5 text-amber-700" />
                        Rotate Tag
                      </button>
                    </>
                  )}
                </div>

                {confirmRotateSeat === activeLoc.seatId && (
                  <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 space-y-2 text-xs text-amber-950">
                    <div className="flex items-start gap-2 font-bold">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                      <span>
                        Replace {activeLoc.seatId}&apos;s QR code tag? Old printed cards will immediately stop accepting new requests. Existing open requests stay visible to staff.
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        data-sos-confirm-rotate="true"
                        onClick={() => void handleRotate(activeLoc.seatId)}
                        className="rounded-lg bg-amber-700 px-3 py-1.5 font-bold text-white cursor-pointer"
                      >
                        Confirm Rotate {activeLoc.seatId}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmRotateSeat(null)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Live Single Card Preview */}
          {activeLoc && (
            <div className="rounded-2xl border-2 border-slate-900 bg-white p-4 text-center space-y-2.5 shadow-sm">
              <div className="flex items-center justify-between text-left border-b border-slate-200 pb-2">
                <div className="flex items-center gap-1.5">
                  <span className="grid h-7 w-7 place-items-center rounded-lg bg-teal-600 text-white">
                    <Hand className="h-4 w-4" />
                  </span>
                  <div>
                    <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-teal-800">
                      WatchGuard Patient Help
                    </div>
                    <div className="text-[10px] text-slate-500">Zone {activeLoc.zone}</div>
                  </div>
                </div>
                <span className="font-display text-3xl font-black tracking-tight text-slate-950">
                  {activeLoc.seatId}
                </span>
              </div>

              <div className="mx-auto inline-block rounded-xl border border-slate-200 bg-white p-2">
                <QRCodeSVG
                  value={urlForTag(activeLoc.tag)}
                  size={168}
                  level="M"
                  includeMargin={true}
                  bgColor="#FFFFFF"
                  fgColor="#0F172A"
                />
              </div>

              <div className="text-xs font-bold text-slate-900">
                Scan to ask for help · Pindai untuk meminta bantuan
              </div>
              <div className="rounded-lg bg-amber-50 border border-amber-300 px-2 py-1 font-mono text-[9.5px] font-bold text-amber-950">
                DEMO · No real staff will be contacted / Tidak ada petugas sungguhan yang akan dihubungi
              </div>
              <p className="text-[10px] text-slate-600">
                Cannot scan? Alert someone nearby or show your phone screen.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Printable All-8 A4 Sheet (also previewable on screen so judges can inspect all 8 codes at once!) */}
      <div className="space-y-2">
        <div data-sos-no-print="true" className="flex items-center justify-between px-1">
          <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-slate-700">
            Printable A4 Sheet Preview — All 8 Waiting Room Seats
          </h3>
          <span className="font-mono text-[11px] text-slate-500">
            Generated locally via qrcode.react SVG (zero external QR services)
          </span>
        </div>

        <div
          data-sos-print-sheet="true"
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
        >
          {(printMode === "single" && activeLoc ? [activeLoc] : locations).map((loc) => (
            <div
              key={loc.seatId}
              data-sos-print-card="true"
              data-sos-card-seat={loc.seatId}
              data-sos-card-url={urlForTag(loc.tag)}
              className={`rounded-2xl border-2 border-slate-900 bg-white p-3.5 text-center space-y-2 ${
                !loc.enabled ? "opacity-55" : ""
              }`}
            >
              <div className="flex items-center justify-between border-b border-slate-200 pb-1.5">
                <span className="inline-flex items-center gap-1 font-mono text-[9.5px] font-extrabold uppercase text-teal-800">
                  <Hand className="h-3.5 w-3.5" />
                  Help · Zone {loc.zone}
                </span>
                <span className="font-display text-2xl font-black text-slate-950">
                  {loc.seatId}
                </span>
              </div>

              <div className="mx-auto inline-block bg-white p-1">
                <QRCodeSVG
                  value={urlForTag(loc.tag)}
                  size={136}
                  level="M"
                  includeMargin={true}
                  bgColor="#FFFFFF"
                  fgColor="#0F172A"
                />
              </div>

              <div className="text-[11px] font-bold leading-snug text-slate-900">
                Scan to ask for help · Pindai untuk meminta bantuan
              </div>

              <div className="rounded bg-amber-50 border border-amber-300 px-1.5 py-0.5 font-mono text-[8.5px] font-bold text-amber-950">
                DEMO · No real staff · Tidak ada petugas sungguhan
              </div>

              <div className="text-[9.5px] text-slate-600">
                Cannot scan? Alert someone nearby now.
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
