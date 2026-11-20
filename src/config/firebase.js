import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAnalytics, isSupported as isAnalyticsSupported } from 'firebase/analytics';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
} from 'firebase/auth';

const firebaseConfig = {
  apiKey:
    import.meta.env.VITE_FIREBASE_API_KEY ||
    'AIzaSyBEu5VRlLZW12XAQm00P1c-krfH2FkuusA',
  authDomain:
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ||
    'sistemrumasakityai.firebaseapp.com',
  databaseURL:
    import.meta.env.VITE_FIREBASE_DATABASE_URL ||
    'https://sistemrumasakityai-default-rtdb.firebaseio.com',
  projectId:
    import.meta.env.VITE_FIREBASE_PROJECT_ID ||
    'sistemrumasakityai',
  storageBucket:
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ||
    'sistemrumasakityai.firebasestorage.app',
  messagingSenderId:
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID ||
    '628698139037',
  appId:
    import.meta.env.VITE_FIREBASE_APP_ID ||
    '1:628698139037:web:82071e0451d4d4c3f88774',
  measurementId:
    import.meta.env.VITE_FIREBASE_MEASUREMENT_ID ||
    'G-XPFLX8DEZ1',
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.authDomain &&
    firebaseConfig.projectId &&
    !firebaseConfig.apiKey.includes('YOUR_API_KEY')
);

let app = null;
let auth = null;
let googleProvider = null;
let analytics = null;

if (isFirebaseConfigured) {
  try {
    app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
    auth = getAuth(app);
    googleProvider = new GoogleAuthProvider();
    googleProvider.setCustomParameters({
      prompt: 'select_account',
    });

    if (typeof window !== 'undefined') {
      isAnalyticsSupported()
        .then((supported) => {
          if (supported) {
            analytics = getAnalytics(app);
          }
        })
        .catch(() => {});
    }
  } catch (err) {
    console.error('[WaitingGuard Firebase Init Error]:', err);
  }
}

export async function signInWithGoogle() {
  if (!isFirebaseConfigured || !auth || !googleProvider) {
    throw new Error(
      'Firebase configuration is not active. Please check your credentials in the .env file.'
    );
  }

  const result = await signInWithPopup(auth, googleProvider);
  const user = result.user;

  return {
    uid: user.uid,
    displayName: user.displayName || user.email || 'Google Clinician',
    email: user.email || '',
    photoURL: user.photoURL || '',
  };
}

export async function logoutFirebase() {
  if (auth) {
    try {
      await signOut(auth);
    } catch (err) {
      console.warn('[WaitingGuard Firebase SignOut Warning]:', err);
    }
  }
}

export { app, auth, googleProvider, analytics, firebaseConfig };
