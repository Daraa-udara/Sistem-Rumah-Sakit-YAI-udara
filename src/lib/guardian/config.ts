/**
 * WatchGuard Guardian Vision (Feature 02) — Feature Switch & Centralized Settings.
 *
 * Feature flag: NEXT_PUBLIC_WATCHGUARD_GUARDIAN_VISION
 * - Explicit ON:  "true" | "1" | "on" | "yes"
 * - Explicit OFF: "false" | "0" | "off" | "no"
 * - Unset: ON in local development (NODE_ENV !== "production"),
 *          OFF by default in production builds.
 *
 * All timing thresholds below are prototype UI defaults for observation health
 * and carry no clinical diagnostic meaning.
 */

export const GUARDIAN_CONFIG = {
  /** Startup delay before warning that no first frame has arrived (ms). */
  startupDelayMs: 5_000,
  /** Advancing-frame gap before flagging "Frames stalled" (ms). */
  frameStallMs: 2_000,
  /** Expected detector gap before flagging "Analysis delayed" (ms). */
  analysisDelayMs: 2_000,
  /** Sustained missing face or shoulders before "Tracking limited" (ms). */
  trackingLimitedMs: 1_000,
  /** Sustained missing face AND shoulders before "Tracking lost" (ms). */
  trackingLostMs: 3_000,
  /** Sustained fresh low-light samples before activating Low light warning (ms). */
  lowLightSustainMs: 2_000,
  /** Sustained fresh normal-light samples before clearing Low light warning (ms). */
  lowLightClearMs: 2_000,
  /** Continuous usable face+shoulder evidence required to exit Recovering -> Tracking (ms). */
  recoverySustainMs: 2_000,
  /** Freshness limit for face & pose detector results (ms). */
  detectorFreshnessMs: 500,
  /** Freshness limit for genuine luminance samples (ms). */
  luminanceFreshnessMs: 1_500,
  /** Existing WatchGuard low-light percentage threshold (matches CLINICAL_THRESHOLDS.LOW_LIGHT_PCT). */
  lowLightPctThreshold: 30,
  /** Maximum time Recheck waits for fresh evidence before reporting timeout (ms). */
  recheckTimeoutMs: 4_000,
  /** Interval bucket size for Tracking availability & 30s signal strip (ms). */
  bucketMs: 500,
  /** Rolling completed eligible buckets for 10s Tracking availability (20 * 500ms = 10s). */
  availabilityBucketCount: 20,
  /** Minimum completed eligible buckets required before showing a percentage. */
  minAvailabilityBuckets: 4,
  /** Rolling buckets retained for the 30-second signal strip (60 * 500ms = 30s). */
  signalStripBucketCount: 60,
  /** Maximum session transition entries retained in memory. */
  maxTransitions: 50,
} as const;

export type GuardianConfig = typeof GUARDIAN_CONFIG;

import { isSuiteFeatureEnabled, resolveSingleFlag } from "@/lib/suite/featureRegistry";

export function resolveGuardianEnabled(
  rawFlag: string | undefined,
  nodeEnv: string | undefined,
  suiteFlag?: string | undefined,
): boolean {
  return resolveSingleFlag(rawFlag, nodeEnv, suiteFlag);
}

/**
 * Evaluates whether Guardian Vision is enabled in the current runtime.
 * Next.js inlines NEXT_PUBLIC_* environment variables at dev-start / build time.
 */
export function isGuardianVisionEnabled(): boolean {
  return isSuiteFeatureEnabled("guardian");
}
