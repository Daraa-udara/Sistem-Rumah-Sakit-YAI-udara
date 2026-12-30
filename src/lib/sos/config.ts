/**
 * Independent feature switch & server enablement guard for
 * Feature #06 — WatchGuard Silent SOS (Patient Emergency Button).
 *
 * Client build flag:
 *   NEXT_PUBLIC_WATCHGUARD_SILENT_SOS=true|1|on   -> force ON (UI visibility)
 *   NEXT_PUBLIC_WATCHGUARD_SILENT_SOS=false|0|off -> force OFF
 *   Default when unset: ON in local dev (NODE_ENV !== "production"), OFF in production.
 *
 * Server enablement guard:
 *   A public NEXT_PUBLIC_* build flag NEVER activates the demo backend in production.
 *   Server routes require BOTH non-production mode (or explicit server-only
 *   WATCHGUARD_SILENT_SOS_SERVER_ENABLE=true) AND the public flag not explicitly disabled.
 *
 * Changing NEXT_PUBLIC_* requires restarting `npm run dev` or running `npm run build`.
 */

import {
  getRuntimeSuiteFlags,
  isSuiteFeatureEnabled,
  resolveSingleFlag,
  resolveSosServerGate,
} from "@/lib/suite/featureRegistry";

export function resolveSilentSosEnabled(
  envVal: string | undefined = process.env.NEXT_PUBLIC_WATCHGUARD_SILENT_SOS,
  nodeEnv: string | undefined = process.env.NODE_ENV,
  suiteFlag: string | undefined = process.env.NEXT_PUBLIC_WATCHGUARD_SUITE,
): boolean {
  return resolveSingleFlag(envVal, nodeEnv, suiteFlag);
}

export function isSilentSosEnabled(): boolean {
  return isSuiteFeatureEnabled("sos");
}

export function resolveSilentSosServerEnabled(
  publicEnvVal: string | undefined = process.env.NEXT_PUBLIC_WATCHGUARD_SILENT_SOS,
  serverEnvVal: string | undefined = process.env.WATCHGUARD_SILENT_SOS_SERVER_ENABLE,
  nodeEnv: string | undefined = process.env.NODE_ENV,
  suiteFlag: string | undefined = process.env.NEXT_PUBLIC_WATCHGUARD_SUITE,
): boolean {
  return resolveSosServerGate(
    {
      NEXT_PUBLIC_WATCHGUARD_SUITE: suiteFlag,
      NEXT_PUBLIC_WATCHGUARD_SILENT_SOS: publicEnvVal,
      WATCHGUARD_SILENT_SOS_SERVER_ENABLE: serverEnvVal,
    },
    nodeEnv,
  );
}

export function isSilentSosServerEnabled(): boolean {
  return getRuntimeSuiteFlags().sosServerEnabled;
}

export const SOS_SEAT_IDS = ["A1", "A2", "A3", "A4", "B1", "B2", "B3", "B4"] as const;
export type SosSeatId = (typeof SOS_SEAT_IDS)[number];

export const SOS_CATEGORIES = [
  "URGENT_HELP",
  "FEELING_WORSE",
  "MOBILITY",
  "NURSE",
  "COMMUNICATION",
] as const;
export type SosCategoryCode = (typeof SOS_CATEGORIES)[number];

export const SOS_CLOSE_REASONS = [
  "ASSISTANCE_PROVIDED",
  "CORRECTION_REVIEWED",
  "DUPLICATE_REVIEWED",
  "PATIENT_LEFT",
] as const;
export type SosCloseReason = (typeof SOS_CLOSE_REASONS)[number];

export const SOS_CONFIG = {
  facilityId: "watchguard-local-demo",
  facilityLabel: "WatchGuard Local Demo Waiting Room",
  patientCookieName: "wg_sos_patient_sid",
  staffCookieName: "wg_sos_staff_sid",
  tabHandleHeader: "x-sos-tab-handle",
  sendTimeoutMs: 5000,
  staffPollIntervalMs: 1000,
  patientPollIntervalMs: 1200,
  maxPollBackoffMs: 6000,
  maxRequestsRetained: 120,
  maxHistoryPerRequest: 30,
  patientSessionTtlMs: 4 * 60 * 60 * 1000, // 4 hours
  staffSessionTtlMs: 12 * 60 * 60 * 1000, // 12 hours
  rateLimitWindowMs: 60_000,
  rateLimitMaxSubmitsPerSession: 8,
  maxBodyBytes: 4096,
} as const;

/** Minimal public physical seat projection — ZERO patient codes, complaints, or clinical data. */
export const SOS_PUBLIC_SEAT_CATALOG: Record<
  SosSeatId,
  { seatId: SosSeatId; seatLabel: string; zone: "A" | "B"; zoneLabelEn: string; zoneLabelId: string }
> = {
  A1: { seatId: "A1", seatLabel: "Seat A1", zone: "A", zoneLabelEn: "Zone A", zoneLabelId: "Zona A" },
  A2: { seatId: "A2", seatLabel: "Seat A2", zone: "A", zoneLabelEn: "Zone A", zoneLabelId: "Zona A" },
  A3: { seatId: "A3", seatLabel: "Seat A3", zone: "A", zoneLabelEn: "Zone A", zoneLabelId: "Zona A" },
  A4: { seatId: "A4", seatLabel: "Seat A4", zone: "A", zoneLabelEn: "Zone A", zoneLabelId: "Zona A" },
  B1: { seatId: "B1", seatLabel: "Seat B1", zone: "B", zoneLabelEn: "Zone B", zoneLabelId: "Zona B" },
  B2: { seatId: "B2", seatLabel: "Seat B2", zone: "B", zoneLabelEn: "Zone B", zoneLabelId: "Zona B" },
  B3: { seatId: "B3", seatLabel: "Seat B3", zone: "B", zoneLabelEn: "Zone B", zoneLabelId: "Zona B" },
  B4: { seatId: "B4", seatLabel: "Seat B4", zone: "B", zoneLabelEn: "Zone B", zoneLabelId: "Zona B" },
};
