import type {
  BayROI,
  SeatStatus,
  SimScene,
  SimStats,
  SurgeAssumptions,
  SurgePreset,
  WardZone,
} from "./types";

/**
 * Parallel A/B Hospital Waiting Room Simulator (`WardSimWorld`).
 * Runs two identical clinical streams side-by-side:
 *  - With AegisMed AI (instant alert + severity-first triage: Code Blue -> Pain -> Sleeping)
 *  - Manual Observation (delayed visual check + walk-by discovery)
 */

export const SURGE_MS = 30 * 60_000; // 30-minute simulated clinic wave
export const SIM_SPEEDS = [5, 15, 30] as const;
export const DEFAULT_SIM_SPEED = 15;

export const SURGE_PRESETS: Record<SurgePreset, SurgeAssumptions> = {
  outpatient: {
    preset: "outpatient",
    nurses: 3,
    doctors: 2,
    manualNoticeSec: 150,
    aiNoticeSec: 3,
    codeBlueSlaSec: 30,
  },
  er_surge: {
    preset: "er_surge",
    nurses: 2,
    doctors: 2,
    manualNoticeSec: 210,
    aiNoticeSec: 2,
    codeBlueSlaSec: 25,
  },
  night_shift: {
    preset: "night_shift",
    nurses: 2,
    doctors: 1,
    manualNoticeSec: 260,
    aiNoticeSec: 3,
    codeBlueSlaSec: 30,
  },
};

export const SURGE_PRESET_LABEL: Record<SurgePreset, string> = {
  outpatient: "Outpatient Peak",
  er_surge: "ER Waiting Surge",
  night_shift: "Night Shift Low-Staff",
};

export function speedHint(speed: number): string {
  return `${speed}× simulated clinic clock (1 real sec = ${speed} sim sec)`;
}

export function surgePhaseLabel(preset: SurgePreset, progress: number): string {
  if (progress >= 1) return "Wave Complete";
  if (progress < 0.25) return preset === "er_surge" ? "Triage Intake Rising" : "Morning Intake";
  if (progress < 0.72) return preset === "night_shift" ? "Low-Light Quiet Risk" : "Peak Waiting Density";
  return "Stabilization Phase";
}

export interface SeatLayoutSlot {
  id: string;
  label: string;
  zone: WardZone;
  zoneLabel: string;
  roi: BayROI;
  patientCode: string;
  chiefComplaint: string;
}

export const WAITING_SEAT_LAYOUT: SeatLayoutSlot[] = [
  { id: "A1", label: "Seat A1", zone: "A", zoneLabel: "Cardiology Priority", roi: { x: 0.05, y: 0.14, w: 0.19, h: 0.34 }, patientCode: "PT-401", chiefComplaint: "Mild chest tightness" },
  { id: "A2", label: "Seat A2", zone: "A", zoneLabel: "Cardiology Priority", roi: { x: 0.27, y: 0.14, w: 0.19, h: 0.34 }, patientCode: "PT-402", chiefComplaint: "Post-triage fatigue" },
  { id: "A3", label: "Seat A3", zone: "A", zoneLabel: "Cardiology Priority", roi: { x: 0.05, y: 0.56, w: 0.19, h: 0.34 }, patientCode: "PT-403", chiefComplaint: "Acute abdominal pain" },
  { id: "A4", label: "Seat A4", zone: "A", zoneLabel: "Cardiology Priority", roi: { x: 0.27, y: 0.56, w: 0.19, h: 0.34 }, patientCode: "PT-404", chiefComplaint: "Dizziness / syncope risk" },
  { id: "B1", label: "Seat B1", zone: "B", zoneLabel: "General Observation", roi: { x: 0.54, y: 0.14, w: 0.19, h: 0.34 }, patientCode: "PT-405", chiefComplaint: "Routine follow-up" },
  { id: "B2", label: "Seat B2", zone: "B", zoneLabel: "General Observation", roi: { x: 0.76, y: 0.14, w: 0.19, h: 0.34 }, patientCode: "PT-406", chiefComplaint: "Migraine / photophobia" },
  { id: "B3", label: "Seat B3", zone: "B", zoneLabel: "General Observation", roi: { x: 0.54, y: 0.56, w: 0.19, h: 0.34 }, patientCode: "PT-407", chiefComplaint: "Orthopedic check-in" },
  { id: "B4", label: "Seat B4", zone: "B", zoneLabel: "General Observation", roi: { x: 0.76, y: 0.56, w: 0.19, h: 0.34 }, patientCode: "PT-408", chiefComplaint: "Post-lab observation" },
];

export function emptySimStats(): SimStats {
  return {
    simMs: 0,
    codeBluesCaught: 0,
    painCaught: 0,
    sleepChecked: 0,
    escalationsMissed: 0,
    slaMet: 0,
    slaTotal: 0,
    avgResponseSec: 0,
    nursesBusy: 0,
    nursesTotal: 3,
    doctorBayOccupied: 0,
    surgeProgress: 0,
  };
}

interface InternalSeat {
  id: string;
  status: SeatStatus;
  alertAtMs: number | null;
  noticeReadyAtMs: number | null;
  assignedNurse: number | null;
  resolveAtMs: number | null;
}

interface InternalNurse {
  job: { kind: "code_blue" | "pain" | "sleep" | "escort"; seatId: string } | null;
  busyUntilMs: number;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class WardSimWorld {
  readonly aiAssisted: boolean;
  t = 0;
  running = false;
  assumptions: SurgeAssumptions;
  seats: InternalSeat[];
  nurses: InternalNurse[];
  doctorBaySeats: string[] = [];
  stats: SimStats;
  private rng: () => number;
  private nextEventAtMs = 45_000;
  private totalRespSec = 0;
  private totalRespCount = 0;

  constructor(opts: { aiAssisted: boolean; seed: number; assumptions: SurgeAssumptions }) {
    this.aiAssisted = opts.aiAssisted;
    this.assumptions = { ...opts.assumptions };
    this.rng = mulberry32(opts.seed);
    this.seats = WAITING_SEAT_LAYOUT.map((s) => ({
      id: s.id,
      status: "SAFE",
      alertAtMs: null,
      noticeReadyAtMs: null,
      assignedNurse: null,
      resolveAtMs: null,
    }));
    this.nurses = Array.from({ length: opts.assumptions.nurses }, () => ({
      job: null,
      busyUntilMs: 0,
    }));
    this.stats = { ...emptySimStats(), nursesTotal: opts.assumptions.nurses };
  }

  seedFromStatuses(map: Record<string, SeatStatus>) {
    for (const seat of this.seats) {
      const st = map[seat.id] ?? "SAFE";
      seat.status = st;
      seat.alertAtMs = st === "CRITICAL_FAINT" || st === "PAIN_DISTRESS" || st === "SLEEPING_WARNING" ? this.t : null;
      seat.noticeReadyAtMs =
        seat.alertAtMs !== null
          ? this.t + (this.aiAssisted ? this.assumptions.aiNoticeSec : this.assumptions.manualNoticeSec) * 1000
          : null;
      seat.assignedNurse = null;
      seat.resolveAtMs = null;
    }
  }

  setAssumptions(next: SurgeAssumptions) {
    this.assumptions = { ...next };
    while (this.nurses.length < next.nurses) {
      this.nurses.push({ job: null, busyUntilMs: 0 });
    }
    if (this.nurses.length > next.nurses) {
      this.nurses = this.nurses.slice(0, next.nurses);
    }
    this.stats.nursesTotal = this.nurses.length;
  }

  setRunning(on: boolean) {
    this.running = on;
  }

  injectEvent(seatId: string, status: SeatStatus) {
    const s = this.seats.find((x) => x.id === seatId);
    if (!s) return;
    s.status = status;
    if (status === "CRITICAL_FAINT" || status === "PAIN_DISTRESS" || status === "SLEEPING_WARNING") {
      s.alertAtMs = this.t;
      const delaySec = this.aiAssisted
        ? this.assumptions.aiNoticeSec
        : this.assumptions.manualNoticeSec * (0.65 + this.rng() * 0.7);
      s.noticeReadyAtMs = this.t + delaySec * 1000;
      s.assignedNurse = null;
      s.resolveAtMs = null;
    } else {
      s.alertAtMs = null;
      s.noticeReadyAtMs = null;
      s.assignedNurse = null;
      s.resolveAtMs = null;
    }
  }

  step(dtMs: number) {
    if (!this.running || dtMs <= 0) return;
    this.t += dtMs;

    // 1. Spawn deterministic clinical events identically across both A/B worlds
    if (this.t >= this.nextEventAtMs && this.t < SURGE_MS) {
      const safeSeats = this.seats.filter((s) => s.status === "SAFE");
      if (safeSeats.length > 0) {
        const picked = safeSeats[Math.floor(this.rng() * safeSeats.length)];
        const roll = this.rng();
        const nextStatus: SeatStatus =
          roll < 0.28 ? "CRITICAL_FAINT" : roll < 0.62 ? "PAIN_DISTRESS" : "SLEEPING_WARNING";
        this.injectEvent(picked.id, nextStatus);
      }
      const waveInterval = this.assumptions.preset === "er_surge" ? 55_000 : 80_000;
      this.nextEventAtMs = this.t + waveInterval * (0.65 + this.rng() * 0.7);
    }

    // 2. Complete nurse tasks that finished
    for (let i = 0; i < this.nurses.length; i += 1) {
      const nurse = this.nurses[i];
      if (nurse.job && this.t >= nurse.busyUntilMs) {
        const seat = this.seats.find((s) => s.id === nurse.job!.seatId);
        if (seat) {
          seat.status = "SAFE";
          seat.alertAtMs = null;
          seat.noticeReadyAtMs = null;
          seat.assignedNurse = null;
          seat.resolveAtMs = null;
        }
        this.doctorBaySeats = this.doctorBaySeats.filter((id) => id !== nurse.job!.seatId);
        nurse.job = null;
      }
    }

    // 3. Dispatch idle nurses to noticed alerts
    const candidates = this.seats.filter(
      (s) =>
        (s.status === "CRITICAL_FAINT" ||
          s.status === "PAIN_DISTRESS" ||
          s.status === "SLEEPING_WARNING") &&
        s.assignedNurse === null &&
        s.noticeReadyAtMs !== null &&
        this.t >= s.noticeReadyAtMs,
    );

    if (this.aiAssisted) {
      // AI prioritizes by clinical acuity: Code Blue -> Pain -> Sleeping
      const rank: Record<SeatStatus, number> = {
        CRITICAL_FAINT: 0,
        PAIN_DISTRESS: 1,
        SLEEPING_WARNING: 2,
        DISPATCHED: 3,
        SAFE: 4,
        EMPTY: 5,
      };
      candidates.sort((a, b) => rank[a.status] - rank[b.status] || (a.alertAtMs ?? 0) - (b.alertAtMs ?? 0));
    } else {
      // Manual notices in FIFO walk-by sequence
      candidates.sort((a, b) => (a.noticeReadyAtMs ?? 0) - (b.noticeReadyAtMs ?? 0));
    }

    for (const seat of candidates) {
      const freeIdx = this.nurses.findIndex((n) => n.job === null);
      if (freeIdx === -1) break;

      const respSec = Math.max(1, (this.t - (seat.alertAtMs ?? this.t)) / 1000);
      this.totalRespSec += respSec;
      this.totalRespCount += 1;
      this.stats.slaTotal += 1;
      const slaTarget =
        seat.status === "CRITICAL_FAINT"
          ? this.assumptions.codeBlueSlaSec
          : seat.status === "PAIN_DISTRESS"
            ? 60
            : 120;
      if (respSec <= slaTarget) this.stats.slaMet += 1;
      else if (seat.status === "CRITICAL_FAINT") this.stats.escalationsMissed += 1;

      const kind =
        seat.status === "CRITICAL_FAINT"
          ? "code_blue"
          : seat.status === "PAIN_DISTRESS"
            ? "pain"
            : "sleep";
      if (kind === "code_blue") this.stats.codeBluesCaught += 1;
      else if (kind === "pain") this.stats.painCaught += 1;
      else this.stats.sleepChecked += 1;

      seat.assignedNurse = freeIdx;
      seat.status = "DISPATCHED";
      const handleDurationMs = kind === "code_blue" ? 45_000 : kind === "pain" ? 35_000 : 20_000;
      this.nurses[freeIdx].job = { kind, seatId: seat.id };
      this.nurses[freeIdx].busyUntilMs = this.t + handleDurationMs;
      if (kind !== "sleep" && !this.doctorBaySeats.includes(seat.id)) {
        this.doctorBaySeats.push(seat.id);
      }
    }

    this.stats.simMs = this.t;
    this.stats.avgResponseSec = this.totalRespCount
      ? Number((this.totalRespSec / this.totalRespCount).toFixed(1))
      : 0;
    this.stats.nursesBusy = this.nurses.filter((n) => n.job !== null).length;
    this.stats.nursesTotal = this.nurses.length;
    this.stats.doctorBayOccupied = this.doctorBaySeats.length;
    this.stats.surgeProgress = Math.min(1, this.t / SURGE_MS);
  }

  scene(): SimScene {
    return {
      nurses: this.nurses.map((n) => n.job),
      doctorBaySeats: [...this.doctorBaySeats],
      intakeCount: this.seats.filter((s) => s.status !== "EMPTY").length,
    };
  }

  unattendedCount(): number {
    return this.seats.filter(
      (s) =>
        s.status === "CRITICAL_FAINT" ||
        s.status === "PAIN_DISTRESS" ||
        s.status === "SLEEPING_WARNING",
    ).length;
  }
}
