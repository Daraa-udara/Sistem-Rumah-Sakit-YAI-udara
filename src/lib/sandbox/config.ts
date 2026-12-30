/**
 * Independent feature switch & bounded configuration for
 * Feature #05 — WatchGuard Hospital Sandbox (What-If Simulation).
 *
 * Explicit env override:
 *   NEXT_PUBLIC_WATCHGUARD_HOSPITAL_SANDBOX=true|1|on   -> force ON
 *   NEXT_PUBLIC_WATCHGUARD_HOSPITAL_SANDBOX=false|0|off -> force OFF
 *
 * Safe defaults when unset:
 *   - ON in local development (NODE_ENV !== "production")
 *   - OFF in production builds
 *
 * Note: Changing NEXT_PUBLIC_* requires restarting `npm run dev` or rebuilding (`npm run build`).
 */
import { isSuiteFeatureEnabled, resolveSingleFlag } from "@/lib/suite/featureRegistry";

export function resolveHospitalSandboxEnabled(
  envVal: string | undefined = process.env.NEXT_PUBLIC_WATCHGUARD_HOSPITAL_SANDBOX,
  nodeEnv: string | undefined = process.env.NODE_ENV,
  suiteFlag: string | undefined = process.env.NEXT_PUBLIC_WATCHGUARD_SUITE,
): boolean {
  return resolveSingleFlag(envVal, nodeEnv, suiteFlag);
}

export function isHospitalSandboxEnabled(): boolean {
  return isSuiteFeatureEnabled("sandbox");
}

export const SANDBOX_CONFIG = {
  modelVersion: "sandbox-des-v1",
  maxPlans: 3,
  maxParticipants: 60,
  minHorizonSec: 120,
  maxHorizonSec: 3600,
  defaultHorizonSec: 1800,
  maxHistoryRuns: 5,
  minNurses: 1,
  maxNurses: 6,
  minDoctorBays: 1,
  maxDoctorBays: 4,
  defaultOnSceneSec: {
    code_blue: 45,
    pain: 35,
    sleep: 20,
  },
  defaultBayServiceSec: 60,
  defaultTravelSpeedUnitsPerSec: 2,
  defaultCodeBlueTargetSec: 30,
  playbackSpeeds: [1, 5, 15, 30] as const,
} as const;

export const SANDBOX_SEAT_ORDER = ["A1", "A2", "A3", "A4", "B1", "B2", "B3", "B4"] as const;
export type SandboxSeatId = (typeof SANDBOX_SEAT_ORDER)[number];
export type SandboxCameraId = "V1" | "V2" | "V3" | "V4";
export type SandboxPlanId = "A" | "B" | "C";
