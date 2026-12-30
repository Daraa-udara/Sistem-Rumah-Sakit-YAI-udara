"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Footprints,
  Hand,
  HeartPulse,
  HelpCircle,
  MessageSquare,
  RefreshCw,
  ShieldAlert,
  Smartphone,
  Stethoscope,
  WifiOff,
} from "lucide-react";
import { SOS_CONFIG, type SosCategoryCode } from "@/lib/sos/config";
import { detectPreferredLocale, SOS_PATIENT_COPY } from "@/lib/sos/i18n";
import type {
  SosLocale,
  SosPatientReceiptView,
  SosPublicLocationView,
} from "@/lib/sos/types";

interface PatientHelpPhoneProps {
  featureEnabled: boolean;
  initialLocation: (SosPublicLocationView & { retired?: boolean }) | null;
  rawTag: string;
}

type DeliveryState =
  | "ready"
  | "sending"
  | "confirmed"
  | "offline_not_sent"
  | "uncertain"
  | "rejected";

const TAB_HANDLE_STORAGE_KEY = "wg_sos_tab_handle_v1";

function createRandomKey(prefix: string): string {
  const bytes = new Uint8Array(12);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${prefix}-${hex}`;
}

function getOrCreateTabHandle(): string {
  if (typeof window === "undefined") return "ssr-tab-placeholder";
  try {
    const existing = window.sessionStorage.getItem(TAB_HANDLE_STORAGE_KEY);
    if (existing && existing.length >= 12) return existing;
    const fresh = createRandomKey("tab");
    window.sessionStorage.setItem(TAB_HANDLE_STORAGE_KEY, fresh);
    return fresh;
  } catch {
    return createRandomKey("tab");
  }
}

function rotateTabHandle(): string {
  const fresh = createRandomKey("tab");
  try {
    window.sessionStorage.setItem(TAB_HANDLE_STORAGE_KEY, fresh);
  } catch {
    /* ignore */
  }
  return fresh;
}

function formatClockHM(ms: number | null): string {
  if (!ms) return "--:--";
  const d = new Date(ms);
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
}

export default function PatientHelpPhone({
  featureEnabled,
  initialLocation,
  rawTag,
}: PatientHelpPhoneProps) {
  const [locale, setLocale] = useState<SosLocale>("en");
  const [location, setLocation] = useState<(SosPublicLocationView & { retired?: boolean }) | null>(
    initialLocation,
  );
  const [deliveryState, setDeliveryState] = useState<DeliveryState>("ready");
  const [receipt, setReceipt] = useState<SosPatientReceiptView | null>(null);
  const [pendingAttempt, setPendingAttempt] = useState<{
    category: SosCategoryCode;
    idempotencyKey: string;
  } | null>(null);
  const [staleConnection, setStaleConnection] = useState(false);
  const [lastCheckedMs, setLastCheckedMs] = useState<number | null>(null);
  const [statusAnnouncement, setStatusAnnouncement] = useState("");
  const [errorDetail, setErrorDetail] = useState<string | null>(null);

  const [showScreenCard, setShowScreenCard] = useState(false);
  const [showWrongSeat, setShowWrongSeat] = useState(false);
  const [showMistakeConfirm, setShowMistakeConfirm] = useState(false);
  const [updatingAction, setUpdatingAction] = useState<string | null>(null);

  const tabHandleRef = useRef<string>("");
  const submitLockRef = useRef<boolean>(false);
  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const backoffRef = useRef<number>(SOS_CONFIG.patientPollIntervalMs);
  const lastAnnouncedKeyRef = useRef<string>("");

  const t = SOS_PATIENT_COPY[locale];

  // Auto-detect device language on mount & keep <html lang> accurate
  useEffect(() => {
    const detected = detectPreferredLocale();
    setLocale(detected);
  }, []);

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.lang = t.langAttr;
    }
  }, [t.langAttr]);

  // Establish private server-managed patient session & recover own active request for THIS tab
  useEffect(() => {
    if (!featureEnabled || !rawTag) return;
    tabHandleRef.current = getOrCreateTabHandle();

    let cancelled = false;
    void (async () => {
      try {
        const locRes = await fetch(`/api/sos/locations/${encodeURIComponent(rawTag)}`, {
          cache: "no-store",
        });
        if (locRes.ok) {
          const locData = (await locRes.json()) as {
            location: SosPublicLocationView & { retired?: boolean };
          };
          if (!cancelled) setLocation(locData.location);
        }

        // Recover ONLY an active request belonging to THIS exact tab+session (never another person!)
        const recRes = await fetch(
          `/api/sos/patient/requests?locationTag=${encodeURIComponent(rawTag)}`,
          {
            headers: { [SOS_CONFIG.tabHandleHeader]: tabHandleRef.current },
            cache: "no-store",
          },
        );
        if (recRes.ok) {
          const recData = (await recRes.json()) as { receipt: SosPatientReceiptView | null };
          if (!cancelled && recData.receipt) {
            setReceipt(recData.receipt);
            setDeliveryState("confirmed");
            setLastCheckedMs(Date.now());
          }
        }
      } catch {
        /* initial offline/network error handled gracefully on interaction */
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [featureEnabled, rawTag]);

  // Announce ONLY meaningful status transitions to screen readers (never timer ticks!)
  useEffect(() => {
    let key = `${deliveryState}`;
    let msg = "";
    if (deliveryState === "sending") {
      msg = t.statusSending;
    } else if (deliveryState === "offline_not_sent") {
      msg = t.statusNotSentOffline;
    } else if (deliveryState === "uncertain") {
      msg = t.statusUncertainDelivery;
    } else if (deliveryState === "rejected") {
      msg = t.statusRejected;
    } else if (deliveryState === "confirmed" && receipt) {
      const needsNewAck = receipt.urgent && receipt.acknowledgedNeedVersion < receipt.needVersion;
      key = `confirmed:${receipt.status}:${receipt.needVersion}:${receipt.acknowledgedNeedVersion}:${receipt.patientCorrectionFlag}`;
      if (receipt.status === "CLOSED") {
        msg = t.statusClosed;
      } else if (needsNewAck && receipt.needVersion > 1) {
        msg = t.statusUrgentUpdateWaiting;
      } else if (receipt.status === "RESPONDING") {
        msg = t.statusResponding;
      } else if (receipt.status === "ACKNOWLEDGED" && receipt.acknowledgedNeedVersion >= receipt.needVersion) {
        msg = t.statusAcknowledged;
      } else {
        msg = t.statusReceivedWaiting;
      }
    }
    if (msg && key !== lastAnnouncedKeyRef.current) {
      lastAnnouncedKeyRef.current = key;
      setStatusAnnouncement(msg);
    }
  }, [deliveryState, receipt, t]);

  // Poll server for staff acknowledgement / responding / closed updates while a receipt is active
  const fetchReceiptUpdate = useCallback(async (requestId: string) => {
    if (!tabHandleRef.current) return;
    try {
      const res = await fetch(`/api/sos/patient/requests/${encodeURIComponent(requestId)}`, {
        headers: { [SOS_CONFIG.tabHandleHeader]: tabHandleRef.current },
        cache: "no-store",
      });
      if (res.status === 401 || res.status === 404) {
        setStaleConnection(true);
        return;
      }
      if (!res.ok) {
        setStaleConnection(true);
        backoffRef.current = Math.min(SOS_CONFIG.maxPollBackoffMs, Math.round(backoffRef.current * 1.6));
        return;
      }
      const data = (await res.json()) as { receipt: SosPatientReceiptView };
      setReceipt((prev) => {
        if (prev && data.receipt.version < prev.version) return prev;
        return data.receipt;
      });
      setStaleConnection(false);
      setLastCheckedMs(Date.now());
      backoffRef.current = SOS_CONFIG.patientPollIntervalMs;
    } catch {
      setStaleConnection(true);
      backoffRef.current = Math.min(SOS_CONFIG.maxPollBackoffMs, Math.round(backoffRef.current * 1.6));
    }
  }, []);

  useEffect(() => {
    if (deliveryState !== "confirmed" || !receipt || receipt.status === "CLOSED") {
      if (pollTimerRef.current) {
        clearTimeout(pollTimerRef.current);
        pollTimerRef.current = null;
      }
      return;
    }

    let cancelled = false;
    const schedule = () => {
      if (cancelled) return;
      pollTimerRef.current = setTimeout(async () => {
        if (cancelled) return;
        if (document.visibilityState !== "hidden") {
          await fetchReceiptUpdate(receipt.id);
        }
        schedule();
      }, backoffRef.current);
    };
    schedule();

    const onReconnectOrFocus = () => {
      if (document.visibilityState === "hidden") return;
      backoffRef.current = SOS_CONFIG.patientPollIntervalMs;
      void fetchReceiptUpdate(receipt.id);
    };
    window.addEventListener("online", onReconnectOrFocus);
    document.addEventListener("visibilitychange", onReconnectOrFocus);

    return () => {
      cancelled = true;
      if (pollTimerRef.current) {
        clearTimeout(pollTimerRef.current);
        pollTimerRef.current = null;
      }
      window.removeEventListener("online", onReconnectOrFocus);
      document.removeEventListener("visibilitychange", onReconnectOrFocus);
    };
  }, [deliveryState, receipt?.id, receipt?.status, fetchReceiptUpdate]);

  // Deliberate one-tap submission with 5s timeout & idempotent reconciliation
  const submitHelpCategory = async (
    category: SosCategoryCode,
    existingIdempotencyKey?: string,
  ) => {
    if (!location || !location.enabled || submitLockRef.current) return;

    const idemKey = existingIdempotencyKey ?? createRandomKey("sub");
    setPendingAttempt({ category, idempotencyKey: idemKey });
    setErrorDetail(null);

    // Offline before sending -> never fabricate a ticket!
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setDeliveryState("offline_not_sent");
      return;
    }

    submitLockRef.current = true;
    setDeliveryState("sending");

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), SOS_CONFIG.sendTimeoutMs);

    try {
      if (!tabHandleRef.current) tabHandleRef.current = getOrCreateTabHandle();

      // If retrying an uncertain submission, first check if the server already committed it!
      if (existingIdempotencyKey) {
        const recCheck = await fetch(
          `/api/sos/patient/requests?locationTag=${encodeURIComponent(location.tag)}&idempotencyKey=${encodeURIComponent(idemKey)}`,
          {
            headers: { [SOS_CONFIG.tabHandleHeader]: tabHandleRef.current },
            cache: "no-store",
            signal: controller.signal,
          },
        );
        if (recCheck.ok) {
          const recData = (await recCheck.json()) as { receipt: SosPatientReceiptView | null };
          if (recData.receipt) {
            setReceipt(recData.receipt);
            setDeliveryState("confirmed");
            setPendingAttempt(null);
            setStaleConnection(false);
            setLastCheckedMs(Date.now());
            return;
          }
        }
      }

      const res = await fetch("/api/sos/patient/requests", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          [SOS_CONFIG.tabHandleHeader]: tabHandleRef.current,
        },
        body: JSON.stringify({
          locationTag: location.tag,
          category,
          idempotencyKey: idemKey,
        }),
        cache: "no-store",
        signal: controller.signal,
      });

      const data = (await res.json().catch(() => ({}))) as {
        receipt?: SosPatientReceiptView;
        error?: string;
      };

      if (res.ok && data.receipt) {
        setReceipt(data.receipt);
        setDeliveryState("confirmed");
        setPendingAttempt(null);
        setStaleConnection(false);
        setLastCheckedMs(Date.now());
      } else if (res.status >= 400 && res.status < 500) {
        setDeliveryState("rejected");
        setErrorDetail(data.error ?? null);
      } else {
        setDeliveryState("uncertain");
      }
    } catch {
      setDeliveryState("uncertain");
    } finally {
      clearTimeout(timeoutId);
      submitLockRef.current = false;
    }
  };

  // Escalate existing open request to URGENT_HELP OR mark Sent by mistake
  const sendPatientUpdate = async (action: "escalate_urgent" | "sent_by_mistake") => {
    if (!receipt || receipt.status === "CLOSED" || updatingAction) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setStaleConnection(true);
      setErrorDetail(t.statusNotSentOffline);
      return;
    }

    setUpdatingAction(action);
    setErrorDetail(null);
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), SOS_CONFIG.sendTimeoutMs);

    try {
      const res = await fetch(`/api/sos/patient/requests/${encodeURIComponent(receipt.id)}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          [SOS_CONFIG.tabHandleHeader]: tabHandleRef.current,
        },
        body: JSON.stringify({
          action,
          idempotencyKey: createRandomKey(action),
        }),
        cache: "no-store",
        signal: controller.signal,
      });
      const data = (await res.json().catch(() => ({}))) as {
        receipt?: SosPatientReceiptView;
        error?: string;
      };
      if (res.ok && data.receipt) {
        setReceipt(data.receipt);
        setStaleConnection(false);
        setLastCheckedMs(Date.now());
        if (action === "sent_by_mistake") setShowMistakeConfirm(false);
      } else {
        setErrorDetail(data.error ?? t.statusUncertainDelivery);
      }
    } catch {
      setStaleConnection(true);
      setErrorDetail(t.statusUncertainDelivery);
    } finally {
      clearTimeout(timeoutId);
      setUpdatingAction(null);
    }
  };

  const handleClearScreen = () => {
    // Clears ONLY this local phone screen without withdrawing any open server request!
    tabHandleRef.current = rotateTabHandle();
    setReceipt(null);
    setPendingAttempt(null);
    setDeliveryState("ready");
    setStaleConnection(false);
    setErrorDetail(null);
    setShowMistakeConfirm(false);
  };

  const handleAskAgainAfterClose = () => {
    setReceipt(null);
    setPendingAttempt(null);
    setDeliveryState("ready");
    setErrorDetail(null);
  };

  const seatDisplay = location
    ? `${location.seatLabel} · ${locale === "id" ? location.zoneLabelId : location.zoneLabelEn}`
    : null;

  // Full-Screen High-Contrast Offline "Show This Screen" Card
  if (showScreenCard) {
    return (
      <main
        data-sos-show-screen="true"
        className="flex min-h-[100dvh] flex-col justify-between bg-slate-950 p-5 text-white"
        style={{ paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))" }}
      >
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="rounded-lg border border-amber-400/50 bg-amber-400/15 px-2.5 py-1 font-mono text-[11px] font-bold text-amber-200">
              {t.demoBanner}
            </span>
            <div className="inline-flex rounded-lg border border-slate-700 bg-slate-900 p-0.5 text-xs font-bold">
              {(["en", "id"] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLocale(code)}
                  className={`min-h-[36px] min-w-[40px] rounded-md px-2.5 uppercase cursor-pointer ${
                    locale === code ? "bg-white text-slate-950" : "text-slate-300"
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>
          </div>
          <p className="font-mono text-xs font-bold uppercase tracking-widest text-sky-300">
            {t.showScreenTitle}
          </p>
        </div>

        <div className="my-6 space-y-5">
          {seatDisplay && (
            <div className="inline-block rounded-2xl border-2 border-sky-400 bg-sky-500/20 px-5 py-2.5 font-display text-3xl font-extrabold tracking-tight text-white">
              {seatDisplay}
            </div>
          )}
          <h1 className="font-display text-4xl font-extrabold leading-tight tracking-tight text-white sm:text-5xl">
            {t.showScreenHeadline}
          </h1>
          <p className="text-lg leading-relaxed text-slate-200">{t.showScreenSub}</p>
        </div>

        <button
          type="button"
          onClick={() => setShowScreenCard(false)}
          className="min-h-[54px] w-full rounded-2xl bg-white px-5 py-3 text-base font-bold text-slate-950 shadow-sm active:scale-[0.99] cursor-pointer"
        >
          {t.showScreenBack}
        </button>
      </main>
    );
  }

  return (
    <div
      data-sos-patient-phone="true"
      className="min-h-[100dvh] bg-[#F1F5F9] text-slate-900"
      style={{
        paddingTop: "env(safe-area-inset-top)",
        paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))",
      }}
    >
      {/* Screen-reader polite status region — announces only meaningful transitions */}
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {statusAnnouncement}
      </div>

      <main className="mx-auto flex max-w-md flex-col gap-3.5 px-4 py-4">
        {/* Top Brand + Language Toggle */}
        <header className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-xl border border-sky-200 bg-white text-sky-600 shadow-2xs">
              <Activity className="h-4 w-4" />
            </span>
            <span className="font-display text-sm font-bold tracking-tight text-slate-900">
              WATCH<span className="text-sky-600">GUARD</span>
            </span>
          </div>

          <div
            role="group"
            aria-label="Language"
            className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5 shadow-2xs"
          >
            {(["en", "id"] as const).map((code) => (
              <button
                key={code}
                type="button"
                data-sos-lang={code}
                aria-pressed={locale === code}
                onClick={() => setLocale(code)}
                className={`min-h-[38px] min-w-[44px] rounded-lg px-2.5 font-mono text-xs font-bold uppercase transition-colors cursor-pointer ${
                  locale === code
                    ? "bg-sky-600 text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                {code}
              </button>
            ))}
          </div>
        </header>

        {/* Persistent Demo Warning Banner (always visible!) */}
        <div
          data-sos-demo-banner="true"
          className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-center font-mono text-[11px] font-bold text-amber-950"
        >
          {t.demoBanner}
        </div>

        {/* Service Disabled / Invalid Tag / Disabled Tag States */}
        {!featureEnabled ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3 shadow-2xs">
            <div className="flex items-center gap-2 text-rose-700 font-bold">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <h1 className="text-base">{t.serviceDisabledTitle}</h1>
            </div>
            <p className="text-sm leading-relaxed text-slate-700">{t.serviceDisabledBody}</p>
          </section>
        ) : !location ? (
          <section
            data-sos-invalid-location="true"
            className="rounded-2xl border border-rose-200 bg-white p-5 space-y-3 shadow-2xs"
          >
            <div className="flex items-center gap-2 text-rose-700 font-bold">
              <AlertCircle className="h-5 w-5 shrink-0" />
              <h1 className="text-base">{t.invalidLocationTitle}</h1>
            </div>
            <p className="text-sm leading-relaxed text-slate-700">{t.invalidLocationBody}</p>
          </section>
        ) : !location.enabled ? (
          <section
            data-sos-disabled-location="true"
            className="rounded-2xl border border-amber-300 bg-white p-5 space-y-3 shadow-2xs"
          >
            <div className="flex items-center gap-2 text-amber-800 font-bold">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <h1 className="text-base">{t.disabledLocationTitle}</h1>
            </div>
            <p className="text-sm leading-relaxed text-slate-700">{t.disabledLocationBody}</p>
          </section>
        ) : (
          <>
            {/* Unmistakable Seat Verification Header */}
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h1
                    data-sos-seat-heading="true"
                    className="font-display text-2xl font-extrabold tracking-tight text-slate-950"
                  >
                    {seatDisplay}
                  </h1>
                  <p className="mt-0.5 text-xs text-slate-600">{t.seatCheckHint}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowWrongSeat((v) => !v)}
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <HelpCircle className="h-3.5 w-3.5" />
                  {t.wrongSeatBtn}
                </button>
              </div>

              {showWrongSeat && (
                <div className="mt-3 rounded-xl border border-sky-200 bg-sky-50 p-3 text-xs text-slate-800 space-y-2">
                  <div className="font-bold text-slate-900">{t.wrongSeatTitle}</div>
                  <p className="leading-relaxed">{t.wrongSeatBody}</p>
                  <button
                    type="button"
                    onClick={() => setShowWrongSeat(false)}
                    className="min-h-[38px] rounded-lg border border-sky-300 bg-white px-3 py-1 font-semibold text-sky-800 cursor-pointer"
                  >
                    {t.wrongSeatClose}
                  </button>
                </div>
              )}
            </section>

            {/* ==================== MAIN INTERACTION AREA ==================== */}
            {deliveryState === "confirmed" && receipt ? (
              <section
                data-sos-active-receipt="true"
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3.5"
              >
                {/* Stale Connection Banner */}
                {staleConnection && (
                  <div
                    data-sos-stale-banner="true"
                    className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950"
                  >
                    <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                    <div>
                      <div className="font-bold">{t.staleBanner}</div>
                      {lastCheckedMs && (
                        <div className="mt-0.5 font-mono text-[11px]">
                          {t.lastCheckedLabel}: {formatClockHM(lastCheckedMs)}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Truthful Status Card */}
                {(() => {
                  const needsNewAck =
                    receipt.urgent && receipt.acknowledgedNeedVersion < receipt.needVersion;
                  const isClosed = receipt.status === "CLOSED";
                  const isResponding = receipt.status === "RESPONDING" && !needsNewAck;
                  const isAcknowledged =
                    receipt.status === "ACKNOWLEDGED" &&
                    receipt.acknowledgedNeedVersion >= receipt.needVersion;

                  const toneCls = isClosed
                    ? "border-slate-300 bg-slate-50 text-slate-900"
                    : needsNewAck && receipt.needVersion > 1
                      ? "border-rose-300 bg-rose-50 text-rose-950"
                      : isResponding
                        ? "border-indigo-300 bg-indigo-50 text-indigo-950"
                        : isAcknowledged
                          ? "border-emerald-300 bg-emerald-50 text-emerald-950"
                          : "border-sky-300 bg-sky-50 text-sky-950";

                  const primaryMsg = isClosed
                    ? t.statusClosed
                    : needsNewAck && receipt.needVersion > 1
                      ? t.statusUrgentUpdateWaiting
                      : isResponding
                        ? t.statusResponding
                        : isAcknowledged
                          ? t.statusAcknowledged
                          : t.statusReceivedWaiting;

                  return (
                    <div
                      data-sos-patient-status={receipt.status}
                      data-sos-patient-ack-version={receipt.acknowledgedNeedVersion}
                      data-sos-patient-need-version={receipt.needVersion}
                      className={`rounded-xl border-2 p-4 space-y-2 ${toneCls}`}
                    >
                      <div className="flex items-start gap-2.5">
                        {isClosed ? (
                          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-slate-700" />
                        ) : needsNewAck && receipt.needVersion > 1 ? (
                          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                        ) : isResponding || isAcknowledged ? (
                          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                        ) : (
                          <Clock className="mt-0.5 h-5 w-5 shrink-0 text-sky-600" />
                        )}
                        <p className="text-base font-bold leading-snug">{primaryMsg}</p>
                      </div>

                      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-black/10 text-xs">
                        <div>
                          <div className="text-[10px] font-mono uppercase opacity-70">
                            {t.requestRefLabel}
                          </div>
                          <div className="font-mono font-bold">{receipt.shortRef}</div>
                        </div>
                        <div>
                          <div className="text-[10px] font-mono uppercase opacity-70">
                            {t.sentAtLabel}
                          </div>
                          <div className="font-mono font-bold">{formatClockHM(receipt.createdAtMs)}</div>
                        </div>
                        <div className="col-span-2">
                          <div className="text-[10px] font-mono uppercase opacity-70">
                            {t.currentNeedLabel}
                          </div>
                          <div className="font-semibold">{t.categories[receipt.category]}</div>
                          {receipt.initialCategory !== receipt.category && (
                            <div className="mt-0.5 text-[11px] opacity-80">
                              {t.earlierNeedLabel}: {t.categoryShort[receipt.initialCategory]}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {receipt.patientCorrectionFlag && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
                    {t.correctionRecorded}
                  </div>
                )}

                {errorDetail && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">
                    {errorDetail}
                  </div>
                )}

                {/* Open-Request Actions: Escalate to Urgent + Sent by Mistake */}
                {receipt.status !== "CLOSED" ? (
                  <div className="space-y-2.5">
                    {(!receipt.urgent || receipt.acknowledgedNeedVersion >= receipt.needVersion) && (
                      <button
                        type="button"
                        data-sos-escalate-btn="true"
                        disabled={updatingAction !== null}
                        onClick={() => void sendPatientUpdate("escalate_urgent")}
                        className="flex min-h-[58px] w-full items-center justify-center gap-2.5 rounded-2xl bg-rose-600 px-4 py-3 text-base font-extrabold text-white shadow-sm transition-colors hover:bg-rose-700 disabled:opacity-60 cursor-pointer touch-manipulation"
                      >
                        <AlertTriangle className="h-5 w-5 shrink-0" />
                        <span>{t.escalateUrgentBtn}</span>
                      </button>
                    )}

                    {!receipt.patientCorrectionFlag && !showMistakeConfirm && (
                      <button
                        type="button"
                        data-sos-mistake-btn="true"
                        disabled={updatingAction !== null}
                        onClick={() => setShowMistakeConfirm(true)}
                        className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer touch-manipulation"
                      >
                        {t.sentByMistakeBtn}
                      </button>
                    )}

                    {showMistakeConfirm && (
                      <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 space-y-2.5">
                        <div className="text-sm font-bold text-amber-950">
                          {t.sentByMistakeConfirmTitle}
                        </div>
                        <p className="text-xs leading-relaxed text-amber-900">
                          {t.sentByMistakeConfirmBody}
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            data-sos-mistake-confirm="true"
                            disabled={updatingAction !== null}
                            onClick={() => void sendPatientUpdate("sent_by_mistake")}
                            className="min-h-[44px] flex-1 rounded-xl bg-amber-700 px-3 py-2 text-xs font-bold text-white cursor-pointer"
                          >
                            {t.sentByMistakeConfirmYes}
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowMistakeConfirm(false)}
                            className="min-h-[44px] flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                          >
                            {t.sentByMistakeConfirmCancel}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    data-sos-ask-again-btn="true"
                    onClick={handleAskAgainAfterClose}
                    className="min-h-[52px] w-full rounded-2xl bg-sky-600 px-4 py-3 text-base font-bold text-white hover:bg-sky-700 cursor-pointer touch-manipulation"
                  >
                    {t.askAgainBtn}
                  </button>
                )}

                {/* Clear local screen only (never deletes server ticket) */}
                <div className="border-t border-slate-100 pt-2.5 text-center space-y-1">
                  <button
                    type="button"
                    data-sos-clear-screen="true"
                    onClick={handleClearScreen}
                    className="min-h-[44px] px-3 text-xs font-semibold text-slate-500 underline hover:text-slate-800 cursor-pointer"
                  >
                    {t.clearScreenBtn}
                  </button>
                  <p className="text-[11px] text-slate-500">{t.clearScreenHint}</p>
                </div>
              </section>
            ) : (
              <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    {t.howCanWeHelp}
                  </h2>
                  <p className="text-xs text-slate-600">{t.tapExplainer}</p>
                </div>

                {/* Delivery Feedback for Sending / Offline / Uncertain / Rejected */}
                {deliveryState === "sending" && (
                  <div
                    data-sos-delivery-state="sending"
                    className="flex items-center gap-2.5 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-3 text-sm font-bold text-sky-900"
                  >
                    <RefreshCw className="h-4 w-4 animate-spin shrink-0 text-sky-600" />
                    <span>{t.statusSending}</span>
                  </div>
                )}

                {(deliveryState === "offline_not_sent" ||
                  deliveryState === "uncertain" ||
                  deliveryState === "rejected") && (
                  <div
                    data-sos-delivery-state={deliveryState}
                    className="rounded-xl border-2 border-rose-300 bg-rose-50 p-3.5 space-y-2.5"
                  >
                    <div className="flex items-start gap-2 text-sm font-bold text-rose-950">
                      <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                      <span>
                        {deliveryState === "offline_not_sent"
                          ? t.statusNotSentOffline
                          : deliveryState === "uncertain"
                            ? t.statusUncertainDelivery
                            : t.statusRejected}
                      </span>
                    </div>
                    {errorDetail && <p className="text-xs text-rose-800">{errorDetail}</p>}
                    {pendingAttempt && deliveryState !== "rejected" && (
                      <button
                        type="button"
                        data-sos-retry-btn="true"
                        onClick={() =>
                          void submitHelpCategory(
                            pendingAttempt.category,
                            pendingAttempt.idempotencyKey,
                          )
                        }
                        className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-rose-700 px-3 py-2 text-xs font-bold text-white cursor-pointer"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        {t.retrySameBtn}
                      </button>
                    )}
                  </div>
                )}

                {/* 1. Prominent One-Tap Urgent Button */}
                <button
                  type="button"
                  data-sos-category="URGENT_HELP"
                  disabled={deliveryState === "sending"}
                  onClick={() => void submitHelpCategory("URGENT_HELP")}
                  className="flex min-h-[64px] w-full items-center gap-3 rounded-2xl bg-rose-600 px-4 py-3.5 text-left text-base font-extrabold text-white shadow-sm transition-colors hover:bg-rose-700 active:bg-rose-800 disabled:opacity-60 cursor-pointer touch-manipulation"
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/20">
                    <AlertTriangle className="h-5 w-5" />
                  </span>
                  <span>{t.categories.URGENT_HELP}</span>
                </button>

                {/* 2–5. Calm High-Contrast Assistance Buttons */}
                <div className="space-y-2.5 pt-1">
                  {(
                    [
                      { code: "FEELING_WORSE" as const, icon: HeartPulse, accent: "text-amber-700 bg-amber-50 border-amber-200" },
                      { code: "MOBILITY" as const, icon: Footprints, accent: "text-sky-700 bg-sky-50 border-sky-200" },
                      { code: "NURSE" as const, icon: Stethoscope, accent: "text-teal-700 bg-teal-50 border-teal-200" },
                      { code: "COMMUNICATION" as const, icon: MessageSquare, accent: "text-indigo-700 bg-indigo-50 border-indigo-200" },
                    ] as const
                  ).map(({ code, icon: Icon, accent }) => (
                    <button
                      key={code}
                      type="button"
                      data-sos-category={code}
                      disabled={deliveryState === "sending"}
                      onClick={() => void submitHelpCategory(code)}
                      className="flex min-h-[54px] w-full items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 px-3.5 py-3 text-left text-sm font-bold text-slate-900 transition-colors hover:border-sky-300 hover:bg-white active:bg-sky-50 disabled:opacity-60 cursor-pointer touch-manipulation"
                    >
                      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl border ${accent}`}>
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="leading-snug">{t.categories[code]}</span>
                    </button>
                  ))}
                </div>
              </section>
            )}
          </>
        )}

        {/* Always-Reachable Direct-Help Offline Alternative */}
        <button
          type="button"
          data-sos-show-screen-btn="true"
          onClick={() => setShowScreenCard(true)}
          className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-slate-800 bg-white px-4 py-3 text-sm font-bold text-slate-900 shadow-2xs transition-colors hover:bg-slate-900 hover:text-white cursor-pointer touch-manipulation"
        >
          <Smartphone className="h-4 w-4 shrink-0" />
          <span>{t.showScreenBtn}</span>
        </button>

        <footer className="flex items-center justify-center gap-1.5 px-2 text-center text-xs font-medium text-slate-600">
          <Hand className="h-3.5 w-3.5 shrink-0 text-slate-500" />
          <span>{t.directHelpFooter}</span>
        </footer>
      </main>
    </div>
  );
}
