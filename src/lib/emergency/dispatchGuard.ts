import { isEmergencyCommandEnabled } from "./config";
import type { SeatStatus } from "@/lib/types";

/**
 * Narrow, feature-gated synchronous duplicate-dispatch guard at the active ward owner boundary.
 *
 * Prevents a second accepted dispatch for the SAME critical episode through overlapping controls
 * (Command Mode button, Seat card, Triage Queue, 3D toolbar, rapid double-click, keyboard repeat),
 * while preserving:
 * - normal dispatches when Emergency Command Mode is disabled (100% pass-through)
 * - non-critical dispatches (PAIN_DISTRESS, SLEEPING_WARNING, etc.)
 * - nurse task completion
 * - later genuine critical incidents on the same seat
 */

const activeInFlightSeats = new Set<string>();
const dispatchedCriticalKeys = new Map<string, string>(); // seatId -> episodeKey

export function buildCriticalGuardKey(seatId: string, statusSince: number, alertStartedAt: number | null): string {
  return `${seatId}|${statusSince}|${alertStartedAt ?? "none"}`;
}

/**
 * Called synchronously inside `dispatchNurseToSeat` on the active ward owner ONLY when
 * Emergency Command Mode is enabled. Returns `false` if this exact critical episode is
 * already dispatched or mid-flight, preventing accidental duplicates without permanent locks.
 */
export function claimCriticalDispatchGuard(params: {
  seatId: string;
  currentStatus: SeatStatus;
  statusSince: number;
  alertStartedAt: number | null;
}): boolean {
  if (!isEmergencyCommandEnabled()) return true;

  // Already dispatched on this seat -> reject overlapping second dispatch immediately
  if (params.currentStatus === "DISPATCHED") {
    return false;
  }

  // Only guard CRITICAL_FAINT episodes; preserve all non-critical workflows untouched
  if (params.currentStatus !== "CRITICAL_FAINT") {
    return true;
  }

  if (activeInFlightSeats.has(params.seatId)) {
    return false;
  }

  const key = buildCriticalGuardKey(params.seatId, params.statusSince, params.alertStartedAt);
  if (dispatchedCriticalKeys.get(params.seatId) === key) {
    return false;
  }

  activeInFlightSeats.add(params.seatId);
  dispatchedCriticalKeys.set(params.seatId, key);
  return true;
}

export function releaseInFlightCriticalDispatch(seatId: string) {
  activeInFlightSeats.delete(seatId);
}

/** Clears seat guard entry when a seat leaves DISPATCHED/CRITICAL_FAINT or resets. */
export function clearCriticalDispatchGuardForSeat(seatId: string) {
  activeInFlightSeats.delete(seatId);
  dispatchedCriticalKeys.delete(seatId);
}

export function resetAllCriticalDispatchGuards() {
  activeInFlightSeats.clear();
  dispatchedCriticalKeys.clear();
}
