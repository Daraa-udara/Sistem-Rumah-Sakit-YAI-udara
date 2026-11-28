import { onValue, ref, set } from 'firebase/database';
import { isRtdbReady, rtdb } from '../config/firebase.config';

const SEATS_PATH = 'waiting_room/seats';
export const LOCAL_SYNC_CHANNEL = 'aegismed_local_sync';

let broadcastChannel = null;

function getLocalBroadcastChannel() {
  if (typeof window === 'undefined' || typeof window.BroadcastChannel === 'undefined') {
    return null;
  }
  if (!broadcastChannel) {
    try {
      broadcastChannel = new window.BroadcastChannel(LOCAL_SYNC_CHANNEL);
    } catch {
      broadcastChannel = null;
    }
  }
  return broadcastChannel;
}

/**
 * Publishes compact (~1KB, Zero-Video Privacy) seat telemetry to Firebase RTDB
 * and simultaneously broadcasts over BroadcastChannel for instant local cross-tab sync.
 */
export async function publishSeatTelemetry(seatId, payload = {}) {
  if (!seatId) return { ok: false, transport: 'NONE' };

  const cleanPayload = {
    id: seatId,
    status: payload.status || 'SAFE',
    alertLevel: payload.alertLevel || 'GREEN',
    postureContext: payload.postureContext || 'NORMAL',
    aiTriageNote: payload.aiTriageNote || '',
    sourceNode: payload.sourceNode || 'MOBILE_CCTV',
    metrics: {
      ear: Number(payload.metrics?.ear ?? 0.3),
      headTiltDeg: Number(payload.metrics?.headTiltDeg ?? 3),
      painScore: Math.round(payload.metrics?.painScore ?? 8),
      eyesClosedSec: Number(payload.metrics?.eyesClosedSec ?? 0),
      chestClutchDetected: Boolean(payload.metrics?.chestClutchDetected),
      luminancePct: Math.round(payload.metrics?.luminancePct ?? 72),
    },
    updatedAt: Date.now(),
  };

  // Always emit on local BroadcastChannel so 2-tab laptop demos sync in <2ms even offline
  const channel = getLocalBroadcastChannel();
  if (channel) {
    try {
      channel.postMessage({
        type: 'SEAT_TELEMETRY',
        seatId,
        payload: cleanPayload,
      });
    } catch {
      // Ignore BroadcastChannel serialization issues
    }
  }

  if (!isRtdbReady || !rtdb) {
    return { ok: true, transport: 'LOCAL_BROADCAST', bytes: JSON.stringify(cleanPayload).length };
  }

  try {
    const seatRef = ref(rtdb, `${SEATS_PATH}/${seatId}`);
    await set(seatRef, cleanPayload);
    return { ok: true, transport: 'FIREBASE_RTDB', bytes: JSON.stringify(cleanPayload).length };
  } catch (err) {
    console.warn('[RTDB publishSeatTelemetry fallback]:', err?.message || err);
    return { ok: false, transport: 'LOCAL_FALLBACK', bytes: JSON.stringify(cleanPayload).length };
  }
}

/**
 * Subscribes to waiting_room/seats in Firebase RTDB (<50ms real-time updates).
 * Returns a clean unsubscribe function.
 */
export function subscribeAllSeats(callback) {
  if (!isRtdbReady || !rtdb || typeof callback !== 'function') {
    return () => {};
  }

  try {
    const allSeatsRef = ref(rtdb, SEATS_PATH);
    const unsubscribe = onValue(
      allSeatsRef,
      (snapshot) => {
        const val = snapshot.val();
        if (val && typeof val === 'object') {
          callback(val);
        }
      },
      (err) => {
        console.warn('[RTDB subscribeAllSeats warning]:', err?.message || err);
      }
    );
    return unsubscribe;
  } catch (err) {
    console.warn('[RTDB subscribeAllSeats init warning]:', err?.message || err);
    return () => {};
  }
}

export default {
  publishSeatTelemetry,
  subscribeAllSeats,
  LOCAL_SYNC_CHANNEL,
};
