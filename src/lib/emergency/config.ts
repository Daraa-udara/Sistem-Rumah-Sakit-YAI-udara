/**
 * Independent feature switch & typed configuration for
 * Feature #04 — Emergency Command Mode.
 *
 * Explicit env override:
 *   NEXT_PUBLIC_WATCHGUARD_EMERGENCY_COMMAND=true|1|on   -> force ON
 *   NEXT_PUBLIC_WATCHGUARD_EMERGENCY_COMMAND=false|0|off -> force OFF
 *
 * Safe defaults when unset:
 *   - ON in local development (NODE_ENV !== "production")
 *   - OFF in production builds
 *
 * Note: Because Next.js inlines NEXT_PUBLIC_* at build/startup time, changing
 * this variable requires restarting `npm run dev` or rebuilding (`npm run build`).
 */
import { isSuiteFeatureEnabled, resolveSingleFlag } from "@/lib/suite/featureRegistry";

export function resolveEmergencyCommandEnabled(
  envVal: string | undefined = process.env.NEXT_PUBLIC_WATCHGUARD_EMERGENCY_COMMAND,
  nodeEnv: string | undefined = process.env.NODE_ENV,
  suiteFlag: string | undefined = process.env.NEXT_PUBLIC_WATCHGUARD_SUITE,
): boolean {
  return resolveSingleFlag(envVal, nodeEnv, suiteFlag);
}

export function isEmergencyCommandEnabled(): boolean {
  return isSuiteFeatureEnabled("emergency");
}

export const EMERGENCY_CONFIG = {
  /** Bounded recent closed episodes retained in client memory. */
  maxRecentClosedEpisodes: 20,
  /** One-shot 3D camera transition duration (ms) when reduced motion is off. */
  cameraTransitionMs: 450,
  /** Visible elapsed timer refresh interval (10 Hz = 100ms for tenths when supported). */
  timerRefreshMs: 100,
  /** Maximum time to wait for local store dispatch confirmation before showing unconfirmed. */
  dispatchConfirmTimeoutMs: 2500,
} as const;

export const EMERGENCY_SEAT_IDS = ["A1", "A2", "A3", "A4", "B1", "B2", "B3", "B4"] as const;
export type EmergencySeatId = (typeof EMERGENCY_SEAT_IDS)[number];
