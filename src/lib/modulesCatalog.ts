import { isRewindEnabled } from "@/lib/rewind/config";
import { isGuardianVisionEnabled } from "@/lib/guardian/config";
import { isOracleEnabled } from "@/lib/oracle/config";
import { isEmergencyCommandEnabled } from "@/lib/emergency/config";
import { isHospitalSandboxEnabled } from "@/lib/sandbox/config";
import { isSilentSosEnabled } from "@/lib/sos/config";
import { isAcademyEnabled } from "@/lib/academy/config";

export type WatchGuardModuleId =
  | "rewind"
  | "guardian"
  | "oracle"
  | "emergency"
  | "sandbox"
  | "sos"
  | "academy";

export interface WatchGuardModuleSpec {
  id: WatchGuardModuleId;
  href: string;
  name: string;
  shortName: string;
  category: string;
  accent: "sky" | "teal" | "violet" | "rose" | "indigo";
  summary: string;
  whyItMatters: string;
  quickStart: string;
  demoTag: string;
  isEnabled: () => boolean;
}

export const WATCHGUARD_MODULES: readonly WatchGuardModuleSpec[] = [
  {
    id: "rewind",
    href: "/rewind",
    name: "WatchGuard Rewind",
    shortName: "Rewind",
    category: "Incident Replay",
    accent: "sky",
    summary:
      "Scrub through the 30 seconds before and 10 seconds after a patient alert using anonymous 3D posture data — zero raw video stored.",
    whyItMatters:
      "Lets triage nurses verify whether a patient gradually slumped, fainted suddenly, or briefly dropped their head without invading patient privacy.",
    quickStart:
      "Click any recorded alert or load a synthetic incident example, then drag the timeline scrubber across the 0 s trigger point.",
    demoTag: "30-second privacy-safe incident replay",
    isEnabled: () => isRewindEnabled(),
  },
  {
    id: "guardian",
    href: "/guardian",
    name: "Guardian Vision",
    shortName: "Guardian Vision",
    category: "Camera Coverage & Blind Spots",
    accent: "teal",
    summary:
      "Audits camera health, low-light degradation, stalled video streams, and physical blind spots across all 8 waiting room seats.",
    whyItMatters:
      "An AI monitor is only reliable when its cameras can actually see each seat. Guardian Vision flags obstructed views and recommends better camera angles in 2D and 3D.",
    quickStart:
      "Switch to the Coverage Planner or run the live Signal Health Demo to see blind-spot detection on Seat A4 and one-click camera angle optimization.",
    demoTag: "Seat A4 blind-spot & camera angle audit",
    isEnabled: () => isGuardianVisionEnabled(),
  },
  {
    id: "oracle",
    href: "/oracle",
    name: "WatchGuard Oracle",
    shortName: "Oracle",
    category: "Patient Trend Intelligence",
    accent: "violet",
    summary:
      "Tracks each seated patient against their own personal baseline over 10 minutes to spot slow eye-closure drift, head droop, or rising discomfort.",
    whyItMatters:
      "Helps staff notice gradual deterioration before an acute Code Blue occurs, while clearly flagging tracking gaps so missing data is never misread.",
    quickStart:
      "Launch the 10-minute Seat A3 vs. Seat B1 example to watch synchronized biometric trend graphs and inspect how tracking gaps are handled transparently.",
    demoTag: "10-minute Seat A3 deterioration vs. B1",
    isEnabled: () => isOracleEnabled(),
  },
  {
    id: "emergency",
    href: "/emergency",
    name: "Emergency Command Mode",
    shortName: "Emergency Command",
    category: "Critical Code Blue Response",
    accent: "rose",
    summary:
      "A focused crisis workspace with automatic 3D camera lock, independent response timers, walkable nurse routing, and safe multi-emergency dispatch.",
    whyItMatters:
      "Eliminates dashboard clutter when seconds count and prevents duplicate or misrouted nurse dispatches when two emergencies happen at the same time.",
    quickStart:
      "Click 'Try two emergencies' to run the simultaneous Seat A4 + Seat B2 scenario, inspect nurse routes, and confirm deliberate human dispatch.",
    demoTag: "Simultaneous A4 + B2 Code Blue response",
    isEnabled: () => isEmergencyCommandEnabled(),
  },
  {
    id: "sandbox",
    href: "/sandbox",
    name: "Hospital Sandbox",
    shortName: "Hospital Sandbox",
    category: "What-If Staffing & Layout Simulator",
    accent: "indigo",
    summary:
      "Compare 2 or 3 hospital staffing, doctor-bay, camera-outage, and room-layout plans side by side on the exact same patient rush — isolated from the live ward.",
    whyItMatters:
      "Reveals hidden downstream bottlenecks (like adding a nurse speeding up arrival while shifting wait time to a single doctor bay) using deterministic math.",
    quickStart:
      "Click 'Try the 30-patient rush' to watch Plan A (2 nurses) vs. Plan B (3 nurses) at 01:03, then add Plan C (2 doctor bays) or rearrange seats in 3D.",
    demoTag: "30-patient rush · 3-plan comparison",
    isEnabled: () => isHospitalSandboxEnabled(),
  },
  {
    id: "sos",
    href: "/sos",
    name: "Silent SOS",
    shortName: "Silent SOS",
    category: "Patient Emergency Button & QR Codes",
    accent: "teal",
    summary:
      "Lets patients who cannot comfortably speak or stand scan their chair QR code, request help in English or Bahasa Indonesia, and see real staff acknowledgements.",
    whyItMatters:
      "Provides discreet, registration-free two-way assistance requests across the patient phone, front desk dashboard, and mobile nurse station without modifying clinical alerts.",
    quickStart:
      "Open Try Silent SOS to test Seat B3's bilingual phone screen side-by-side with the live Frontdesk queue, or open Patient Help Codes to preview and print all 8 A4 seat QR cards.",
    demoTag: "Seat B3 phone + live two-way acknowledgement",
    isEnabled: () => isSilentSosEnabled(),
  },
  {
    id: "academy",
    href: "/academy",
    name: "WatchGuard Academy",
    shortName: "Academy",
    category: "Emergency Training Mode",
    accent: "indigo",
    summary:
      "Practice emergency triage with two nurses across eight seats, review your decision timeline, and retry key turning points — completely isolated from real ward monitoring.",
    whyItMatters:
      "Shows how sending both nurses to routine checks leaves zero free capacity when a sudden Code Blue strikes, using transparent math and side-by-side attempt comparisons.",
    quickStart:
      "Click 'Watch a sample review' on Eight seats, two nurses to see why Seat A4 waited 16 s, then click 'View example retry' or 'Retry from 00:14' to test a different choice.",
    demoTag: "Eight seats, two nurses · Replay & retry",
    isEnabled: () => isAcademyEnabled(),
  },
];

export function getEnabledWatchGuardModules(): WatchGuardModuleSpec[] {
  return WATCHGUARD_MODULES.filter((m) => m.isEnabled());
}

export function getWatchGuardModuleById(id: WatchGuardModuleId): WatchGuardModuleSpec {
  return WATCHGUARD_MODULES.find((m) => m.id === id)!;
}
