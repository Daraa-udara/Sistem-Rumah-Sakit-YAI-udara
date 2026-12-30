"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Hand,
  HeartPulse,
  History,
  Lock,
  Play,
  RefreshCw,
  ShieldAlert,
  UserCheck,
  UserMinus,
  WifiOff,
  X,
} from "lucide-react";
import { useWardStore } from "@/store/useWardStore";
import { SOS_CLOSE_REASONS, type SosCloseReason } from "@/lib/sos/config";
import { SOS_CLOSE_REASON_LABELS, SOS_PATIENT_COPY } from "@/lib/sos/i18n";
import { subscribeSosStaffFeed, useSosStaffStore } from "@/lib/sos/useSosStaffStore";
import type { SosStaffRequestView, SosStaffRole } from "@/lib/sos/types";

interface SosStaffInboxProps {
  variant: "drawer" | "nurse" | "full";
  externalZoneFilter?: "ALL" | "A" | "B";
  onRequestZoneChange?: (zone: "ALL" | "A" | "B") => void;
  defaultDemoRole?: SosStaffRole;
  onCloseDrawer?: () => void;
}

function formatAgeFromServer(nowMs: number, pastMs: number | null): string {
  if (!pastMs) return "00:00";
  const sec = Math.max(0, Math.floor((nowMs - pastMs) / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function formatWallClock(ms: number | null): string {
  if (!ms) return "--:--:--";
  return new Date(ms).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

export default function SosStaffInbox({
  variant,
  externalZoneFilter,
  onRequestZoneChange,
  defaultDemoRole = "frontdesk",
  onCloseDrawer,
}: SosStaffInboxProps) {
  const connectionState = useSosStaffStore((s) => s.connectionState);
  const staff = useSosStaffStore((s) => s.staff);
  const requests = useSosStaffStore((s) => s.requests);
  const summary = useSosStaffStore((s) => s.summary);
  const serverClockOffsetMs = useSosStaffStore((s) => s.serverClockOffsetMs);
  const lastError = useSosStaffStore((s) => s.lastError);
  const actionFeedbackById = useSosStaffStore((s) => s.actionFeedbackById);
  const authorizeLocalDemoStaff = useSosStaffStore((s) => s.authorizeLocalDemoStaff);
  const performAction = useSosStaffStore((s) => s.performAction);
  const refreshQueue = useSosStaffStore((s) => s.refreshQueue);

  // Read-only ward seats to note occupancy/clinical mismatch without modifying clinical state
  const wardSeats = useWardStore((s) => s.seats);

  const [tab, setTab] = useState<"needs_attention" | "in_progress" | "closed">("needs_attention");
  const [internalZone, setInternalZone] = useState<"ALL" | "A" | "B">("ALL");
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);
  const [closingId, setClosingId] = useState<string | null>(null);
  const [selectedCloseReason, setSelectedCloseReason] = useState<SosCloseReason>("ASSISTANCE_PROVIDED");
  const [busyRequestId, setBusyRequestId] = useState<string | null>(null);
  const [tickNow, setTickNow] = useState<number>(() => Date.now());

  const activeZone = externalZoneFilter ?? internalZone;

  useEffect(() => {
    return subscribeSosStaffFeed({ autoDemoRole: defaultDemoRole });
  }, [defaultDemoRole]);

  // 1-second local display tick anchored to authoritative server clock offset
  useEffect(() => {
    const id = setInterval(() => setTickNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const serverNowMs = tickNow + serverClockOffsetMs;

  const wardSeatMap = useMemo(
    () => new Map(wardSeats.map((s) => [s.id, s])),
    [wardSeats],
  );

  // Count urgent requests outside the current zone filter so filters NEVER hide urgent work!
  const urgentOutsideFilter = useMemo(() => {
    if (activeZone === "ALL") return 0;
    return requests.filter(
      (r) => r.status !== "CLOSED" && r.urgent && r.zone !== activeZone,
    ).length;
  }, [requests, activeZone]);

  // Group count of open requests per seat so multi-person requests at the same seat show a clear count
  const openCountBySeat = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of requests) {
      if (r.status !== "CLOSED") {
        counts.set(r.seatId, (counts.get(r.seatId) ?? 0) + 1);
      }
    }
    return counts;
  }, [requests]);

  const filteredRequests = useMemo(() => {
    return requests.filter((r) => {
      if (activeZone !== "ALL" && r.zone !== activeZone) return false;
      if (tab === "needs_attention") {
        return r.status === "OPEN" || r.status === "ACKNOWLEDGED" || (r.status === "RESPONDING" && r.acknowledgedNeedVersion < r.needVersion);
      }
      if (tab === "in_progress") {
        return r.status === "RESPONDING";
      }
      return r.status === "CLOSED";
    });
  }, [requests, activeZone, tab]);

  const handleAction = async (
    req: SosStaffRequestView,
    action: "acknowledge" | "take" | "start_responding" | "release" | "close",
    closeReason?: SosCloseReason,
  ) => {
    setBusyRequestId(req.id);
    try {
      const res = await performAction({
        requestId: req.id,
        action,
        expectedVersion: req.version,
        closeReason,
      });
      if (res.ok && action === "close") {
        setClosingId(null);
      }
    } finally {
      setBusyRequestId(null);
    }
  };

  if (connectionState === "disabled") {
    return null;
  }

  return (
    <section
      data-sos-staff-inbox={variant}
      aria-label="Patient Silent SOS Requests"
      className={`scroll-mt-16 rounded-2xl border bg-white shadow-2xs overflow-hidden ${
        summary.unacknowledgedUrgentCount > 0 ? "border-rose-300" : "border-slate-200"
      }`}
    >
      {/* Inbox Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/80 px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="grid h-7 w-7 place-items-center rounded-lg border border-teal-200 bg-teal-50 text-teal-700">
            <Hand className="h-4 w-4" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-mono text-xs font-extrabold uppercase tracking-wider text-slate-900">
                Patient Requests
              </h2>
              {connectionState === "connected" || connectionState === "stale" ? (
                <span className="font-mono text-[11px] font-semibold text-slate-600 tabular-nums">
                  {summary.openCount} open ·{" "}
                  <span className={summary.urgentOpenCount > 0 ? "font-bold text-rose-700" : ""}>
                    {summary.urgentOpenCount} urgent
                  </span>
                </span>
              ) : (
                <span className="font-mono text-[11px] font-semibold text-amber-800">
                  {connectionState === "unauthorized" ? "Authorization required" : "Requests unavailable"}
                </span>
              )}
            </div>
            <div className="text-[10.5px] text-slate-500">
              DEMO · No real staff will be contacted
              {staff ? ` · Signed in as ${staff.displayName}` : ""}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {!externalZoneFilter && (
            <select
              aria-label="Filter patient requests by zone"
              value={internalZone}
              onChange={(e) => setInternalZone(e.target.value as "ALL" | "A" | "B")}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700"
            >
              <option value="ALL">All zones</option>
              <option value="A">Zone A</option>
              <option value="B">Zone B</option>
            </select>
          )}
          <button
            type="button"
            onClick={() => void refreshQueue()}
            title="Refresh patient requests"
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
          {onCloseDrawer && (
            <button
              type="button"
              onClick={onCloseDrawer}
              aria-label="Close patient requests panel"
              className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Connection / Authorization / Urgent Alert Banners */}
      {connectionState === "unauthorized" && (
        <div
          data-sos-unauthorized="true"
          className="p-4 space-y-3 bg-slate-50/60"
        >
          <div className="flex items-start gap-2.5 text-xs text-slate-700">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
            <div>
              <div className="font-bold text-slate-900">Staff authorization required</div>
              <p className="mt-0.5 leading-relaxed">
                Patient requests require an authorized server staff session. In this local demo, start a scoped synthetic session below:
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              data-sos-auth-role="frontdesk"
              onClick={() => void authorizeLocalDemoStaff("frontdesk")}
              className="btn-primary !py-1.5 !text-xs"
            >
              Authorize Frontdesk (Local Demo)
            </button>
            <button
              type="button"
              data-sos-auth-role="nurse"
              onClick={() => void authorizeLocalDemoStaff("nurse")}
              className="btn-ghost !py-1.5 !text-xs"
            >
              Authorize Nurse Station (Local Demo)
            </button>
          </div>
        </div>
      )}

      {(connectionState === "unavailable" || connectionState === "stale") && (
        <div
          data-sos-unavailable-banner="true"
          className="flex items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-950"
        >
          <span className="flex items-center gap-2 font-semibold">
            <WifiOff className="h-4 w-4 shrink-0 text-amber-700" />
            {connectionState === "unavailable"
              ? "Requests unavailable — cannot reach Silent SOS local service."
              : "Feed connection interrupted — showing last synced requests."}
          </span>
          <button
            type="button"
            onClick={() => void refreshQueue()}
            className="rounded-md border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-bold text-amber-900 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {lastError && connectionState === "connected" && (
        <div className="border-b border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-800">
          {lastError}
        </div>
      )}

      {(connectionState === "connected" || connectionState === "stale") && (
        <>
          {/* Persistent Unseen Urgent Summary Strip */}
          {summary.unacknowledgedUrgentCount > 0 && (
            <div
              data-sos-unseen-urgent-banner="true"
              className="flex flex-wrap items-center justify-between gap-2 border-b border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-950"
            >
              <div className="flex items-center gap-2 font-bold">
                <ShieldAlert className="h-4 w-4 shrink-0 text-rose-600" />
                <span>
                  {summary.unacknowledgedUrgentCount} unacknowledged urgent request
                  {summary.unacknowledgedUrgentCount > 1 ? "s" : ""}
                </span>
              </div>
              <span className="font-mono text-[11px] font-bold text-rose-800 tabular-nums">
                Oldest unseen urgent: {formatAgeFromServer(serverNowMs, summary.oldestUnseenUrgentAtMs)} ago
              </span>
            </div>
          )}

          {/* Cross-Zone Urgent Guard Banner (Zone filters NEVER hide urgent requests!) */}
          {urgentOutsideFilter > 0 && (
            <div
              data-sos-outside-filter-urgent="true"
              className="flex flex-wrap items-center justify-between gap-2 border-b border-rose-200 bg-rose-100/80 px-4 py-2 text-xs text-rose-950"
            >
              <span className="font-bold">
                {urgentOutsideFilter} urgent request{urgentOutsideFilter > 1 ? "s" : ""} outside Zone {activeZone}
              </span>
              <button
                type="button"
                onClick={() => {
                  if (onRequestZoneChange) onRequestZoneChange("ALL");
                  else setInternalZone("ALL");
                  setTab("needs_attention");
                }}
                className="rounded-md bg-rose-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-800 cursor-pointer"
              >
                Show all zones
              </button>
            </div>
          )}

          {/* View Tabs: Needs attention / In progress / Closed */}
          <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 bg-white px-4 py-2">
            {(
              [
                {
                  id: "needs_attention" as const,
                  label: "Needs attention",
                  count: requests.filter(
                    (r) =>
                      (activeZone === "ALL" || r.zone === activeZone) &&
                      (r.status === "OPEN" ||
                        r.status === "ACKNOWLEDGED" ||
                        (r.status === "RESPONDING" && r.acknowledgedNeedVersion < r.needVersion)),
                  ).length,
                },
                {
                  id: "in_progress" as const,
                  label: "In progress",
                  count: requests.filter(
                    (r) => (activeZone === "ALL" || r.zone === activeZone) && r.status === "RESPONDING",
                  ).length,
                },
                {
                  id: "closed" as const,
                  label: "Closed",
                  count: requests.filter(
                    (r) => (activeZone === "ALL" || r.zone === activeZone) && r.status === "CLOSED",
                  ).length,
                },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                data-sos-inbox-tab={item.id}
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold transition-colors cursor-pointer ${
                  tab === item.id
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                <span>{item.label}</span>
                <span className="font-mono text-[10px] opacity-80">{item.count}</span>
              </button>
            ))}
          </div>

          {/* Request List */}
          <div className="divide-y divide-slate-100 p-3 space-y-2.5">
            {filteredRequests.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center text-xs text-slate-500">
                No {tab === "needs_attention" ? "open" : tab === "in_progress" ? "in-progress" : "closed"} patient requests
                {activeZone !== "ALL" ? ` in Zone ${activeZone}` : ""}.
              </div>
            ) : (
              filteredRequests.map((req) => {
                const needsAck = req.acknowledgedNeedVersion < req.needVersion;
                const isUrgentUpdate = req.urgent && needsAck && req.needVersion > 1;
                const isMine = Boolean(staff && req.ownerStaffId === staff.staffId);
                const isOtherOwner = Boolean(req.ownerStaffId && !isMine);
                const isBusy = busyRequestId === req.id;
                const feedback = actionFeedbackById[req.id];
                const wardSeat = wardSeatMap.get(req.seatId);
                const sameSeatOpen = openCountBySeat.get(req.seatId) ?? 1;
                const historyOpen = expandedHistoryId === req.id;
                const closeOpen = closingId === req.id;

                return (
                  <article
                    key={req.id}
                    data-sos-request-card={req.id}
                    data-sos-request-seat={req.seatId}
                    className={`rounded-xl border p-3.5 space-y-2.5 transition-colors ${
                      isUrgentUpdate || (req.urgent && needsAck)
                        ? "border-rose-300 bg-rose-50/50"
                        : req.category === "FEELING_WORSE" && req.status !== "CLOSED"
                          ? "border-amber-300 bg-amber-50/40"
                          : "border-slate-200 bg-white"
                    }`}
                  >
                    {/* Top Metadata Row */}
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-display text-sm font-extrabold text-slate-950">
                            {req.seatId} · Zone {req.zone}
                          </span>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-600">
                            {req.shortRef}
                          </span>
                          {sameSeatOpen > 1 && req.status !== "CLOSED" && (
                            <span className="rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-indigo-700">
                              {sameSeatOpen} open at {req.seatId}
                            </span>
                          )}
                          {isUrgentUpdate ? (
                            <span className="rounded bg-rose-600 px-1.5 py-0.5 font-mono text-[10px] font-extrabold uppercase text-white">
                              URGENT UPDATE
                            </span>
                          ) : req.urgent && req.status !== "CLOSED" ? (
                            <span className="rounded bg-rose-100 border border-rose-300 px-1.5 py-0.5 font-mono text-[10px] font-extrabold uppercase text-rose-800">
                              URGENT
                            </span>
                          ) : req.category === "FEELING_WORSE" && req.status !== "CLOSED" ? (
                            <span className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-100/80 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-900">
                              <HeartPulse className="h-3 w-3" />
                              Feeling worse (patient report)
                            </span>
                          ) : null}
                          <span className="rounded border border-teal-200 bg-teal-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-teal-800">
                            Patient button
                          </span>
                        </div>

                        <div className="text-sm font-bold text-slate-900">
                          {SOS_PATIENT_COPY.en.categories[req.category]}
                        </div>

                        {req.initialCategory !== req.category && (
                          <div className="text-xs text-slate-600">
                            Earlier request:{" "}
                            <span className="font-semibold">
                              {SOS_PATIENT_COPY.en.categoryShort[req.initialCategory]}
                            </span>
                          </div>
                        )}

                        {isUrgentUpdate && (
                          <div className="text-xs font-semibold text-rose-800">
                            Staff saw the earlier request. New acknowledgement needed.
                          </div>
                        )}
                      </div>

                      <div className="text-right font-mono text-[11px] tabular-nums space-y-0.5 shrink-0">
                        <div className="font-bold text-slate-900 flex items-center justify-end gap-1">
                          <Clock className="h-3 w-3 text-slate-400" />
                          {formatAgeFromServer(serverNowMs, req.createdAtMs)} ago
                        </div>
                        {req.escalatedAtMs && req.escalatedAtMs !== req.createdAtMs && (
                          <div className="text-[10px] font-bold text-rose-700">
                            Escalated {formatAgeFromServer(serverNowMs, req.escalatedAtMs)} ago
                          </div>
                        )}
                        <div className="text-[10px] text-slate-500">
                          {req.status} · v{req.version}
                        </div>
                      </div>
                    </div>

                    {/* Ownership, Correction & Occupancy Flags */}
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                      {req.ownerName ? (
                        <span className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-800">
                          <UserCheck className="h-3 w-3" />
                          Owner: {req.ownerName}
                        </span>
                      ) : (
                        <span className="text-slate-500">Unassigned</span>
                      )}

                      {req.acknowledgedAtMs && !needsAck && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-800">
                          <Check className="h-3 w-3" />
                          Seen by {req.acknowledgedBy} ({formatWallClock(req.acknowledgedAtMs)})
                        </span>
                      )}

                      {req.patientCorrectionFlag && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-100 px-2 py-0.5 font-bold text-amber-950">
                          <AlertTriangle className="h-3 w-3" />
                          Patient noted: Sent by mistake (review before closing)
                        </span>
                      )}

                      {wardSeat && wardSeat.status === "CRITICAL_FAINT" && req.status !== "CLOSED" && (
                        <span className="rounded-md border border-rose-200 bg-white px-2 py-0.5 text-[10.5px] font-semibold text-rose-700">
                          Ward note: {req.seatId} also has a separate Code Blue
                        </span>
                      )}

                      {req.status === "CLOSED" && req.closeReason && (
                        <span className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
                          Closed ({SOS_CLOSE_REASON_LABELS[req.closeReason]}) by {req.closedBy}
                        </span>
                      )}
                    </div>

                    {feedback && (
                      <div className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-950">
                        {feedback}
                      </div>
                    )}

                    {/* Stable Explicit Staff Actions */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      {req.status !== "CLOSED" && (
                        <>
                          {needsAck && (
                            <button
                              type="button"
                              data-sos-action="acknowledge"
                              disabled={isBusy}
                              onClick={() => void handleAction(req, "acknowledge")}
                              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                            >
                              <Check className="h-3.5 w-3.5" />
                              {isUrgentUpdate ? `Acknowledge ${req.seatId} update` : `Acknowledge ${req.seatId}`}
                            </button>
                          )}

                          {!req.ownerStaffId && (
                            <button
                              type="button"
                              data-sos-action="take"
                              disabled={isBusy}
                              onClick={() => void handleAction(req, "take")}
                              title="Claim this request and acknowledge the current need in one step"
                              className="inline-flex items-center gap-1 rounded-lg border border-indigo-300 bg-indigo-50 px-2.5 py-1.5 text-[11px] font-bold text-indigo-800 hover:bg-indigo-100 disabled:opacity-50 cursor-pointer"
                            >
                              <UserCheck className="h-3.5 w-3.5" />
                              {needsAck ? `Take ${req.seatId} & Ack` : `Take ${req.seatId}`}
                            </button>
                          )}

                          {isMine && req.status !== "RESPONDING" && (
                            <button
                              type="button"
                              data-sos-action="start_responding"
                              disabled={isBusy}
                              onClick={() => void handleAction(req, "start_responding")}
                              className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                            >
                              <Play className="h-3 w-3" />
                              Start responding
                            </button>
                          )}

                          {isMine && (
                            <button
                              type="button"
                              data-sos-action="release"
                              disabled={isBusy}
                              onClick={() => void handleAction(req, "release")}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                            >
                              <UserMinus className="h-3.5 w-3.5" />
                              Release
                            </button>
                          )}

                          {!isOtherOwner && (
                            <button
                              type="button"
                              data-sos-action="open_close"
                              disabled={isBusy || needsAck}
                              title={
                                needsAck
                                  ? "Acknowledge the latest request/update before closing"
                                  : "Close request with a recorded reason"
                              }
                              onClick={() => setClosingId(closeOpen ? null : req.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-45 cursor-pointer"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Close
                            </button>
                          )}
                        </>
                      )}

                      <button
                        type="button"
                        data-sos-action="history"
                        onClick={() => setExpandedHistoryId(historyOpen ? null : req.id)}
                        className="ml-auto inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <History className="h-3.5 w-3.5" />
                        {historyOpen ? "Hide history" : "View history"}
                        {historyOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                      </button>
                    </div>

                    {/* Deliberate Close Reason Drawer */}
                    {closeOpen && req.status !== "CLOSED" && (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 space-y-2">
                        <div className="text-xs font-bold text-emerald-950">
                          Close {req.seatId} ({req.shortRef}) — select recorded reason:
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            aria-label="Close reason"
                            value={selectedCloseReason}
                            onChange={(e) => setSelectedCloseReason(e.target.value as SosCloseReason)}
                            className="flex-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
                          >
                            {SOS_CLOSE_REASONS.map((code) => (
                              <option key={code} value={code}>
                                {SOS_CLOSE_REASON_LABELS[code]}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            data-sos-confirm-close="true"
                            disabled={isBusy}
                            onClick={() => void handleAction(req, "close", selectedCloseReason)}
                            className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                          >
                            Confirm Close
                          </button>
                          <button
                            type="button"
                            onClick={() => setClosingId(null)}
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Chronological Factual History Timeline */}
                    {historyOpen && (
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1.5">
                        <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          Factual Action Timeline ({req.history.length} events)
                        </div>
                        <ul className="space-y-1 font-mono text-[11px] text-slate-700">
                          {req.history.map((h) => (
                            <li key={h.id} className="flex flex-wrap items-baseline gap-x-2">
                              <span className="font-bold text-slate-900">{formatWallClock(h.atMs)}</span>
                              <span className="rounded bg-white px-1.5 py-0.2 border border-slate-200 text-[10px]">
                                {h.actorLabel}
                              </span>
                              <span>{h.detail}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </div>
        </>
      )}
    </section>
  );
}
