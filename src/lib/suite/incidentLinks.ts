/**
 * WatchGuard Shared Cross-Tool Routing Contract (M3)
 *
 * Resolves exact links between features WITHOUT ever substituting an unrelated
 * occupant, an expired recording, or a synthetic example simply because the seat matches.
 */

import { getRuntimeSuiteFlags } from "./featureRegistry";
import { useRewindStore } from "@/lib/rewind/useRewindStore";
import { useSosStaffStore } from "@/lib/sos/useSosStaffStore";
import type { RewindIncident } from "@/lib/rewind/types";

export interface ExactReplayResolution {
  available: boolean;
  clipId: string | null;
  reason: "ok" | "feature_disabled" | "expired_or_missing";
}

/**
 * Resolves an exact Rewind clip for an incident or marker.
 * - Requires Rewind enabled.
 * - If `clipId` is provided, requires that exact clip to still exist in retained memory.
 * - Otherwise requires matching `seatId` AND (`eventId` match OR trigger timestamp within 5 s of `onsetWallMs`).
 * - NEVER substitutes an example or a different occupant's clip.
 */
export function resolveExactRewindClip(query: {
  seatId: string;
  clipId?: string | null;
  eventId?: string | null;
  onsetWallMs?: number | null;
}): ExactReplayResolution {
  const flags = getRuntimeSuiteFlags();
  if (!flags.rewind) {
    return { available: false, clipId: null, reason: "feature_disabled" };
  }

  const incidents: RewindIncident[] = useRewindStore.getState().incidents;

  if (query.clipId) {
    const exact = incidents.find((c) => c.id === query.clipId && c.seatId === query.seatId);
    return exact
      ? { available: true, clipId: exact.id, reason: "ok" }
      : { available: false, clipId: null, reason: "expired_or_missing" };
  }

  if (query.eventId) {
    const byEvent = incidents.find(
      (c) => c.seatId === query.seatId && c.correlatedEventId === query.eventId,
    );
    if (byEvent) {
      return { available: true, clipId: byEvent.id, reason: "ok" };
    }
  }

  if (typeof query.onsetWallMs === "number" && Number.isFinite(query.onsetWallMs)) {
    const byTime = incidents.find(
      (c) =>
        c.seatId === query.seatId &&
        Math.abs(c.triggerWallMs - query.onsetWallMs!) <= 5_000,
    );
    if (byTime) {
      return { available: true, clipId: byTime.id, reason: "ok" };
    }
  }

  return { available: false, clipId: null, reason: "expired_or_missing" };
}

export interface ConcurrentSosSummary {
  enabled: boolean;
  openCount: number;
  urgentCount: number;
  latestRequestId: string | null;
}

/**
 * Read-only lookup of concurrent Silent SOS requests on a physical seat.
 * Used by Emergency Command Mode & Seat Telemetry to display independent indicators
 * without coupling clinical dispatch to SOS acknowledgement/closure.
 */
export function resolveConcurrentSosSummary(seatId: string): ConcurrentSosSummary {
  const flags = getRuntimeSuiteFlags();
  if (!flags.sos) {
    return { enabled: false, openCount: 0, urgentCount: 0, latestRequestId: null };
  }
  const open = useSosStaffStore
    .getState()
    .requests.filter((r) => r.seatId === seatId && r.status !== "CLOSED");
  return {
    enabled: true,
    openCount: open.length,
    urgentCount: open.filter((r) => r.urgent).length,
    latestRequestId: open[0]?.id ?? null,
  };
}
