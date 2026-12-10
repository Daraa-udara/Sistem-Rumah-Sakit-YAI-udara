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
    hex: "#FF0055",
    glowRgba: "rgba(255, 0, 85, 0.45)",
    bgClass: "bg-[#FF0055]/15",
    borderClass: "border-[#FF0055]/80",
    textClass: "text-[#FF4D88]",
    priorityRank: 0,
  },
  PAIN_DISTRESS: {
    status: "PAIN_DISTRESS",
    alertLevel: "ORANGE",
    label: "Acute Pain · Distress",
    shortLabel: "PAIN ALERT",
    hex: "#FF5E00",
    glowRgba: "rgba(255, 94, 0, 0.4)",
    bgClass: "bg-[#FF5E00]/15",
    borderClass: "border-[#FF5E00]/75",
    textClass: "text-[#FF8533]",
    priorityRank: 1,
  },
  SLEEPING_WARNING: {
    status: "SLEEPING_WARNING",
    alertLevel: "YELLOW",
    label: "Sleeping Check-In",
    shortLabel: "SLEEPING",
    hex: "#FFB800",
    glowRgba: "rgba(255, 184, 0, 0.36)",
    bgClass: "bg-[#FFB800]/14",
    borderClass: "border-[#FFB800]/70",
    textClass: "text-[#FFD147]",
    priorityRank: 2,
  },
  DISPATCHED: {
    status: "DISPATCHED",
    alertLevel: "VIOLET",
    label: "Nurse Dispatched",
    shortLabel: "DISPATCHED",
    hex: "#B537F2",
    glowRgba: "rgba(181, 55, 242, 0.42)",
    bgClass: "bg-[#B537F2]/16",
    borderClass: "border-[#B537F2]/75",
    textClass: "text-[#D48BFF]",
    priorityRank: 3,
  },
  SAFE: {
    status: "SAFE",
    alertLevel: "GREEN",
    label: "Conscious · Safe",
    shortLabel: "SAFE",
    hex: "#00FF9D",
    glowRgba: "rgba(0, 255, 157, 0.32)",
    bgClass: "bg-[#00FF9D]/10",
    borderClass: "border-[#00FF9D]/45",
    textClass: "text-[#00FF9D]",
    priorityRank: 4,
  },
  EMPTY: {
    status: "EMPTY",
    alertLevel: "GREEN",
    label: "Seat Vacant",
    shortLabel: "VACANT",
    hex: "#00F0FF",
    glowRgba: "rgba(0, 240, 255, 0.2)",
    bgClass: "bg-[#00F0FF]/8",
    borderClass: "border-cyan-400/25",
    textClass: "text-cyan-300/80",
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
