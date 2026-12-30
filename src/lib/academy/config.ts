/**
 * Independent feature switch & bounded configuration for
 * Feature #07 — WatchGuard Academy (Emergency Training Mode).
 *
 * Explicit env override:
 *   NEXT_PUBLIC_WATCHGUARD_ACADEMY=true|1|on   -> force ON
 *   NEXT_PUBLIC_WATCHGUARD_ACADEMY=false|0|off -> force OFF
 *
 * Safe defaults when unset:
 *   - ON in local development (NODE_ENV !== "production")
 *   - OFF in production builds
 *
 * Note: Changing NEXT_PUBLIC_* requires restarting `npm run dev` or running `npm run build`.
 */

import { isSuiteFeatureEnabled, resolveSingleFlag } from "@/lib/suite/featureRegistry";

export function resolveAcademyEnabled(
  envVal: string | undefined = process.env.NEXT_PUBLIC_WATCHGUARD_ACADEMY,
  nodeEnv: string | undefined = process.env.NODE_ENV,
  suiteFlag: string | undefined = process.env.NEXT_PUBLIC_WATCHGUARD_SUITE,
): boolean {
  return resolveSingleFlag(envVal, nodeEnv, suiteFlag);
}

export function isAcademyEnabled(): boolean {
  return isSuiteFeatureEnabled("academy");
}

export const ACADEMY_SEAT_IDS = ["A1", "A2", "A3", "A4", "B1", "B2", "B3", "B4"] as const;
export type AcademySeatId = (typeof ACADEMY_SEAT_IDS)[number];

export const ACADEMY_CONFIG = {
  engineVersion: "academy-des-v1",
  travelSpeedUnitsPerSec: 2,
  /** Fictional exercise on-scene durations (ms). Not medical timing claims. */
  taskDurationMs: {
    review_only_extra: 14_000,
    discomfort: 16_000,
    code_blue: 18_000,
  },
  speedBonusWindowMs: 10_000,
  extraAssignmentPenalty: 10,
  extraAssignmentPenaltyCap: 20,
  maxSessionHistory: 5,
  countdownSec: 3,
  guidedSpeeds: [0.5, 1] as const,
  replaySpeeds: [0.5, 1, 2, 4] as const,
} as const;
