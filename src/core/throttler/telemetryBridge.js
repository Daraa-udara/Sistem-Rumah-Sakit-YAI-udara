import { publishSeatTelemetry } from '../../services/rtdbService';

const HEARTBEAT_INTERVAL_MS = 1500;

/**
 * Smart Quota Guardrail Throttler for 60 FPS Edge-AI Vision Streams:
 * - Immediate push (0ms delay) whenever `status` or `alertLevel` changes.
 * - Heartbeat push (every 1500ms) while status is unchanged so remote charts stay live
 *   without flooding Firebase Realtime Database.
 */
export function createTelemetryBridge({ defaultSourceNode = 'MOBILE_CCTV', onTransmit } = {}) {
  const seatTracker = new Map();
  let totalPacketsSent = 0;
  let totalBytesSent = 0;

  function pushFrameTelemetry(seatId, telemetry = {}) {
    if (!seatId) return false;

    const nowMs = performance.now();
    const prev = seatTracker.get(seatId) || {
      lastStatus: null,
      lastAlertLevel: null,
      lastPushMs: -Infinity,
    };

    const nextStatus = telemetry.status || 'SAFE';
    const nextAlertLevel = telemetry.alertLevel || 'GREEN';

    const stateChanged =
      nextStatus !== prev.lastStatus || nextAlertLevel !== prev.lastAlertLevel;
    const heartbeatDue = nowMs - prev.lastPushMs >= HEARTBEAT_INTERVAL_MS;

    if (!stateChanged && !heartbeatDue) {
      return false;
    }

    seatTracker.set(seatId, {
      lastStatus: nextStatus,
      lastAlertLevel: nextAlertLevel,
      lastPushMs: nowMs,
    });

    publishSeatTelemetry(seatId, {
      ...telemetry,
      sourceNode: telemetry.sourceNode || defaultSourceNode,
    }).then((res) => {
      totalPacketsSent += 1;
      totalBytesSent += res?.bytes || 320;
      if (typeof onTransmit === 'function') {
        onTransmit({
          seatId,
          immediate: stateChanged,
          transport: res?.transport || 'LOCAL',
          totalPacketsSent,
          totalBytesSent,
        });
      }
    });

    return true;
  }

  function reset(seatId) {
    if (seatId) {
      seatTracker.delete(seatId);
    } else {
      seatTracker.clear();
    }
  }

  function getStats() {
    return {
      totalPacketsSent,
      totalBytesSent,
    };
  }

  return {
    pushFrameTelemetry,
    reset,
    getStats,
  };
}

export default {
  createTelemetryBridge,
  HEARTBEAT_INTERVAL_MS,
};
