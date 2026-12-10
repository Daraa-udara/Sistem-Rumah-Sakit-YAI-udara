// Clinical response-time formatting and safety impact analytics model.

export function formatClock(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function formatSeconds(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return "0s";
  if (sec < 60) return `${Math.round(sec)}s`;
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return s === 0 ? `${m}m` : `${m}m ${s}s`;
}

export interface SafetyModelInput {
  seats: number;
  dailyPatients: number;
}

export const CLINICAL_BASELINE = {
  manualDetectionSec: 168, // ~2m 48s average before a crowded frontdesk spots silent syncope
  aiDetectionSec: 2.2, // 2.0s sustained syncope verification + 0.2s WebSocket/RTDB alert
  manualCodeBlueSlaPct: 58,
  aiCodeBlueSlaPct: 97,
  manualPainNoticeSec: 210,
  aiPainNoticeSec: 3.1,
  manualSleepUncheckedRate: 0.34,
  aiSleepUncheckedRate: 0.02,
} as const;

export interface HourlySafetyPoint {
  hour: string;
  load: number;
  manualLatencySec: number;
  aiLatencySec: number;
  manualSlaPct: number;
  aiSlaPct: number;
  savedNurseMins: number;
}

const HOURLY_PROFILE = [
  { hour: "07:00", load: 0.42 },
  { hour: "08:00", load: 0.68 },
  { hour: "09:00", load: 0.88 },
  { hour: "10:00", load: 0.96 },
  { hour: "11:00", load: 0.92 },
  { hour: "12:00", load: 0.74 },
  { hour: "13:00", load: 0.81 },
  { hour: "14:00", load: 0.86 },
  { hour: "15:00", load: 0.72 },
  { hour: "16:00", load: 0.64 },
  { hour: "17:00", load: 0.58 },
  { hour: "18:00", load: 0.71 },
];

export function hourlySafetySeries(input: SafetyModelInput): HourlySafetyPoint[] {
  const scale = Math.max(0.5, input.seats / 8);
  let cumulativeSaved = 0;

  return HOURLY_PROFILE.map((slot) => {
    const manualLatencySec = Math.round(
      CLINICAL_BASELINE.manualDetectionSec * (0.75 + slot.load * 0.58),
    );
    const aiLatencySec = Number(
      (CLINICAL_BASELINE.aiDetectionSec + slot.load * 1.1).toFixed(1),
    );
    const manualSlaPct = Math.max(
      38,
      Math.round(CLINICAL_BASELINE.manualCodeBlueSlaPct - (slot.load - 0.5) * 28),
    );
    const aiSlaPct = Math.min(
      99,
      Math.round(CLINICAL_BASELINE.aiCodeBlueSlaPct - (slot.load - 0.5) * 4),
    );
    const checksPerHour = (input.dailyPatients / 12) * slot.load * 0.24 * scale;
    cumulativeSaved += checksPerHour * ((manualLatencySec - aiLatencySec) / 60);

    return {
      hour: slot.hour,
      load: slot.load,
      manualLatencySec,
      aiLatencySec,
      manualSlaPct,
      aiSlaPct,
      savedNurseMins: Math.round(cumulativeSaved),
    };
  });
}

export interface MonthlySafetyPoint {
  month: string;
  manualEarlyCaught: number;
  aiEarlyCaught: number;
  extraSaved: number;
}

export function monthlySafetySeries(input: SafetyModelInput): MonthlySafetyPoint[] {
  const months = ["M1", "M2", "M3", "M4", "M5", "M6"];
  const ramps = [0.65, 0.82, 0.94, 1.0, 1.0, 1.0];
  const baseMonthlyEvents = Math.max(6, Math.round(input.dailyPatients * 30 * 0.018));

  return months.map((month, idx) => {
    const manualEarlyCaught = Math.round(baseMonthlyEvents * 0.56);
    const aiEarlyCaught = Math.round(
      manualEarlyCaught + (baseMonthlyEvents * 0.96 - manualEarlyCaught) * ramps[idx],
    );
    return {
      month,
      manualEarlyCaught,
      aiEarlyCaught,
      extraSaved: Math.max(0, aiEarlyCaught - manualEarlyCaught),
    };
  });
}

export function summarizeSafetyImpact(input: SafetyModelInput) {
  const hours = hourlySafetySeries(input);
  const avgManualLatencySec = Math.round(
    hours.reduce((acc, h) => acc + h.manualLatencySec, 0) / hours.length,
  );
  const avgAiLatencySec = Number(
    (hours.reduce((acc, h) => acc + h.aiLatencySec, 0) / hours.length).toFixed(1),
  );
  const avgManualSlaPct = Math.round(
    hours.reduce((acc, h) => acc + h.manualSlaPct, 0) / hours.length,
  );
  const avgAiSlaPct = Math.round(
    hours.reduce((acc, h) => acc + h.aiSlaPct, 0) / hours.length,
  );
  const nurseMinsSavedPerDay = hours[hours.length - 1]?.savedNurseMins ?? 0;
  const criticalEventsCaughtMonthly = Math.max(
    4,
    Math.round(input.dailyPatients * 30 * 0.018 * 0.4),
  );
  const speedMultiplier = Math.max(1, Math.round(avgManualLatencySec / Math.max(1, avgAiLatencySec)));

  return {
    avgManualLatencySec,
    avgAiLatencySec,
    avgManualSlaPct,
    avgAiSlaPct,
    nurseMinsSavedPerDay,
    criticalEventsCaughtMonthly,
    speedMultiplier,
  };
}
