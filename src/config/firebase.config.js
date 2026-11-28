import { getApp, getApps, initializeApp } from 'firebase/app';
import { getDatabase } from 'firebase/database';
import { getFirestore } from 'firebase/firestore';

function cleanEnv(val) {
  if (typeof val !== 'string') return '';
  return val.trim().replace(/^["']|["']$/g, '');
}

const rawApiKey = cleanEnv(import.meta.env.VITE_FIREBASE_API_KEY);
const rawDatabaseURL = cleanEnv(import.meta.env.VITE_FIREBASE_DATABASE_URL);

export const firebaseEnvConfig = {
  apiKey: rawApiKey,
  authDomain: cleanEnv(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN),
  databaseURL: rawDatabaseURL,
  projectId: cleanEnv(import.meta.env.VITE_FIREBASE_PROJECT_ID),
  storageBucket: cleanEnv(import.meta.env.VITE_FIREBASE_STORAGE_BUCKET),
  messagingSenderId: cleanEnv(import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID),
  appId: cleanEnv(import.meta.env.VITE_FIREBASE_APP_ID),
};

export const isFirebaseConfigured = Boolean(
  rawApiKey &&
    rawDatabaseURL &&
    !rawApiKey.includes('YOUR_API_KEY') &&
    rawDatabaseURL.startsWith('http')
);

let app = null;
let rtdb = null;
let db = null;

if (isFirebaseConfigured) {
  try {
    app = getApps().length > 0 ? getApp() : initializeApp(firebaseEnvConfig);
    rtdb = getDatabase(app, firebaseEnvConfig.databaseURL);
    db = getFirestore(app);
  } catch (err) {
    console.warn('[WaitingGuard Cloud Init Fallback -> Local Sandbox]:', err?.message || err);
    rtdb = null;
    db = null;
  }
}

export const isRtdbReady = Boolean(isFirebaseConfigured && rtdb);
export const isFirestoreReady = Boolean(isFirebaseConfigured && db);

export { app, rtdb, db };
export default {
  app,
  rtdb,
  db,
  isFirebaseConfigured,
  isRtdbReady,
  isFirestoreReady,
};
