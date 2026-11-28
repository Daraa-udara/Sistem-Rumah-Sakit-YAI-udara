import { create } from 'zustand';
import thresholds from '../config/thresholds.json';
import { logoutFirebase } from '../config/firebase';
import { saveIncidentToFirestore } from '../services/firestoreLogService';

const now = Date.now();

const FAINT_TILT_THRESHOLD = thresholds.headTiltFaintDeg ?? 28;
const PAIN_SCORE_THRESHOLD = thresholds.painScoreThreshold ?? 62;

function createInitialSeats() {
  const baseNow = Date.now();
  return {
    // Wing A: Cardiology Priority (A1 - A4)
    A1: {
      id: 'A1',
      zone: 'Cardiology Priority',
      patientCode: 'PT-2026-041',
      status: 'SAFE',
      alertLevel: 'GREEN',
      postureContext: 'NORMAL',
      metrics: {
        ear: 0.31,
        headTiltDeg: 4.1,
        painScore: 11,
        grimaceScore: 0.11,
        eyesClosedSec: 0,
        chestClutchDetected: false,
        luminancePct: 76,
      },
      nurseDispatched: false,
      aiTriageNote:
        'Postural equilibrium stable. Bilateral EAR nominal (0.31) with regular spontaneous blink cadence and calm facial baseline.',
      alertTriggeredAt: null,
      lastUpdated: baseNow - 4200,
    },
    A2: {
      id: 'A2',
      zone: 'Cardiology Priority',
      patientCode: 'PT-2026-058',
      status: 'SLEEPING_WARNING',
      alertLevel: 'YELLOW',
      postureContext: 'NORMAL',
      metrics: {
        ear: 0.13,
        headTiltDeg: 11.4,
        painScore: 14,
        grimaceScore: 0.14,
        eyesClosedSec: 312,
        chestClutchDetected: false,
        luminancePct: 71,
      },
      nurseDispatched: false,
      aiTriageNote:
        'Sustained ocular closure (>5m limit) while maintaining upright cervical posture (11.4° < 28°). Likely physiological sleep — schedule gentle nurse wellness check.',
      alertTriggeredAt: baseNow - 48000,
      lastUpdated: baseNow - 1800,
    },
    A3: {
      id: 'A3',
      zone: 'Cardiology Priority',
      patientCode: 'PT-2026-072',
      status: 'PAIN_DISTRESS',
      alertLevel: 'ORANGE',
      postureContext: 'NORMAL',
      metrics: {
        ear: 0.24,
        headTiltDeg: 14.2,
        painScore: 76,
        grimaceScore: 0.76,
        eyesClosedSec: 0,
        chestClutchDetected: true,
        luminancePct: 74,
      },
      nurseDispatched: false,
      aiTriageNote:
        'ACUTE DISTRESS — Elevated facial pain grimace index (76% ≥ 62%) paired with bilateral upper-chest clutching posture. Prioritize immediate nurse pain & cardiac triage assessment.',
      alertTriggeredAt: baseNow - 22000,
      lastUpdated: baseNow - 1100,
    },
    A4: {
      id: 'A4',
      zone: 'Cardiology Priority',
      patientCode: 'PT-2026-089',
      status: 'CRITICAL_FAINT',
      alertLevel: 'RED',
      postureContext: 'NORMAL',
      metrics: {
        ear: 0.11,
        headTiltDeg: 36.8,
        painScore: 78,
        grimaceScore: 0.78,
        eyesClosedSec: 14,
        chestClutchDetected: false,
        luminancePct: 69,
      },
      nurseDispatched: false,
      aiTriageNote:
        'CODE BLUE — Acute postural collapse (36.8° ≥ 28° syncope threshold) with simultaneous ocular closure (EAR 0.11) and distress markers. Dispatch rapid response team immediately.',
      alertTriggeredAt: baseNow - 14000,
      lastUpdated: baseNow - 500,
    },

    // Wing B: General Observation (B1 - B4)
    B1: {
      id: 'B1',
      zone: 'General Observation',
      patientCode: 'PT-2026-104',
      status: 'SAFE',
      alertLevel: 'GREEN',
      postureContext: 'LOOKING_DOWN_PHONE',
      metrics: {
        ear: 0.29,
        headTiltDeg: 5.3,
        painScore: 9,
        grimaceScore: 0.09,
        eyesClosedSec: 0,
        chestClutchDetected: false,
        luminancePct: 78,
      },
      nurseDispatched: false,
      aiTriageNote:
        'Routine observation nominal. Patient seated upright looking at mobile device (Phone-Lookdown Guard active).',
      alertTriggeredAt: null,
      lastUpdated: baseNow - 6400,
    },
    B2: {
      id: 'B2',
      zone: 'General Observation',
      patientCode: 'PT-2026-119',
      status: 'SAFE',
      alertLevel: 'GREEN',
      postureContext: 'NORMAL',
      metrics: {
        ear: 0.32,
        headTiltDeg: 2.8,
        painScore: 7,
        grimaceScore: 0.07,
        eyesClosedSec: 0,
        chestClutchDetected: false,
        luminancePct: 75,
      },
      nurseDispatched: false,
      aiTriageNote:
        'Patient alert and relaxed. Bilateral eye aspect ratio (0.32) and upright cervical alignment within normal range.',
      alertTriggeredAt: null,
      lastUpdated: baseNow - 5200,
    },
    B3: {
      id: 'B3',
      zone: 'General Observation',
      patientCode: 'UNASSIGNED',
      status: 'EMPTY',
      alertLevel: 'IDLE',
      postureContext: 'NORMAL',
      metrics: {
        ear: 0.0,
        headTiltDeg: 0.0,
        painScore: 0,
        grimaceScore: 0.0,
        eyesClosedSec: 0,
        chestClutchDetected: false,
        luminancePct: 70,
      },
      nurseDispatched: false,
      aiTriageNote:
        'Waiting bay unoccupied. Optical node in passive presence-detection standby.',
      alertTriggeredAt: null,
      lastUpdated: baseNow - 12000,
    },
    B4: {
      id: 'B4',
      zone: 'General Observation',
      patientCode: 'PT-2026-132',
      status: 'SAFE',
      alertLevel: 'GREEN',
      postureContext: 'NORMAL',
      metrics: {
        ear: 0.28,
        headTiltDeg: 6.1,
        painScore: 12,
        grimaceScore: 0.12,
        eyesClosedSec: 0,
        chestClutchDetected: false,
        luminancePct: 73,
      },
      nurseDispatched: false,
      aiTriageNote:
        'Waiting room observation normal. Regular blinking and stable torso posture verified at 60 FPS.',
      alertTriggeredAt: null,
      lastUpdated: baseNow - 7800,
    },

    // Wing C: Outpatient & Pediatric Triage (C1 - C4)
    C1: {
      id: 'C1',
      zone: 'Outpatient & Pediatric',
      patientCode: 'PT-2026-147',
      status: 'SAFE',
      alertLevel: 'GREEN',
      postureContext: 'NORMAL',
      metrics: {
        ear: 0.33,
        headTiltDeg: 3.4,
        painScore: 6,
        grimaceScore: 0.06,
        eyesClosedSec: 0,
        chestClutchDetected: false,
        luminancePct: 80,
      },
      nurseDispatched: false,
      aiTriageNote:
        'Outpatient triage bay nominal. Conscious, alert, and maintaining stable seated alignment.',
      alertTriggeredAt: null,
      lastUpdated: baseNow - 3900,
    },
    C2: {
      id: 'C2',
      zone: 'Outpatient & Pediatric',
      patientCode: 'PT-2026-153',
      status: 'SAFE',
      alertLevel: 'GREEN',
      postureContext: 'NORMAL',
      metrics: {
        ear: 0.3,
        headTiltDeg: 4.9,
        painScore: 10,
        grimaceScore: 0.1,
        eyesClosedSec: 0,
        chestClutchDetected: false,
        luminancePct: 77,
      },
      nurseDispatched: false,
      aiTriageNote:
        'Stable waiting posture and normal ocular activity. No signs of acute fatigue or distress.',
      alertTriggeredAt: null,
      lastUpdated: baseNow - 8100,
    },
    C3: {
      id: 'C3',
      zone: 'Outpatient & Pediatric',
      patientCode: 'UNASSIGNED',
      status: 'EMPTY',
      alertLevel: 'IDLE',
      postureContext: 'NORMAL',
      metrics: {
        ear: 0.0,
        headTiltDeg: 0.0,
        painScore: 0,
        grimaceScore: 0.0,
        eyesClosedSec: 0,
        chestClutchDetected: false,
        luminancePct: 68,
      },
      nurseDispatched: false,
      aiTriageNote:
        'Waiting bay unoccupied. Optical node in passive presence-detection standby.',
      alertTriggeredAt: null,
      lastUpdated: baseNow - 15000,
    },
    C4: {
      id: 'C4',
      zone: 'Outpatient & Pediatric',
      patientCode: 'UNASSIGNED',
      status: 'EMPTY',
      alertLevel: 'IDLE',
      postureContext: 'NORMAL',
      metrics: {
        ear: 0.0,
        headTiltDeg: 0.0,
        painScore: 0,
        grimaceScore: 0.0,
        eyesClosedSec: 0,
        chestClutchDetected: false,
        luminancePct: 68,
      },
      nurseDispatched: false,
      aiTriageNote:
        'Waiting bay unoccupied. Optical node in passive presence-detection standby.',
      alertTriggeredAt: null,
      lastUpdated: baseNow - 16000,
    },
  };
}

const INITIAL_INCIDENT_LOGS = [
  {
    id: 'INC-2026-094',
    seatId: 'A2',
    zone: 'Cardiology Priority',
    patientCode: 'PT-2026-051',
    type: 'CRITICAL_FAINT',
    timestamp: now - 9 * 60 * 1000,
    resolvedAt: now - 8 * 60 * 1000 - 46 * 1000,
    responseTimeSec: 6.4,
    status: 'RESOLVED',
    metricsSnapshot: {
      ear: 0.1,
      headTiltDeg: 34.6,
      painScore: 71,
      eyesClosedSec: 11,
      chestClutchDetected: false,
      luminancePct: 72,
    },
  },
  {
    id: 'INC-2026-091',
    seatId: 'B1',
    zone: 'General Observation',
    patientCode: 'PT-2026-104',
    type: 'SLEEPING_WARNING',
    timestamp: now - 18 * 60 * 1000,
    resolvedAt: now - 17 * 60 * 1000 - 42 * 1000,
    responseTimeSec: 14.2,
    status: 'RESOLVED',
    metricsSnapshot: {
      ear: 0.13,
      headTiltDeg: 9.8,
      painScore: 12,
      eyesClosedSec: 308,
      chestClutchDetected: false,
      luminancePct: 76,
    },
  },
  {
    id: 'INC-2026-088',
    seatId: 'A1',
    zone: 'Cardiology Priority',
    patientCode: 'PT-2026-041',
    type: 'PAIN_DISTRESS',
    timestamp: now - 42 * 60 * 1000,
    resolvedAt: now - 41 * 60 * 1000 - 49 * 1000,
    responseTimeSec: 9.8,
    status: 'RESOLVED',
    metricsSnapshot: {
      ear: 0.22,
      headTiltDeg: 15.1,
      painScore: 78,
      eyesClosedSec: 0,
      chestClutchDetected: true,
      luminancePct: 74,
    },
  },
  {
    id: 'INC-2026-083',
    seatId: 'C1',
    zone: 'Outpatient & Pediatric',
    patientCode: 'PT-2026-147',
    type: 'SLEEPING_WARNING',
    timestamp: now - 68 * 60 * 1000,
    resolvedAt: now - 67 * 60 * 1000 - 44 * 1000,
    responseTimeSec: 12.6,
    status: 'RESOLVED',
    metricsSnapshot: {
      ear: 0.14,
      headTiltDeg: 8.4,
      painScore: 10,
      eyesClosedSec: 305,
      chestClutchDetected: false,
      luminancePct: 79,
    },
  },
];

function mapStatusToAlertLevel(status) {
  switch (status) {
    case 'CRITICAL_FAINT':
      return 'RED';
    case 'PAIN_DISTRESS':
      return 'ORANGE';
    case 'SLEEPING_WARNING':
      return 'YELLOW';
    case 'DISPATCHED':
      return 'CYAN';
    case 'EMPTY':
      return 'IDLE';
    case 'SAFE':
    default:
      return 'GREEN';
  }
}

function isAlertStatus(status) {
  return (
    status === 'CRITICAL_FAINT' ||
    status === 'PAIN_DISTRESS' ||
    status === 'SLEEPING_WARNING'
  );
}

function deriveTriageState(metrics, timeWarpMode, currentSeat) {
  const sleepLimitSec =
    timeWarpMode === 'JUDGE_5S'
      ? thresholds.judgeModeSleepTimerSec
      : thresholds.realModeSleepTimerSec;

  const isEyesClosed = metrics.ear > 0 && metrics.ear < thresholds.earThreshold;
  const isCriticalTilt = Math.abs(metrics.headTiltDeg) >= FAINT_TILT_THRESHOLD;
  const isPainDistress =
    metrics.painScore >= PAIN_SCORE_THRESHOLD || Boolean(metrics.chestClutchDetected);

  if (isEyesClosed && isCriticalTilt) {
    return {
      status: 'CRITICAL_FAINT',
      alertLevel: 'RED',
      aiTriageNote: `CODE BLUE — Sudden postural slump (${metrics.headTiltDeg.toFixed(
        1
      )}° ≥ ${FAINT_TILT_THRESHOLD}°) with closed eyes (EAR ${metrics.ear.toFixed(
        2
      )}). Immediate bedside syncope response required.`,
    };
  }

  if (isPainDistress) {
    const clutchDetail = metrics.chestClutchDetected
      ? 'with upper-chest/head clutching gesture detected'
      : 'with sustained facial nociceptive markers';
    return {
      status: 'PAIN_DISTRESS',
      alertLevel: 'ORANGE',
      aiTriageNote: `ACUTE PAIN DISTRESS — Facial pain grimace index at ${Math.round(
        metrics.painScore
      )}% ${clutchDetail}. Prioritize immediate nurse assessment.`,
    };
  }

  if (isEyesClosed && metrics.eyesClosedSec >= sleepLimitSec) {
    return {
      status: 'SLEEPING_WARNING',
      alertLevel: 'YELLOW',
      aiTriageNote: `Sustained ocular closure (${metrics.eyesClosedSec.toFixed(
        0
      )}s ≥ ${sleepLimitSec}s limit) with upright head posture (${metrics.headTiltDeg.toFixed(
        1
      )}°). Patient likely sleeping; wellness check recommended.`,
    };
  }

  return {
    status: 'SAFE',
    alertLevel: 'GREEN',
    aiTriageNote:
      currentSeat?.status === 'SAFE' && currentSeat?.aiTriageNote
        ? currentSeat.aiTriageNote
        : `Biometric telemetry nominal. EAR ${metrics.ear.toFixed(
            2
          )}, head tilt ${metrics.headTiltDeg.toFixed(1)}°, pain index ${Math.round(
            metrics.painScore
          )}% within safe physiological bounds.`,
  };
}

function getInitialTheme() {
  if (typeof window === 'undefined') return 'dark';
  try {
    const saved = window.localStorage.getItem('wg-theme');
    const resolved = saved === 'light' ? 'light' : 'dark';
    document.documentElement.classList.toggle('dark', resolved === 'dark');
    return resolved;
  } catch {
    return 'dark';
  }
}

function getInitialPaLang() {
  if (typeof window === 'undefined') return 'en-US';
  try {
    const saved = window.localStorage.getItem('wg-pa-lang');
    return saved === 'id-ID' ? 'id-ID' : 'en-US';
  } catch {
    return 'en-US';
  }
}

export const useWaitingRoomStore = create((set, get) => ({
  currentView: 'LANDING',
  session: null,
  theme: getInitialTheme(),
  paLang: getInitialPaLang(),
  timeWarpMode: 'JUDGE_5S',
  selectedSeatId: 'A4',
  isAudioMuted: false,
  edgeLatencyMs: 14.6,
  telemetryPacketsCount: 28,
  remoteNodesConnected: {},
  seats: createInitialSeats(),
  incidentLogs: INITIAL_INCIDENT_LOGS,

  setTheme: (nextTheme) => {
    const resolved = nextTheme === 'light' ? 'light' : 'dark';
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', resolved === 'dark');
    }
    try {
      window.localStorage.setItem('wg-theme', resolved);
    } catch {
      // Ignore storage failures
    }
    set({ theme: resolved });
  },

  toggleTheme: () => {
    const next = get().theme === 'dark' ? 'light' : 'dark';
    get().setTheme(next);
  },

  setPaLang: (lang) => {
    const resolved = lang === 'id-ID' ? 'id-ID' : 'en-US';
    try {
      window.localStorage.setItem('wg-pa-lang', resolved);
    } catch {
      // Ignore
    }
    set({ paLang: resolved });
  },

  togglePaLang: () => {
    const next = get().paLang === 'en-US' ? 'id-ID' : 'en-US';
    get().setPaLang(next);
  },

  recordEdgePerf: (latencyMs) =>
    set((state) => ({
      edgeLatencyMs: Number(
        (state.edgeLatencyMs * 0.75 + Math.max(4, Math.min(60, latencyMs)) * 0.25).toFixed(1)
      ),
      telemetryPacketsCount: state.telemetryPacketsCount + 1,
    })),

  setCurrentView: (view) => set({ currentView: view }),

  setSelectedSeatId: (seatId) =>
    set((state) => (state.seats[seatId] ? { selectedSeatId: seatId } : state)),

  toggleAudioMute: () => set((state) => ({ isAudioMuted: !state.isAudioMuted })),

  loginWithRole: ({
    role = 'FRONTDESK',
    user = 'Charge Nurse R. Wijaya, RN',
    activeSeatId = 'A4',
    isJudgeBypass = false,
    email = '',
    photoURL = '',
    uid = '',
    authProvider = 'LOCAL_SSO',
  } = {}) => {
    const normalizedRole = role === 'CAMERA_NODE' ? 'CAMERA_NODE' : 'FRONTDESK';
    const currentSeats = get().seats;
    const validSeatId = currentSeats[activeSeatId] ? activeSeatId : 'A4';

    set({
      session: {
        role: normalizedRole,
        user,
        email,
        photoURL,
        uid,
        authProvider,
        activeSeatId: validSeatId,
        isJudgeBypass: Boolean(isJudgeBypass),
      },
      selectedSeatId: validSeatId,
      currentView: normalizedRole,
    });
  },

  logout: () => {
    logoutFirebase();
    set({
      session: null,
      currentView: 'LANDING',
    });
  },

  toggleTimeWarpMode: () =>
    set((state) => ({
      timeWarpMode: state.timeWarpMode === 'JUDGE_5S' ? 'REAL_5M' : 'JUDGE_5S',
    })),

  updateSeatMetrics: (seatId, partialData = {}) =>
    set((state) => {
      const existingSeat = state.seats[seatId];
      if (!existingSeat) return state;

      const directMetrics = {};
      for (const key of [
        'ear',
        'headTiltDeg',
        'painScore',
        'grimaceScore',
        'eyesClosedSec',
        'luminancePct',
      ]) {
        if (typeof partialData[key] === 'number' && !Number.isNaN(partialData[key])) {
          directMetrics[key] = partialData[key];
        }
      }
      if (typeof partialData.chestClutchDetected === 'boolean') {
        directMetrics.chestClutchDetected = partialData.chestClutchDetected;
      }

      const mergedRaw = {
        ...existingSeat.metrics,
        ...directMetrics,
        ...(partialData.metrics || {}),
      };

      if (
        typeof partialData.painScore === 'number' ||
        typeof partialData.metrics?.painScore === 'number'
      ) {
        const ps = Math.max(0, Math.min(100, mergedRaw.painScore));
        mergedRaw.painScore = ps;
        mergedRaw.grimaceScore = Number((ps / 100).toFixed(2));
      } else if (
        typeof partialData.grimaceScore === 'number' ||
        typeof partialData.metrics?.grimaceScore === 'number'
      ) {
        const gs = Math.max(0, Math.min(1, mergedRaw.grimaceScore));
        mergedRaw.grimaceScore = gs;
        mergedRaw.painScore = Math.round(gs * 100);
      }

      const nextMetrics = {
        ear: Number(mergedRaw.ear ?? 0.31),
        headTiltDeg: Number(mergedRaw.headTiltDeg ?? 3),
        painScore: Number(mergedRaw.painScore ?? 8),
        grimaceScore: Number(mergedRaw.grimaceScore ?? 0.08),
        eyesClosedSec: Number(mergedRaw.eyesClosedSec ?? 0),
        chestClutchDetected: Boolean(mergedRaw.chestClutchDetected),
        luminancePct: Math.round(mergedRaw.luminancePct ?? 72),
      };

      const hasExplicitStatus =
        typeof partialData.status === 'string' || typeof partialData.alertLevel === 'string';

      let derived;
      if (partialData.status === 'EMPTY') {
        derived = {
          status: 'EMPTY',
          alertLevel: 'IDLE',
          aiTriageNote:
            partialData.aiTriageNote ||
            'Waiting bay unoccupied. Optical node in passive presence-detection standby.',
        };
      } else if (hasExplicitStatus) {
        const nextStatus = partialData.status ?? existingSeat.status;
        derived = {
          status: nextStatus,
          alertLevel: partialData.alertLevel ?? mapStatusToAlertLevel(nextStatus),
          aiTriageNote: partialData.aiTriageNote ?? existingSeat.aiTriageNote,
        };
      } else {
        derived = deriveTriageState(nextMetrics, state.timeWarpMode, existingSeat);
      }

      const ts = Date.now();
      const enteringAlert =
        isAlertStatus(derived.status) && existingSeat.status !== derived.status;
      const stayingAlert =
        isAlertStatus(derived.status) && existingSeat.status === derived.status;

      const updatedSeat = {
        ...existingSeat,
        status: derived.status,
        alertLevel: derived.alertLevel,
        postureContext: partialData.postureContext || 'NORMAL',
        aiTriageNote: partialData.aiTriageNote ?? derived.aiTriageNote,
        nurseDispatched:
          derived.status === 'DISPATCHED'
            ? true
            : derived.status === 'SAFE' || derived.status === 'EMPTY'
            ? false
            : typeof partialData.nurseDispatched === 'boolean'
            ? partialData.nurseDispatched
            : existingSeat.nurseDispatched,
        metrics: nextMetrics,
        alertTriggeredAt: enteringAlert
          ? ts
          : stayingAlert
          ? existingSeat.alertTriggeredAt || ts
          : derived.status === 'DISPATCHED'
          ? existingSeat.alertTriggeredAt || ts
          : null,
        lastUpdated: ts,
      };

      return {
        telemetryPacketsCount: state.telemetryPacketsCount + 1,
        seats: {
          ...state.seats,
          [seatId]: updatedSeat,
        },
      };
    }),

  /**
   * Merges incoming remote telemetry from Firebase RTDB or BroadcastChannel Mobile Camera Node
   */
  ingestRemoteSeatSnapshot: (seatId, remotePayload = {}) => {
    if (!seatId || !remotePayload) return;
    const state = get();
    if (!state.seats[seatId]) return;

    state.updateSeatMetrics(seatId, {
      status: remotePayload.status,
      alertLevel: remotePayload.alertLevel,
      postureContext: remotePayload.postureContext || 'NORMAL',
      aiTriageNote: remotePayload.aiTriageNote,
      metrics: remotePayload.metrics || {},
    });

    set((prev) => ({
      remoteNodesConnected: {
        ...prev.remoteNodesConnected,
        [seatId]: remotePayload.updatedAt || Date.now(),
      },
    }));
  },

  dispatchMedicalTeam: (seatId) =>
    set((state) => {
      const seat = state.seats[seatId];
      if (!seat) return state;

      const ts = Date.now();
      const triggeredAt = seat.alertTriggeredAt || seat.lastUpdated || ts - 4000;
      const responseTimeSec = Number(Math.max(0.8, (ts - triggeredAt) / 1000).toFixed(1));
      const incidentType = isAlertStatus(seat.status) ? seat.status : 'CRITICAL_FAINT';

      const newLog = {
        id: `INC-${String(ts).slice(-6)}`,
        seatId: seat.id,
        zone: seat.zone,
        patientCode: seat.patientCode,
        type: incidentType,
        timestamp: triggeredAt,
        resolvedAt: null,
        responseTimeSec,
        status: 'DISPATCHED',
        metricsSnapshot: { ...seat.metrics },
      };

      saveIncidentToFirestore(newLog);

      return {
        seats: {
          ...state.seats,
          [seatId]: {
            ...seat,
            status: 'DISPATCHED',
            alertLevel: 'CYAN',
            nurseDispatched: true,
            aiTriageNote: `RAPID RESPONSE EN ROUTE — Triage nurse & mobile vitals cart dispatched to Seat ${seat.id} (${responseTimeSec}s frontdesk response). Click "Mark Checked" once patient is stabilized.`,
            lastUpdated: ts,
          },
        },
        incidentLogs: [newLog, ...state.incidentLogs],
      };
    }),

  markSeatChecked: (seatId) =>
    set((state) => {
      const seat = state.seats[seatId];
      if (!seat) return state;

      const ts = Date.now();
      let matchedExisting = false;
      let resolvedEntryForCloud = null;

      const updatedLogs = state.incidentLogs.map((log) => {
        if (!matchedExisting && log.seatId === seatId && log.status !== 'RESOLVED') {
          matchedExisting = true;
          const resolvedLog = {
            ...log,
            resolvedAt: ts,
            status: 'RESOLVED',
          };
          resolvedEntryForCloud = resolvedLog;
          return resolvedLog;
        }
        return log;
      });

      let finalLogs = updatedLogs;
      if (!matchedExisting && isAlertStatus(seat.status)) {
        const directLog = {
          id: `INC-${String(ts).slice(-6)}`,
          seatId: seat.id,
          zone: seat.zone,
          patientCode: seat.patientCode,
          type: seat.status,
          timestamp: seat.alertTriggeredAt || seat.lastUpdated || ts - 3000,
          resolvedAt: ts,
          responseTimeSec: Number(
            Math.max(
              0.8,
              (ts - (seat.alertTriggeredAt || seat.lastUpdated || ts - 3000)) / 1000
            ).toFixed(1)
          ),
          status: 'RESOLVED',
          metricsSnapshot: { ...seat.metrics },
        };
        resolvedEntryForCloud = directLog;
        finalLogs = [directLog, ...updatedLogs];
      }

      if (resolvedEntryForCloud) {
        saveIncidentToFirestore(resolvedEntryForCloud);
      }

      return {
        seats: {
          ...state.seats,
          [seatId]: {
            ...seat,
            status: 'SAFE',
            alertLevel: 'GREEN',
            postureContext: 'NORMAL',
            nurseDispatched: false,
            alertTriggeredAt: null,
            metrics: {
              ear: 0.31,
              headTiltDeg: 3,
              painScore: 8,
              grimaceScore: 0.08,
              eyesClosedSec: 0,
              chestClutchDetected: false,
              luminancePct: seat.metrics?.luminancePct ?? 74,
            },
            aiTriageNote: `Bedside wellness verification completed for Seat ${seat.id}. Patient conscious, posture upright (3.0°), bilateral EAR nominal (0.31).`,
            lastUpdated: ts,
          },
        },
        incidentLogs: finalLogs,
      };
    }),

  simulateSeatEvent: (seatId, scenario) =>
    set((state) => {
      const seat = state.seats[seatId];
      if (!seat) return state;

      const ts = Date.now();
      const sleepLimitSec =
        state.timeWarpMode === 'JUDGE_5S'
          ? thresholds.judgeModeSleepTimerSec
          : thresholds.realModeSleepTimerSec;

      const patientCode =
        seat.patientCode === 'UNASSIGNED'
          ? `PT-2026-${110 + seatId.charCodeAt(1)}`
          : seat.patientCode;

      const curLum = seat.metrics?.luminancePct ?? 74;

      const presets = {
        SAFE: {
          status: 'SAFE',
          alertLevel: 'GREEN',
          postureContext: 'NORMAL',
          nurseDispatched: false,
          alertTriggeredAt: null,
          metrics: {
            ear: 0.31,
            headTiltDeg: 3.2,
            painScore: 9,
            grimaceScore: 0.09,
            eyesClosedSec: 0,
            chestClutchDetected: false,
            luminancePct: curLum,
          },
          aiTriageNote:
            'Nominal physiological state verified. Natural blink cadence (EAR 0.31), upright posture (3.2°), and relaxed facial baseline.',
        },
        SLEEPING_WARNING: {
          status: 'SLEEPING_WARNING',
          alertLevel: 'YELLOW',
          postureContext: 'NORMAL',
          nurseDispatched: false,
          alertTriggeredAt: ts,
          metrics: {
            ear: 0.12,
            headTiltDeg: 10.6,
            painScore: 14,
            grimaceScore: 0.14,
            eyesClosedSec: Math.max(
              sleepLimitSec + 2,
              state.timeWarpMode === 'JUDGE_5S' ? 7 : 315
            ),
            chestClutchDetected: false,
            luminancePct: curLum,
          },
          aiTriageNote: `SLEEPING CHECK-IN — Eyes continuously closed beyond ${sleepLimitSec}s limit while cervical posture remains upright (10.6° < 28°). Queue routine nurse check-in.`,
        },
        PAIN_DISTRESS: {
          status: 'PAIN_DISTRESS',
          alertLevel: 'ORANGE',
          postureContext: 'NORMAL',
          nurseDispatched: false,
          alertTriggeredAt: ts,
          metrics: {
            ear: 0.23,
            headTiltDeg: 15.8,
            painScore: 79,
            grimaceScore: 0.79,
            eyesClosedSec: 0,
            chestClutchDetected: true,
            luminancePct: curLum,
          },
          aiTriageNote:
            'ACUTE PAIN DISTRESS — Severe facial grimace/wince (79% ≥ 62%) combined with upper-chest clutching gesture. Prioritize urgent triage nurse intervention.',
        },
        CRITICAL_FAINT: {
          status: 'CRITICAL_FAINT',
          alertLevel: 'RED',
          postureContext: 'NORMAL',
          nurseDispatched: false,
          alertTriggeredAt: ts,
          metrics: {
            ear: 0.09,
            headTiltDeg: 38.4,
            painScore: 74,
            grimaceScore: 0.74,
            eyesClosedSec: 12,
            chestClutchDetected: false,
            luminancePct: curLum,
          },
          aiTriageNote:
            'CODE BLUE — Acute fainting/syncope detected! Severe head slump (38.4° ≥ 28°) paired with closed eyes (EAR 0.09). Dispatch rapid response medical team immediately.',
        },
      };

      const preset = presets[scenario] || presets.SAFE;

      return {
        seats: {
          ...state.seats,
          [seatId]: {
            ...seat,
            patientCode,
            ...preset,
            lastUpdated: ts,
          },
        },
      };
    }),

  resetSeatsToDefault: () =>
    set({
      seats: createInitialSeats(),
      incidentLogs: INITIAL_INCIDENT_LOGS,
    }),
}));

export default useWaitingRoomStore;
