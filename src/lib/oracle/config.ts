/**
 * Independent feature switch & typed prototype configuration for
 * Feature #03 — WatchGuard Oracle (Patient Trend Intelligence).
 *
 * Explicit env override:
 *   NEXT_PUBLIC_WATCHGUARD_ORACLE=true|1|on   -> force ON
 *   NEXT_PUBLIC_WATCHGUARD_ORACLE=false|0|off -> force OFF
 *
 * Safe defaults when unset:
 *   - ON in local development (NODE_ENV !== "production")
 *   - OFF in production builds
 *
 * Note: Because Next.js inlines NEXT_PUBLIC_* at build/startup time, changing
 * this variable requires restarting `npm run dev` or rebuilding (`npm run build`).
 */
import { isSuiteFeatureEnabled, resolveSingleFlag } from "@/lib/suite/featureRegistry";

export function resolveOracleEnabled(
  envVal: string | undefined = process.env.NEXT_PUBLIC_WATCHGUARD_ORACLE,
  nodeEnv: string | undefined = process.env.NODE_ENV,
  suiteFlag: string | undefined = process.env.NEXT_PUBLIC_WATCHGUARD_SUITE,
): boolean {
  return resolveSingleFlag(envVal, nodeEnv, suiteFlag);
}

export function isOracleEnabled(): boolean {
  return isSuiteFeatureEnabled("oracle");
}

/**
 * Typed prototype display & aggregation rules for WatchGuard Oracle.
 * Governs experimental trend visualization ONLY — never alters clinical alert thresholds.
 */
export const ORACLE_CONFIG = {
  /** Half-open aggregation quarter length: [start, start + 250ms). */
  quarterMs: 250,
  /** Quarters per 1-second bin; all 4 valid quarters required for a complete second. */
  quartersPerSecond: 4,
  /** Bounded rolling ring buffer horizon per active binding (10 minutes = 600 completed seconds). */
  ringSeconds: 600,
  /** Reference & latest comparison window duration in seconds. */
  windowSeconds: 60,
  /** Minimum complete valid seconds required in a 60s window to compute reference or comparison. */
  minValidSecondsPerWindow: 45,
  /** Minimum adjacent non-overlapping eligible 60s windows for a sustained directional label. */
  sustainedTrendWindows: 3,
  /** Minimum total 3-minute change (m3 - m1) to qualify as Rising/Falling across 3 minutes. */
  sustainedFacialMinDeltaPts: 4,
  sustainedRollMinDeltaDeg: 4,
  /** Consecutive valid positive 250ms quarters required to confirm one gesture episode (0.5 s). */
  gestureConfirmQuarters: 2,
  /** Consecutive valid negative 250ms quarters required to rearm for a new gesture episode (1.0 s). */
  gestureRearmQuarters: 4,
  /** Independent watchdog timeout without usable input before marking channel interrupted. */
  interruptionTimeoutMs: 2000,
  /** Continuous interruption length (> 60s) that starts a fresh session reference upon resume. */
  referenceResetGapMs: 60_000,
  /** Fresh luminance threshold below which an interval is flagged low-light and excluded from comparisons. */
  lowLightPctThreshold: 30,
  /** Freshness timeout for luminance readings (ms). */
  luminanceFreshnessMs: 2500,
  /** Maximum retained scenario/alert markers per session. */
  maxMarkers: 80,
  /** Maximum retained gesture episodes per session. */
  maxEpisodes: 120,
} as const;

export type OracleConfig = typeof ORACLE_CONFIG;

export const ORACLE_SEAT_IDS = ["A1", "A2", "A3", "A4", "B1", "B2", "B3", "B4"] as const;
export type OracleSeatId = (typeof ORACLE_SEAT_IDS)[number];
