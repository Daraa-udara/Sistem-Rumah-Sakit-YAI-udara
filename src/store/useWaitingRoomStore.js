import { create } from 'zustand';
import thresholds from '../config/thresholds.json';
import { logoutFirebase } from '../config/firebase';

const now = Date.now();

const INITIAL_SEATS = {
  A1: {
    id: 'A1',
    zone: 'Cardiology Priority',
    patientCode: 'PT-2026-041',
    status: 'SAFE',
    alertLevel: 'GREEN',
    metrics: {
      ear: 0.29,
      headTiltDeg: 4.2,
      grimaceScore: 0.12,
      eyesClosedSec: 0,
    },
    aiTriageNote:
      'Postural equilibrium stable. Bilateral EAR nominal (0.29) with regular spontaneous blink cadence.',
    lastUpdated: now - 4200,
  },
  A2: {
    id: 'A2',
    zone: 'Cardiology Priority',
    patientCode: 'PT-2026-058',
    status: 'SLEEPING_WARNING',
    alertLevel: 'YELLOW',
    metrics: {
      ear: 0.14,
      headTiltDeg: 11.5,
      grimaceScore: 0.18,
      eyesClosedSec: 312,
    },
    aiTriageNote:
      'Sustained ocular closure (>5m threshold) with stable cervical vector (11.5°). Physiological sleep state — non-urgent nurse verification queued.',
    lastUpdated: now - 1800,
  },
  A3: {
    id: 'A3',
    zone: 'Neurology & Trauma',
    patientCode: 'PT-2026-072',
    status: 'SAFE',
    alertLevel: 'GREEN',
    metrics: {
      ear: 0.31,
      headTiltDeg: 3.1,
      grimaceScore: 0.21,
      eyesClosedSec: 0,
    },
    aiTriageNote:
      'Patient alert and responsive. Cranio-cervical alignment within 5° baseline tolerance; no facial nociceptive markers.',
    lastUpdated: now - 3100,
  },
  A4: {
    id: 'A4',
    zone: 'Cardiology Priority',
    patientCode: 'PT-2026-089',
    status: 'CRITICAL_FAINT',
    alertLevel: 'RED',
    metrics: {
      ear: 0.11,
      headTiltDeg: 36.8,
      grimaceScore: 0.78,
      eyesClosedSec: 14,
    },
    aiTriageNote:
      'CODE BLUE — Acute postural collapse (36.8° ≥ 30° critical threshold) with simultaneous ocular closure (EAR 0.11) and pain grimace spike (0.78). Dispatching rapid response.',
    lastUpdated: now - 500,
  },
  A5: {
    id: 'A5',
    zone: 'General Waiting Zone',
    patientCode: 'PT-2026-095',
    status: 'SAFE',
    alertLevel: 'GREEN',
    metrics: {
      ear: 0.30,
      headTiltDeg: 3.8,
      grimaceScore: 0.11,
      eyesClosedSec: 0,
    },
    aiTriageNote:
      'Baseline observation normal. Patient seated upright with regular spontaneous blink cadence.',
    lastUpdated: now - 2900,
  },
  B1: {
    id: 'B1',
    zone: 'General Triage Bay',
    patientCode: 'PT-2026-104',
    status: 'SAFE',
    alertLevel: 'GREEN',
    metrics: {
      ear: 0.27,
      headTiltDeg: 5.8,
      grimaceScore: 0.15,
      eyesClosedSec: 0,
    },
    aiTriageNote:
      'Routine waiting room observation. Biometric vectors stable across 60 FPS Edge-AI landmark stream.',
    lastUpdated: now - 6400,
  },
  B2: {
    id: 'B2',
    zone: 'General Triage Bay',
    patientCode: 'UNASSIGNED',
    status: 'EMPTY',
    alertLevel: 'IDLE',
    metrics: {
      ear: 0.0,
      headTiltDeg: 0.0,
      grimaceScore: 0.0,
      eyesClosedSec: 0,
    },
    aiTriageNote:
      'Waiting bay unoccupied. Optical node in passive presence-detection standby.',
    lastUpdated: now - 12000,
  },
};

function deriveTriageState(metrics, timeWarpMode, currentSeat) {
  const sleepLimitSec =
    timeWarpMode === 'JUDGE_5S'
      ? thresholds.judgeModeSleepTimerSec
      : thresholds.realModeSleepTimerSec;

  const isEyesClosed = metrics.ear > 0 && metrics.ear < thresholds.earThreshold;
  const isCriticalTilt = Math.abs(metrics.headTiltDeg) >= thresholds.headTiltCriticalDeg;
  const isHighGrimace = metrics.grimaceScore >= thresholds.grimaceThreshold;

  if ((isEyesClosed && isCriticalTilt) || (isCriticalTilt && isHighGrimace)) {
    return {
      status: 'CRITICAL_FAINT',
      alertLevel: 'RED',
      aiTriageNote: `CODE BLUE — Sudden cervical slump (${metrics.headTiltDeg.toFixed(
        1
      )}° ≥ ${thresholds.headTiltCriticalDeg}°) with EAR ${metrics.ear.toFixed(
        2
      )} & grimace ${metrics.grimaceScore.toFixed(2)}. Immediate bedside intervention required.`,
    };
  }

  if (isEyesClosed && metrics.eyesClosedSec >= sleepLimitSec) {
    return {
      status: 'SLEEPING_WARNING',
      alertLevel: 'YELLOW',
      aiTriageNote: `Sustained ocular closure (${metrics.eyesClosedSec.toFixed(
        0
      )}s ≥ ${sleepLimitSec}s limit) with stable head posture (${metrics.headTiltDeg.toFixed(
        1
      )}°). Patient likely sleeping; wellness check recommended.`,
    };
  }

  if (isHighGrimace) {
    return {
      status: 'SLEEPING_WARNING',
      alertLevel: 'YELLOW',
      aiTriageNote: `Elevated facial nociceptive grimace score (${metrics.grimaceScore.toFixed(
        2
      )} ≥ ${thresholds.grimaceThreshold}). Assess patient comfort and pain scale.`,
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
          )}, head tilt ${metrics.headTiltDeg.toFixed(1)}° within safe physiological bounds.`,
  };
}

export const useWaitingRoomStore = create((set, get) => ({
  currentView: 'LANDING',
  session: null,
  timeWarpMode: 'JUDGE_5S',
  selectedSeatId: 'A4',
  seats: INITIAL_SEATS,

  setCurrentView: (view) => set({ currentView: view }),

  setSelectedSeatId: (seatId) => set({ selectedSeatId: seatId }),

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
    set({
      session: {
        role: normalizedRole,
        user,
        email,
        photoURL,
        uid,
        authProvider,
        activeSeatId,
        isJudgeBypass: Boolean(isJudgeBypass),
      },
      selectedSeatId: activeSeatId || 'A4',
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

      // Support passing either { metrics: {...}, status, alertLevel } or direct metric properties
      const directMetrics = {};
      for (const key of ['ear', 'headTiltDeg', 'grimaceScore', 'eyesClosedSec']) {
        if (typeof partialData[key] === 'number') {
          directMetrics[key] = partialData[key];
        }
      }

      const nextMetrics = {
        ...existingSeat.metrics,
        ...directMetrics,
        ...(partialData.metrics || {}),
      };

      const hasExplicitStatus =
        typeof partialData.status === 'string' || typeof partialData.alertLevel === 'string';

      const derived =
        partialData.status === 'EMPTY'
          ? {
              status: 'EMPTY',
              alertLevel: 'IDLE',
              aiTriageNote:
                partialData.aiTriageNote ||
                'Waiting bay unoccupied. Optical node in passive presence-detection standby.',
            }
          : hasExplicitStatus
          ? {
              status: partialData.status ?? existingSeat.status,
              alertLevel: partialData.alertLevel ?? existingSeat.alertLevel,
              aiTriageNote: partialData.aiTriageNote ?? existingSeat.aiTriageNote,
            }
          : deriveTriageState(nextMetrics, state.timeWarpMode, existingSeat);

      const updatedSeat = {
        ...existingSeat,
        ...partialData,
        status: derived.status,
        alertLevel: derived.alertLevel,
        aiTriageNote: partialData.aiTriageNote ?? derived.aiTriageNote,
        metrics: nextMetrics,
        lastUpdated: Date.now(),
      };

      return {
        seats: {
          ...state.seats,
          [seatId]: updatedSeat,
        },
      };
    }),

  resetSeatsToDefault: () =>
    set({
      seats: INITIAL_SEATS,
    }),
}));

export default useWaitingRoomStore;
