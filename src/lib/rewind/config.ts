/**
 * WatchGuard Rewind — Feature Switch & Single-Place Retention Configuration.
 *
 * Feature flag: NEXT_PUBLIC_WATCHGUARD_REWIND
 * - Explicit ON:  "true" | "1" | "on" | "yes"
 * - Explicit OFF: "false" | "0" | "off" | "no"
 * - Unset: enabled in local development (NODE_ENV !== "production"),
 *          disabled by default in production builds.
 */

export const REWIND_CONFIG = {
  /** Target rolling pre-roll window before the alert trigger (ms). */
  preRollMs: 30_000,
  /** Target post-roll follow-up capture window after the alert trigger (ms). */
  postRollMs: 10_000,
  /** Maximum retained recent incidents per dashboard session. */
  maxIncidents: 12,
  /** Maximum concurrent collecting follow-up clips (one per seat). */
  maxActiveRecordings: 8,
  /** Hard cap on rolling pre-roll samples per active seat buffer. */
  maxBufferPointsPerSeat: 450,
  /** Hard cap on retained samples per incident clip. */
  maxClipPoints: 500,
  /** Target minimum interval between continuous pose samples (10 Hz). */
  targetSampleIntervalMs: 100,
  /** Gap above which telemetry is treated as "No reliable observation" (ms). */
  staleGapThresholdMs: 2_500,
  /** Maximum span across which continuous values may be linearly interpolated (ms). */
  interpolationMaxGapMs: 2_500,
  /** Backward or abrupt forward clock jump that forces a clean segment break (ms). */
  discontinuityJumpMs: 12_000,
  /** Minimum monotonic interval between duplicate alert suppression checks (ms). */
  dedupWindowMs: 1_500,
} as const;

export type RewindConfig = typeof REWIND_CONFIG;

import { isSuiteFeatureEnabled, resolveSingleFlag } from "@/lib/suite/featureRegistry";

export function resolveRewindEnabled(
  rawFlag: string | undefined,
  nodeEnv: string | undefined,
  suiteFlag?: string | undefined,
): boolean {
  return resolveSingleFlag(rawFlag, nodeEnv, suiteFlag);
}

/**
 * Evaluates whether WatchGuard Rewind is enabled in the current runtime.
 * Note: Next.js inlines NEXT_PUBLIC_* environment variables at build/dev-start time.
 */
export function isRewindEnabled(): boolean {
  return isSuiteFeatureEnabled("rewind");
}
