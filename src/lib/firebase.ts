import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { GoogleAuthProvider, getAuth, type Auth } from "firebase/auth";
import { getDatabase, onValue, ref, set, type Database } from "firebase/database";
import {
  addDoc,
  collection,
  getFirestore,
  serverTimestamp,
  type Firestore,
} from "firebase/firestore/lite";
import type { SeatState } from "./types";

function cleanEnv(val: string | undefined): string {
  if (!val) return "";
  return val.trim().replace(/^["']|["']$/g, "");
}

export const firebaseConfig = {
  apiKey: cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_API_KEY),
  authDomain: cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN),
  databaseURL: cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL),
  projectId: cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID),
  storageBucket: cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET),
  messagingSenderId: cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID),
  appId: cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_APP_ID),
  measurementId: cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID),
};

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId || "watchguard-local-sandbox";

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.projectId &&
    !firebaseConfig.apiKey.includes("YOUR_"),
);

export const isRtdbConfigured = Boolean(
  isFirebaseConfigured &&
    firebaseConfig.databaseURL &&
    firebaseConfig.databaseURL.startsWith("http"),
);

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let cachedRtdb: Database | null = null;
let cachedDb: Firestore | null = null;

export function getFirebaseApp(): FirebaseApp | null {
  if (typeof window === "undefined" || !isFirebaseConfigured) return null;
  if (!cachedApp) {
    try {
      cachedApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
    } catch {
      cachedApp = null;
    }
  }
  return cachedApp;
}

export function getFirebaseAuth(): Auth | null {
  const app = getFirebaseApp();
  if (!app) return null;
  if (!cachedAuth) cachedAuth = getAuth(app);
  return cachedAuth;
}

export function createGoogleAuthProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  return provider;
}

function getRtdb(): Database | null {
  if (!isRtdbConfigured) return null;
  const app = getFirebaseApp();
  if (!app) return null;
  if (!cachedRtdb) {
    try {
      cachedRtdb = getDatabase(app, firebaseConfig.databaseURL);
    } catch {
      cachedRtdb = null;
    }
  }
  return cachedRtdb;
}

function getDb(): Firestore | null {
  const app = getFirebaseApp();
  if (!app) return null;
  if (!cachedDb) {
    try {
      cachedDb = getFirestore(app);
    } catch {
      cachedDb = null;
    }
  }
  return cachedDb;
}

// ---------------------------------------------------------------------------
// Smart-Throttled RTDB Sync: 0ms immediate push on status change, 1.5s heartbeat
// ---------------------------------------------------------------------------
const SEATS_PATH = "waiting_room/seats";
const HEARTBEAT_MS = 1500;
const lastPushState = new Map<string, { status: string; at: number }>();

export async function publishSeatTelemetryRtdb(seat: SeatState): Promise<"rtdb" | "local"> {
  const now = Date.now();
  const prev = lastPushState.get(seat.id);
  const statusChanged = !prev || prev.status !== seat.status;
  if (!statusChanged && now - prev.at < HEARTBEAT_MS) {
    return isRtdbConfigured ? "rtdb" : "local";
  }
  lastPushState.set(seat.id, { status: seat.status, at: now });

  const rtdb = getRtdb();
  if (!rtdb) return "local";

  try {
    // Compact zero-video telemetry packet (~450 bytes)
    await set(ref(rtdb, `${SEATS_PATH}/${seat.id}`), {
      id: seat.id,
      status: seat.status,
      alertLevel: seat.alertLevel,
      postureContext: seat.postureContext,
      aiTriageNote: seat.aiTriageNote,
      sourceNode: seat.sourceNode,
      metrics: seat.metrics,
      updatedAt: now,
    });
    return "rtdb";
  } catch {
    return "local";
  }
}

export function subscribeRtdbSeats(
  onRemoteSeats: (seatsMap: Record<string, Partial<SeatState> & { updatedAt?: number }>) => void,
): () => void {
  const rtdb = getRtdb();
  if (!rtdb) return () => {};
  try {
    return onValue(
      ref(rtdb, SEATS_PATH),
      (snap) => {
        const val = snap.val();
        if (val && typeof val === "object") onRemoteSeats(val);
      },
      () => {},
    );
  } catch {
    return () => {};
  }
}

export async function logIncidentToFirestore(incident: {
  seatId: string;
  zone: string;
  patientCode: string;
  status: string;
  responseSec: number;
  outcome: string;
  metrics: SeatState["metrics"];
}): Promise<boolean> {
  const db = getDb();
  if (!db) return false;
  try {
    await addDoc(collection(db, "incident_logs"), {
      ...incident,
      createdAt: serverTimestamp(),
      timestamp: Date.now(),
    });
    return true;
  } catch {
    return false;
  }
}
