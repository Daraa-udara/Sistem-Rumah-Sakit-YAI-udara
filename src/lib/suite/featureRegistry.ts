/**
 * WatchGuard Hospital — Shared Master Feature Registry (M2)
 *
 * Single source of truth for:
 *  - Master local kill switch: NEXT_PUBLIC_WATCHGUARD_SUITE
 *  - 7 independent feature flags:
 *      F01 NEXT_PUBLIC_WATCHGUARD_REWIND
 *      F02 NEXT_PUBLIC_WATCHGUARD_GUARDIAN_VISION
 *      F03 NEXT_PUBLIC_WATCHGUARD_ORACLE
 *      F04 NEXT_PUBLIC_WATCHGUARD_EMERGENCY_COMMAND
 *      F05 NEXT_PUBLIC_WATCHGUARD_HOSPITAL_SANDBOX
 *      F06 NEXT_PUBLIC_WATCHGUARD_SILENT_SOS
 *      F07 NEXT_PUBLIC_WATCHGUARD_ACADEMY
 *  - Independent server-only SOS gate: WATCHGUARD_SILENT_SOS_SERVER_ENABLE
 *
 * Rules:
 *  1. Static `process.env.NEXT_PUBLIC_*` reads so Next.js/Turbopack inline every flag reliably.
 *  2. Explicit OFF on `NEXT_PUBLIC_WATCHGUARD_SUITE` ("false"|"0"|"off"|"no") overrides ALL 7 child flags.
 *  3. Unsupported/unrecognized flag strings fall back to the environment default (ON in dev, OFF in prod).
 *  4. Public build flags NEVER enable the SOS server backend in production without WATCHGUARD_SILENT_SOS_SERVER_ENABLE.
 *  5. Changing NEXT_PUBLIC_* requires restarting `npm run dev` or rebuilding (`npm run build`).
 */

export type SuiteFeatureKey =
  | "rewind"
  | "guardian"
  | "oracle"
  | "emergency"
  | "sandbox"
  | "sos"
  | "academy";

export const SUITE_FEATURE_KEYS: readonly SuiteFeatureKey[] = [
  "rewind",
  "guardian",
  "oracle",
  "emergency",
  "sandbox",
  "sos",
  "academy",
] as const;

export interface SuiteEnvInput {
  NEXT_PUBLIC_WATCHGUARD_SUITE?: string;
  NEXT_PUBLIC_WATCHGUARD_REWIND?: string;
  NEXT_PUBLIC_WATCHGUARD_GUARDIAN_VISION?: string;
  NEXT_PUBLIC_WATCHGUARD_ORACLE?: string;
  NEXT_PUBLIC_WATCHGUARD_EMERGENCY_COMMAND?: string;
  NEXT_PUBLIC_WATCHGUARD_HOSPITAL_SANDBOX?: string;
  NEXT_PUBLIC_WATCHGUARD_SILENT_SOS?: string;
  NEXT_PUBLIC_WATCHGUARD_ACADEMY?: string;
  WATCHGUARD_SILENT_SOS_SERVER_ENABLE?: string;
}

export interface ResolvedSuiteFlags {
  suiteDisabled: boolean;
  rewind: boolean;
  guardian: boolean;
  oracle: boolean;
  emergency: boolean;
  sandbox: boolean;
  sos: boolean;
  academy: boolean;
  sosServerEnabled: boolean;
}

const EXPLICIT_ON = new Set(["true", "1", "on", "yes"]);
const EXPLICIT_OFF = new Set(["false", "0", "off", "no"]);

export function parseFlagState(raw: string | undefined): "on" | "off" | "unset" {
  if (typeof raw !== "string") return "unset";
  const norm = raw.trim().toLowerCase();
  if (EXPLICIT_ON.has(norm)) return "on";
  if (EXPLICIT_OFF.has(norm)) return "off";
  return "unset";
}

export function resolveSingleFlag(
  rawFlag: string | undefined,
  nodeEnv: string | undefined,
  suiteRaw?: string | undefined,
): boolean {
  if (parseFlagState(suiteRaw) === "off") return false;
  const parsed = parseFlagState(rawFlag);
  if (parsed === "on") return true;
  if (parsed === "off") return false;
  return nodeEnv !== "production";
}

export function resolveSosServerGate(
  env: Pick<
    SuiteEnvInput,
    | "NEXT_PUBLIC_WATCHGUARD_SUITE"
    | "NEXT_PUBLIC_WATCHGUARD_SILENT_SOS"
    | "WATCHGUARD_SILENT_SOS_SERVER_ENABLE"
  >,
  nodeEnv: string | undefined,
): boolean {
  if (parseFlagState(env.NEXT_PUBLIC_WATCHGUARD_SUITE) === "off") return false;
  if (parseFlagState(env.NEXT_PUBLIC_WATCHGUARD_SILENT_SOS) === "off") return false;
  if (nodeEnv === "production") {
    return parseFlagState(env.WATCHGUARD_SILENT_SOS_SERVER_ENABLE) === "on";
  }
  return true;
}

export function resolveSuiteFlags(
  env: SuiteEnvInput,
  nodeEnv: string | undefined = process.env.NODE_ENV,
): ResolvedSuiteFlags {
  const suiteOff = parseFlagState(env.NEXT_PUBLIC_WATCHGUARD_SUITE) === "off";
  if (suiteOff) {
    return {
      suiteDisabled: true,
      rewind: false,
      guardian: false,
      oracle: false,
      emergency: false,
      sandbox: false,
      sos: false,
      academy: false,
      sosServerEnabled: false,
    };
  }
  return {
    suiteDisabled: false,
    rewind: resolveSingleFlag(env.NEXT_PUBLIC_WATCHGUARD_REWIND, nodeEnv),
    guardian: resolveSingleFlag(env.NEXT_PUBLIC_WATCHGUARD_GUARDIAN_VISION, nodeEnv),
    oracle: resolveSingleFlag(env.NEXT_PUBLIC_WATCHGUARD_ORACLE, nodeEnv),
    emergency: resolveSingleFlag(env.NEXT_PUBLIC_WATCHGUARD_EMERGENCY_COMMAND, nodeEnv),
    sandbox: resolveSingleFlag(env.NEXT_PUBLIC_WATCHGUARD_HOSPITAL_SANDBOX, nodeEnv),
    sos: resolveSingleFlag(env.NEXT_PUBLIC_WATCHGUARD_SILENT_SOS, nodeEnv),
    academy: resolveSingleFlag(env.NEXT_PUBLIC_WATCHGUARD_ACADEMY, nodeEnv),
    sosServerEnabled: resolveSosServerGate(env, nodeEnv),
  };
}

/**
 * Optional dev-only runtime harness override (NEVER active in production builds,
 * NEVER affects server-side SOS authorization or enables demo identities).
 * Used strictly for local browser QA across the 16 feature-switch combinations.
 */
function readDevHarnessOverride(): Partial<SuiteEnvInput> | null {
  if (process.env.NODE_ENV === "production") return null;
  if (typeof window === "undefined") return null;
  try {
    const raw = (window as unknown as { __WG_SUITE_ENV_OVERRIDE__?: Partial<SuiteEnvInput> })
      .__WG_SUITE_ENV_OVERRIDE__;
    if (raw && typeof raw === "object") return raw;
    const stored = window.sessionStorage?.getItem("wg_dev_suite_override_v1");
    if (stored) {
      const parsed = JSON.parse(stored) as Partial<SuiteEnvInput>;
      if (parsed && typeof parsed === "object") return parsed;
    }
  } catch {
    /* ignore */
  }
  return null;
}

/**
 * Static environment read so Next.js / Turbopack statically inline every NEXT_PUBLIC_* flag.
 */
export function getRuntimeSuiteFlags(): ResolvedSuiteFlags {
  const staticEnv: SuiteEnvInput = {
    NEXT_PUBLIC_WATCHGUARD_SUITE: process.env.NEXT_PUBLIC_WATCHGUARD_SUITE,
    NEXT_PUBLIC_WATCHGUARD_REWIND: process.env.NEXT_PUBLIC_WATCHGUARD_REWIND,
    NEXT_PUBLIC_WATCHGUARD_GUARDIAN_VISION: process.env.NEXT_PUBLIC_WATCHGUARD_GUARDIAN_VISION,
    NEXT_PUBLIC_WATCHGUARD_ORACLE: process.env.NEXT_PUBLIC_WATCHGUARD_ORACLE,
    NEXT_PUBLIC_WATCHGUARD_EMERGENCY_COMMAND: process.env.NEXT_PUBLIC_WATCHGUARD_EMERGENCY_COMMAND,
    NEXT_PUBLIC_WATCHGUARD_HOSPITAL_SANDBOX: process.env.NEXT_PUBLIC_WATCHGUARD_HOSPITAL_SANDBOX,
    NEXT_PUBLIC_WATCHGUARD_SILENT_SOS: process.env.NEXT_PUBLIC_WATCHGUARD_SILENT_SOS,
    NEXT_PUBLIC_WATCHGUARD_ACADEMY: process.env.NEXT_PUBLIC_WATCHGUARD_ACADEMY,
    WATCHGUARD_SILENT_SOS_SERVER_ENABLE: process.env.WATCHGUARD_SILENT_SOS_SERVER_ENABLE,
  };
  const override = readDevHarnessOverride();
  const merged = override ? { ...staticEnv, ...override } : staticEnv;
  return resolveSuiteFlags(merged, process.env.NODE_ENV);
}

export function isSuiteFeatureEnabled(key: SuiteFeatureKey): boolean {
  return getRuntimeSuiteFlags()[key];
}

export interface SuiteToolsMenuGroup {
  id: "review_monitoring" | "simulation_training" | "staff_utilities";
  label: string;
  items: Array<"rewind" | "guardian" | "oracle" | "sandbox" | "academy" | "sos_qr">;
}

/**
 * Computes the M2 grouped Tools menu layout for any of the 128 flag combinations.
 * Disabled tools are removed; empty groups are omitted completely!
 */
export function computeSuiteToolsMenuLayout(
  flags: Pick<ResolvedSuiteFlags, SuiteFeatureKey>,
): {
  showCommandEntry: boolean;
  showPatientRequestsEntry: boolean;
  showToolsButton: boolean;
  groups: SuiteToolsMenuGroup[];
  visibleFeatureCount: number;
} {
  const reviewItems: Array<"rewind" | "guardian" | "oracle"> = [];
  if (flags.rewind) reviewItems.push("rewind");
  if (flags.guardian) reviewItems.push("guardian");
  if (flags.oracle) reviewItems.push("oracle");

  const simItems: Array<"sandbox" | "academy"> = [];
  if (flags.sandbox) simItems.push("sandbox");
  if (flags.academy) simItems.push("academy");

  const utilItems: Array<"sos_qr"> = [];
  if (flags.sos) utilItems.push("sos_qr");

  const groups: SuiteToolsMenuGroup[] = [];
  if (reviewItems.length > 0) {
    groups.push({ id: "review_monitoring", label: "Review & monitoring", items: reviewItems });
  }
  if (simItems.length > 0) {
    groups.push({ id: "simulation_training", label: "Simulation & training", items: simItems });
  }
  if (utilItems.length > 0) {
    groups.push({ id: "staff_utilities", label: "Patient help codes", items: utilItems });
  }

  const visibleFeatureCount = SUITE_FEATURE_KEYS.reduce((acc, k) => acc + (flags[k] ? 1 : 0), 0);

  return {
    showCommandEntry: flags.emergency,
    showPatientRequestsEntry: flags.sos,
    showToolsButton: groups.length > 0,
    groups,
    visibleFeatureCount,
  };
}
