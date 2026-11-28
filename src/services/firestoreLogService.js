import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db, isFirestoreReady } from '../config/firebase.config';

const INCIDENT_COLLECTION = 'incident_logs';

/**
 * Persists dispatched/resolved clinical incident records to Cloud Firestore
 * when Firebase is configured; silently resolves in local sandbox mode.
 */
export async function saveIncidentToFirestore(incidentLog = {}) {
  if (!isFirestoreReady || !db) {
    return { saved: false, mode: 'LOCAL_SANDBOX' };
  }

  try {
    const payload = {
      incidentId: incidentLog.id || `INC-${Date.now().toString().slice(-6)}`,
      seatId: incidentLog.seatId || 'A4',
      zone: incidentLog.zone || 'General Observation',
      patientCode: incidentLog.patientCode || 'UNASSIGNED',
      type: incidentLog.type || 'CRITICAL_FAINT',
      status: incidentLog.status || 'DISPATCHED',
      responseTimeSec: Number(incidentLog.responseTimeSec ?? 0),
      metricsSnapshot: incidentLog.metricsSnapshot || null,
      timestamp: incidentLog.timestamp || Date.now(),
      resolvedAt: incidentLog.resolvedAt || null,
      createdAtServer: serverTimestamp(),
    };

    const docRef = await addDoc(collection(db, INCIDENT_COLLECTION), payload);
    return { saved: true, docId: docRef.id, mode: 'CLOUD_FIRESTORE' };
  } catch (err) {
    console.warn('[Firestore saveIncidentToFirestore warning]:', err?.message || err);
    return { saved: false, mode: 'ERROR_FALLBACK' };
  }
}

export default {
  saveIncidentToFirestore,
};
