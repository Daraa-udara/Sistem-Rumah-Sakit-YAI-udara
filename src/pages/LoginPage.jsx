import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  Clock,
  HeartPulse,
  KeyRound,
  Loader2,
  Mail,
  Monitor,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import useWaitingRoomStore from '../store/useWaitingRoomStore';
import { isFirebaseConfigured, signInWithGoogle } from '../config/firebase';
import MagneticButton from '../components/ui/MagneticButton';
import TiltBentoCard from '../components/ui/TiltBentoCard';

const CAMERA_SEAT_OPTIONS = [
  { id: 'A4', label: 'Seat A4 - Cardiology Priority' },
  { id: 'A5', label: 'Seat A5 - General' },
  { id: 'B2', label: 'Seat B2 - Near Triage' },
  { id: 'A1', label: 'Seat A1 - Cardiology Priority' },
  { id: 'A2', label: 'Seat A2 - Cardiology Priority' },
  { id: 'A3', label: 'Seat A3 - Neurology & Trauma' },
  { id: 'B1', label: 'Seat B1 - General Triage Bay' },
];

export function LoginPage() {
  const {
    timeWarpMode,
    toggleTimeWarpMode,
    setCurrentView,
    loginWithRole,
  } = useWaitingRoomStore();

  const [selectedRole, setSelectedRole] = useState('FRONTDESK');
  const [selectedSeatId, setSelectedSeatId] = useState('A4');
  const [nurseIdOrEmail, setNurseIdOrEmail] = useState('r.wijaya.rn@waitingguard-hospital.org');
  const [securityPin, setSecurityPin] = useState('884920');
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  const handleStaffLoginSubmit = (e) => {
    e.preventDefault();
    setAuthError('');
    loginWithRole({
      role: selectedRole,
      user: nurseIdOrEmail.trim() || 'Charge Nurse R. Wijaya, RN',
      email: nurseIdOrEmail.trim(),
      authProvider: 'HOSPITAL_SSO',
      activeSeatId: selectedSeatId,
      isJudgeBypass: false,
    });
  };

  const handleGoogleSignIn = async () => {
    setAuthError('');
    setIsGoogleLoading(true);
    try {
      const googleUser = await signInWithGoogle();
      loginWithRole({
        role: selectedRole,
        user: googleUser.displayName,
        email: googleUser.email,
        photoURL: googleUser.photoURL,
        uid: googleUser.uid,
        authProvider: 'GOOGLE_FIREBASE',
        activeSeatId: selectedSeatId,
        isJudgeBypass: false,
      });
    } catch (err) {
      if (err?.code === 'auth/popup-closed-by-user') {
        setAuthError('Google sign-in popup was closed before authentication completed.');
      } else if (err?.code === 'auth/unauthorized-domain') {
        setAuthError(
          'This domain is not authorized in Firebase Console (Authentication -> Settings -> Authorized domains).'
        );
      } else {
        setAuthError(
          err?.message || 'Google sign-in failed. Please verify your Firebase .env configuration.'
        );
      }
    } finally {
      setIsGoogleLoading(false);
    }
  };

  const handleJudgeFrontdeskPass = () => {
    setAuthError('');
    loginWithRole({
      role: 'FRONTDESK',
      user: 'Competition Judge — Frontdesk Command',
      authProvider: 'JUDGE_EXPRESS',
      activeSeatId: selectedSeatId,
      isJudgeBypass: true,
    });
  };

  return (
    <div className="min-h-screen bg-medical-grid text-slate-100 flex flex-col justify-between px-6 py-8">
      {/* Top Header Bar */}
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between">
        <button
          type="button"
          onClick={() => setCurrentView('LANDING')}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/75 px-4 py-2 text-xs font-medium text-slate-300 hover:border-cyan-500/50 hover:text-white transition cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4 text-cyan-400" />
          <span>Back to Landing Page</span>
        </button>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={toggleTimeWarpMode}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/75 px-3.5 py-2 font-mono-tech text-xs text-slate-300 hover:border-cyan-500/50 transition cursor-pointer"
          >
            <Clock className="h-3.5 w-3.5 text-cyan-400" />
            <span>TIME-WARP:</span>
            <span
              className={
                timeWarpMode === 'JUDGE_5S'
                  ? 'font-bold text-amber-300'
                  : 'font-bold text-emerald-300'
              }
            >
              {timeWarpMode === 'JUDGE_5S' ? 'JUDGE DEMO (5s)' : 'REAL HOSPITAL (5m)'}
            </span>
          </button>
        </div>
      </div>

      {/* Main Split-Screen Authentication Portal */}
      <div className="mx-auto my-8 w-full max-w-6xl grid grid-cols-1 gap-8 lg:grid-cols-12 items-stretch">
        {/* LEFT PANEL: Device Role & Seat Selector + Judge Express Pass */}
        <div className="lg:col-span-7 flex flex-col justify-between space-y-6">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-950/40 px-3.5 py-1 font-mono-tech text-xs text-cyan-300">
              <HeartPulse className="h-3.5 w-3.5 text-cyan-400" />
              <span>WAITING GUARD • SYSTEM PORTAL</span>
            </div>
            <h1 className="mt-3 font-display text-3xl font-bold text-white sm:text-4xl">
              Select Device Operating Role
            </h1>
            <p className="mt-2 text-sm text-slate-400">
              Configure this browser instance as the central Nurse Frontdesk Command Center or bind
              it as an Edge-AI Smart CCTV Camera Node monitoring a specific waiting room seat.
            </p>
          </div>

          {/* Role Selection Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Role Card 1: Frontdesk Command Center */}
            <TiltBentoCard
              glowColor="cyan"
              maxTilt={5}
              onClick={() => setSelectedRole('FRONTDESK')}
              className={`p-5 cursor-pointer ${
                selectedRole === 'FRONTDESK'
                  ? 'glow-cyan border-cyan-400 bg-cyan-950/25'
                  : 'opacity-80 hover:opacity-100'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/15 border border-cyan-400/40 text-cyan-300">
                  <Monitor className="h-5 w-5" />
                </div>
                {selectedRole === 'FRONTDESK' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-cyan-500/20 px-2.5 py-0.5 font-mono-tech text-[10px] font-bold text-cyan-300">
                    <CheckCircle2 className="h-3 w-3" /> ACTIVE ROLE
                  </span>
                )}
              </div>
              <h3 className="mt-4 font-display text-lg font-bold text-white">
                Frontdesk Command Center
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                For nurse station monitor / laptop — opens full Bento Dashboard, SVG floor map,
                live KaTeX math inspector, and Web Audio Code-Blue alarm console.
              </p>
            </TiltBentoCard>

            {/* Role Card 2: Smart CCTV Camera Node */}
            <TiltBentoCard
              glowColor="emerald"
              maxTilt={5}
              onClick={() => setSelectedRole('CAMERA_NODE')}
              className={`p-5 cursor-pointer ${
                selectedRole === 'CAMERA_NODE'
                  ? 'glow-emerald border-emerald-400 bg-emerald-950/25'
                  : 'opacity-80 hover:opacity-100'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-400/40 text-emerald-300">
                  <Camera className="h-5 w-5" />
                </div>
                {selectedRole === 'CAMERA_NODE' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 font-mono-tech text-[10px] font-bold text-emerald-300">
                    <CheckCircle2 className="h-3 w-3" /> ACTIVE ROLE
                  </span>
                )}
              </div>
              <h3 className="mt-4 font-display text-lg font-bold text-white">
                Smart CCTV Camera Node
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                For smartphone / secondary webcam — turns device into a waiting room AI camera node
                running 60 FPS MediaPipe Face &amp; Pose detection.
              </p>

              {/* Seat Dropdown when Smart CCTV Camera Node is selected */}
              {selectedRole === 'CAMERA_NODE' && (
                <div
                  className="mt-4 border-t border-emerald-500/30 pt-3"
                  onClick={(e) => e.stopPropagation()}
                >
                  <label className="block font-mono-tech text-[10px] uppercase tracking-wider text-emerald-300 mb-1.5">
                    Target Seat Node Assignment:
                  </label>
                  <select
                    value={selectedSeatId}
                    onChange={(e) => setSelectedSeatId(e.target.value)}
                    className="w-full rounded-xl border border-emerald-500/50 bg-slate-950/90 px-3 py-2 font-mono-tech text-xs text-white focus:border-cyan-400 focus:outline-none cursor-pointer"
                  >
                    {CAMERA_SEAT_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id} className="bg-slate-950 text-white">
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </TiltBentoCard>
          </div>

          {/* Competition Judge Express Pass Box (Frontdesk Demo Only; CCTV Mode lives in Dashboard) */}
          <div className="rounded-2xl border-2 border-emerald-400/70 bg-gradient-to-r from-emerald-950/40 via-slate-900/80 to-cyan-950/40 p-5 shadow-[0_0_30px_rgba(16,185,129,0.22)]">
            <div className="flex flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-2 font-mono-tech text-xs font-bold uppercase tracking-wider text-emerald-300">
                  <Sparkles className="h-4 w-4 text-cyan-300" />
                  <span>Competition Judge Express Pass</span>
                </div>
                <p className="text-xs text-slate-300">
                  Instant 1-click access to the Frontdesk Command Dashboard (5s Time-Warp &amp; CCTV
                  controls available directly inside Dashboard).
                </p>
              </div>

              <MagneticButton
                variant="primary"
                onClick={handleJudgeFrontdeskPass}
                className="shrink-0 px-5 py-3 text-xs sm:text-sm"
              >
                <span>⚡ 1-Click Judge Frontdesk Demo</span>
              </MagneticButton>
            </div>
          </div>
        </div>

        {/* RIGHT PANEL: Hospital Staff SSO & Firebase Google Auth UI */}
        <div className="lg:col-span-5">
          <TiltBentoCard glowColor="cyan" disableTilt className="h-full p-6 sm:p-7">
            <form
              onSubmit={handleStaffLoginSubmit}
              className="flex h-full flex-col justify-between space-y-5"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between border-b border-slate-800 pb-4">
                  <div>
                    <span className="font-mono-tech text-[11px] uppercase tracking-wider text-cyan-400">
                      Hospital Staff SSO &amp; Firebase Auth
                    </span>
                    <h2 className="mt-1 font-display text-xl font-bold text-white">
                      Clinical Operator Sign-In
                    </h2>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 font-mono-tech text-[10px] font-semibold ${
                      isFirebaseConfigured
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                    }`}
                  >
                    {isFirebaseConfigured ? 'FIREBASE READY' : 'SETUP .ENV'}
                  </span>
                </div>

                {/* Google Sign-In Primary Button (Firebase Auth) */}
                <div className="pt-1">
                  <MagneticButton
                    type="button"
                    variant="cyan"
                    disabled={isGoogleLoading}
                    onClick={handleGoogleSignIn}
                    className="w-full py-3 text-xs sm:text-sm font-semibold"
                  >
                    {isGoogleLoading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin text-cyan-300" />
                        <span>Connecting to Google Account...</span>
                      </>
                    ) : (
                      <>
                        <svg className="h-4 w-4" viewBox="0 0 24 24">
                          <path
                            fill="#EA4335"
                            d="M12 5c1.6 0 3 .6 4.1 1.7l3.1-3.1C17.3 1.8 14.8 1 12 1 7.4 1 3.5 3.6 1.6 7.4l3.7 2.8C6.2 7.2 8.9 5 12 5z"
                          />
                          <path
                            fill="#4285F4"
                            d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6l3.7 2.9c2.2-2 3.7-5 3.7-8.7z"
                          />
                          <path
                            fill="#FBBC05"
                            d="M5.3 14.8c-.2-.8-.4-1.6-.4-2.5s.2-1.7.4-2.5L1.6 7C.6 9 0 11.2 0 13.5s.6 4.5 1.6 6.5l3.7-2.9z"
                          />
                          <path
                            fill="#34A853"
                            d="M12 24c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3.1 0-5.8-2.1-6.7-5l-3.7 2.8C3.5 20.9 7.4 24 12 24z"
                          />
                        </svg>
                        <span>Sign in with Google (Firebase Auth)</span>
                      </>
                    )}
                  </MagneticButton>
                </div>

                {/* Error Alert if Firebase .env is missing or popup canceled */}
                {authError && (
                  <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/50 bg-rose-950/40 p-3 text-xs text-rose-200">
                    <AlertCircle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
                    <span>{authError}</span>
                  </div>
                )}

                <div className="relative flex items-center justify-center py-1">
                  <div className="w-full border-t border-slate-800" />
                  <span className="bg-slate-900 px-3 font-mono-tech text-[10px] uppercase text-slate-500">
                    OR HOSPITAL STAFF CREDENTIALS
                  </span>
                  <div className="w-full border-t border-slate-800" />
                </div>

                {/* Email / Nurse ID Input */}
                <div>
                  <label className="block font-mono-tech text-xs uppercase tracking-wider text-slate-300">
                    Email / Nurse ID
                  </label>
                  <div className="relative mt-1.5">
                    <Mail className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      value={nurseIdOrEmail}
                      onChange={(e) => setNurseIdOrEmail(e.target.value)}
                      className="w-full rounded-xl border border-slate-800 bg-slate-950/85 py-2.5 pr-4 pl-10 text-sm text-white focus:border-cyan-400 focus:outline-none"
                      placeholder="nurse.id@hospital.org"
                    />
                  </div>
                </div>

                {/* Security PIN Input */}
                <div>
                  <label className="block font-mono-tech text-xs uppercase tracking-wider text-slate-300">
                    Security PIN
                  </label>
                  <div className="relative mt-1.5">
                    <KeyRound className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
                    <input
                      type="password"
                      value={securityPin}
                      onChange={(e) => setSecurityPin(e.target.value)}
                      className="w-full rounded-xl border border-slate-800 bg-slate-950/85 py-2.5 pr-4 pl-10 font-mono-tech text-sm text-white focus:border-cyan-400 focus:outline-none"
                      placeholder="••••••"
                    />
                  </div>
                </div>
              </div>

              {/* Submit Button */}
              <div className="pt-3">
                <MagneticButton type="submit" variant="primary" className="w-full py-3">
                  <ShieldCheck className="h-4 w-4" />
                  <span>
                    Sign In to{' '}
                    {selectedRole === 'FRONTDESK'
                      ? 'Frontdesk Command'
                      : `CCTV Node (${selectedSeatId})`}
                  </span>
                </MagneticButton>
              </div>
            </form>
          </TiltBentoCard>
        </div>
      </div>

      {/* Footer Status Bar */}
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-4 font-mono-tech text-xs text-slate-500">
        <span>WAITING GUARD • FIREBASE GOOGLE AUTHENTICATION READY</span>
        <span>SELECTED MODE: {selectedRole} • BAY: {selectedSeatId}</span>
      </div>
    </div>
  );
}

export default LoginPage;
