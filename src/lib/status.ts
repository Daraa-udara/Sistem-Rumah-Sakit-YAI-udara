import type { AlertLevel, SeatState, SeatStatus } from "./types";

export interface StatusVisualMeta {
  status: SeatStatus;
  alertLevel: AlertLevel;
  label: string;
  shortLabel: string;
  hex: string;
  glowRgba: string;
  bgClass: string;
  borderClass: string;
  textClass: string;
  priorityRank: number;
}

export const STATUS_META: Record<SeatStatus, StatusVisualMeta> = {
  CRITICAL_FAINT: {
    status: "CRITICAL_FAINT",
    alertLevel: "RED",
    label: "Code Blue · Faint",
    shortLabel: "CODE BLUE",
    hex: "#E11D48",
    glowRgba: "rgba(225, 29, 72, 0.2)",
    bgClass: "bg-rose-50",
    borderClass: "border-rose-400",
    textClass: "text-rose-700",
    priorityRank: 0,
  },
  PAIN_DISTRESS: {
    status: "PAIN_DISTRESS",
    alertLevel: "ORANGE",
    label: "Acute Pain · Distress",
    shortLabel: "PAIN ALERT",
    hex: "#EA580C",
    glowRgba: "rgba(234, 88, 12, 0.18)",
    bgClass: "bg-orange-50",
    borderClass: "border-orange-300",
    textClass: "text-orange-700",
    priorityRank: 1,
  },
  SLEEPING_WARNING: {
    status: "SLEEPING_WARNING",
    alertLevel: "YELLOW",
    label: "Sleeping Check-In",
    shortLabel: "SLEEPING",
    hex: "#D97706",
    glowRgba: "rgba(217, 119, 6, 0.18)",
    bgClass: "bg-amber-50",
    borderClass: "border-amber-300",
    textClass: "text-amber-800",
    priorityRank: 2,
  },
  DISPATCHED: {
    status: "DISPATCHED",
    alertLevel: "VIOLET",
    label: "Nurse Dispatched",
    shortLabel: "DISPATCHED",
    hex: "#7C3AED",
    glowRgba: "rgba(124, 58, 237, 0.18)",
    bgClass: "bg-violet-50",
    borderClass: "border-violet-300",
    textClass: "text-violet-700",
    priorityRank: 3,
  },
  SAFE: {
    status: "SAFE",
    alertLevel: "GREEN",
    label: "Conscious · Safe",
    shortLabel: "SAFE",
    hex: "#059669",
    glowRgba: "rgba(5, 150, 105, 0.16)",
    bgClass: "bg-emerald-50",
    borderClass: "border-emerald-300",
    textClass: "text-emerald-700",
    priorityRank: 4,
  },
  EMPTY: {
    status: "EMPTY",
    alertLevel: "GREEN",
    label: "Seat Vacant",
    shortLabel: "VACANT",
    hex: "#64748B",
    glowRgba: "rgba(100, 116, 139, 0.12)",
    bgClass: "bg-slate-100",
    borderClass: "border-slate-300",
    textClass: "text-slate-600",
    priorityRank: 5,
  },
};

export function getStatusMeta(status: SeatStatus): StatusVisualMeta {
  return STATUS_META[status] ?? STATUS_META.SAFE;
}

export function alertLevelForStatus(status: SeatStatus): AlertLevel {
  return STATUS_META[status]?.alertLevel ?? "GREEN";
}

export function isAlertStatus(status: SeatStatus): boolean {
  return (
    status === "CRITICAL_FAINT" ||
    status === "PAIN_DISTRESS" ||
    status === "SLEEPING_WARNING"
  );
}

export function sortSeatsByUrgency(seats: SeatState[]): SeatState[] {
  return [...seats].sort((a, b) => {
    const rankDiff =
      STATUS_META[a.status].priorityRank - STATUS_META[b.status].priorityRank;
    if (rankDiff !== 0) return rankDiff;
    return (a.alertStartedAt ?? a.statusSince) - (b.alertStartedAt ?? b.statusSince);
  });
}
