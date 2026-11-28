import React, { useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import {
  Activity,
  AlertTriangle,
  Camera,
  Clock,
  Cloud,
  HeartPulse,
  History,
  Languages,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  QrCode,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Sun,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import useWaitingRoomStore from '../store/useWaitingRoomStore';
import { isRtdbReady } from '../config/firebase.config';
import { LOCAL_SYNC_CHANNEL, subscribeAllSeats } from '../services/rtdbService';
import {
  generateLiveTriageNote,
  isGeminiConfigured,
} from '../services/geminiTriageService';
import {
  playOrangePainAlert,
  playRedCodeBlue,
  playYellowCheckIn,
  setAlarmMuted,
  stopAlarm,
  unlockAudio,
} from '../core/audio/medicalAlarmSynth';
import { announceAlert, cancelAnnouncement } from '../core/audio/voicePaSystem';
import AnimatedMedicalBackground from '../components/ui/AnimatedMedicalBackground';
import LiveVisionViewport from '../components/dashboard/LiveVisionViewport';
import InteractiveMap from '../components/dashboard/InteractiveMap';
import VitalTelemetry from '../components/dashboard/VitalTelemetry';
import TriageAlertFeed from '../components/dashboard/TriageAlertFeed';
import MathInspector from '../components/dashboard/MathInspector';
import QrPairingModal from '../components/dashboard/QrPairingModal';

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'vision', label: 'Live AI Vision', icon: Camera },
  { id: 'telemetry', label: 'Telemetry & Math', icon: Activity },
  { id: 'incidents', label: 'Incident Log', icon: History },
];

function getTimeGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good Morning';
  if (hour < 18) return 'Good Afternoon';
  return 'Good Evening';
}

function SeatSelectorStrip({ seats, selectedSeatId, onSelect }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs font-medium text-slate-600 dark:text-slate-400 mr-1">
        Active Bay:
      </span>
      {Object.values(seats).map((seat) => {
        const isSelected = seat.id === selectedSeatId;
        const dotColor =
          seat.alertLevel === 'RED'
            ? 'bg-rose-500'
            : seat.alertLevel === 'ORANGE'
            ? 'bg-orange-400'
            : seat.alertLevel === 'YELLOW'
            ? 'bg-amber-400'
            : seat.alertLevel === 'CYAN'
            ? 'bg-cyan-400'
            : seat.alertLevel === 'GREEN'
            ? 'bg-emerald-400'
            : 'bg-slate-400 dark:bg-slate-600';

        return (
          <button
            key={seat.id}
            type="button"
            onClick={() => onSelect(seat.id)}
            className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              isSelected
                ? 'border-cyan-500/70 bg-[#71C9CE]/25 dark:bg-cyan-500/15 text-teal-800 dark:text-cyan-200 shadow-xs'
                : 'border-[#A6E3E9]/80 dark:border-slate-800 bg-white/75 dark:bg-slate-900/60 text-slate-600 dark:text-slate-400 hover:border-cyan-400 dark:hover:border-slate-700 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <span className={`h-2 w-2 rounded-full ${dotColor}`} />
            <span>Seat {seat.id}</span>
          </button>
        );
      })}
    </div>
  );
}

export function CommandCenterPage() {
  const mainRef = useRef(null);

  const seats = useWaitingRoomStore((s) => s.seats);
  const selectedSeatId = useWaitingRoomStore((s) => s.selectedSeatId);
  const session = useWaitingRoomStore((s) => s.session);
  const theme = useWaitingRoomStore((s) => s.theme);
  const paLang = useWaitingRoomStore((s) => s.paLang);
  const timeWarpMode = useWaitingRoomStore((s) => s.timeWarpMode);
  const isAudioMuted = useWaitingRoomStore((s) => s.isAudioMuted);
  const setSelectedSeatId = useWaitingRoomStore((s) => s.setSelectedSeatId);
  const toggleTheme = useWaitingRoomStore((s) => s.toggleTheme);
  const togglePaLang = useWaitingRoomStore((s) => s.togglePaLang);
  const toggleTimeWarpMode = useWaitingRoomStore((s) => s.toggleTimeWarpMode);
  const toggleAudioMute = useWaitingRoomStore((s) => s.toggleAudioMute);
  const updateSeatMetrics = useWaitingRoomStore((s) => s.updateSeatMetrics);
  const ingestRemoteSeatSnapshot = useWaitingRoomStore((s) => s.ingestRemoteSeatSnapshot);
  const resetSeatsToDefault = useWaitingRoomStore((s) => s.resetSeatsToDefault);
  const logout = useWaitingRoomStore((s) => s.logout);

  const [activeTab, setActiveTab] = useState('overview');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);

  const seatList = useMemo(() => Object.values(seats), [seats]);
  const occupiedCount = useMemo(
    () => seatList.filter((s) => s.status !== 'EMPTY').length,
    [seatList]
  );
  const openAlertsCount = useMemo(
    () =>
      seatList.filter((s) =>
        ['RED', 'ORANGE', 'YELLOW'].includes(s.alertLevel)
      ).length,
    [seatList]
  );

  // Sync HTML dark class
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  // Dual Real-Time Sync: Firebase RTDB (<50ms cloud) + BroadcastChannel (<2ms local multi-tab)
  useEffect(() => {
    const unsubRtdb = subscribeAllSeats((remoteSeatsMap) => {
      Object.entries(remoteSeatsMap).forEach(([seatId, payload]) => {
        if (payload && typeof payload === 'object') {
          ingestRemoteSeatSnapshot(seatId, payload);
        }
      });
    });

    let localChannel = null;
    if (typeof window !== 'undefined' && typeof window.BroadcastChannel !== 'undefined') {
      try {
        localChannel = new window.BroadcastChannel(LOCAL_SYNC_CHANNEL);
        localChannel.onmessage = (event) => {
          const data = event?.data;
          if (data?.type === 'SEAT_TELEMETRY' && data.seatId && data.payload) {
            ingestRemoteSeatSnapshot(data.seatId, data.payload);
          }
        };
      } catch {
        localChannel = null;
      }
    }

    return () => {
      unsubRtdb();
      if (localChannel) {
        try {
          localChannel.close();
        } catch {
          // Ignore
        }
      }
    };
  }, [ingestRemoteSeatSnapshot]);

  // Highest-severity active un-dispatched alert (RED > ORANGE > YELLOW)
  const highestActiveSeverity = useMemo(() => {
    if (seatList.some((s) => s.status === 'CRITICAL_FAINT' && !s.nurseDispatched)) {
      return 'RED';
    }
    if (seatList.some((s) => s.status === 'PAIN_DISTRESS' && !s.nurseDispatched)) {
      return 'ORANGE';
    }
    if (seatList.some((s) => s.status === 'SLEEPING_WARNING' && !s.nurseDispatched)) {
      return 'YELLOW';
    }
    return null;
  }, [seatList]);

  // Track seat status escalations -> Trigger Bilingual Voice PA + Live Gemini Flash Triage Note
  const prevSeatStatusesRef = useRef(null);
  useEffect(() => {
    if (!prevSeatStatusesRef.current) {
      const initialMap = {};
      Object.values(seats).forEach((s) => {
        initialMap[s.id] = s.status;
      });
      prevSeatStatusesRef.current = initialMap;
      return;
    }

    const prevMap = prevSeatStatusesRef.current;
    Object.values(seats).forEach((seat) => {
      const prevStatus = prevMap[seat.id];
      const nextStatus = seat.status;

      if (
        prevStatus !== nextStatus &&
        (nextStatus === 'CRITICAL_FAINT' ||
          nextStatus === 'PAIN_DISTRESS' ||
          nextStatus === 'SLEEPING_WARNING')
      ) {
        announceAlert({
          seatId: seat.id,
          zone: seat.zone,
          status: nextStatus,
          lang: paLang,
          isMuted: isAudioMuted,
        });

        // Async Gemini 2.5 Flash live triage synthesis (non-blocking)
        if (isGeminiConfigured) {
          generateLiveTriageNote(seat.id, seat.metrics, nextStatus).then((geminiNote) => {
            if (geminiNote) {
              updateSeatMetrics(seat.id, { aiTriageNote: geminiNote });
            }
          });
        }
      }

      prevMap[seat.id] = nextStatus;
    });
  }, [seats, paLang, isAudioMuted, updateSeatMetrics]);

  // Unlock Web Audio on first user interaction
  useEffect(() => {
    const handleGesture = () => unlockAudio();
    window.addEventListener('pointerdown', handleGesture, { passive: true });
    window.addEventListener('keydown', handleGesture, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', handleGesture);
      window.removeEventListener('keydown', handleGesture);
    };
  }, []);

  // Centralized Web Audio API Alarm Controller
  useEffect(() => {
    setAlarmMuted(isAudioMuted);

    if (isAudioMuted || !highestActiveSeverity) {
      stopAlarm();
      if (isAudioMuted) cancelAnnouncement();
      return;
    }

    if (highestActiveSeverity === 'RED') {
      playRedCodeBlue(false);
    } else if (highestActiveSeverity === 'ORANGE') {
      playOrangePainAlert(false);
    } else if (highestActiveSeverity === 'YELLOW') {
      playYellowCheckIn(false);
    }
  }, [highestActiveSeverity, isAudioMuted]);

  useEffect(() => {
    return () => {
      stopAlarm();
      cancelAnnouncement();
    };
  }, []);

  useGSAP(
    () => {
      gsap.from('.calm-reveal', {
        y: 12,
        opacity: 0,
        duration: 0.38,
        stagger: 0.055,
        ease: 'power2.out',
        clearProps: 'transform,opacity',
      });
    },
    { scope: mainRef, dependencies: [activeTab] }
  );

  const handleToggleAudio = () => {
    if (isAudioMuted) {
      unlockAudio();
    } else {
      stopAlarm();
      cancelAnnouncement();
    }
    toggleAudioMute();
  };

  const handleLogout = () => {
    stopAlarm();
    cancelAnnouncement();
    logout();
  };

  const handleNavClick = (tabId) => {
    setActiveTab(tabId);
    setIsMobileMenuOpen(false);
  };

  const operatorName = session?.user || 'Charge Nurse R. Wijaya';
  const shortName = operatorName.split(' ')[0] === 'Competition' ? 'Judge' : operatorName;

  const statusMeta =
    highestActiveSeverity === 'RED'
      ? {
          text: 'Code Blue Active',
          dot: 'bg-rose-500 animate-ping',
          pill: 'bg-rose-100/90 dark:bg-rose-500/10 border-rose-300 dark:border-rose-500/35 text-rose-700 dark:text-rose-300',
        }
      : highestActiveSeverity === 'ORANGE'
      ? {
          text: 'Pain Distress Alert',
          dot: 'bg-orange-500 animate-pulse',
          pill: 'bg-orange-100/90 dark:bg-orange-500/10 border-orange-300 dark:border-orange-500/35 text-orange-700 dark:text-orange-300',
        }
      : highestActiveSeverity === 'YELLOW'
      ? {
          text: 'Sleep Check-In Queued',
          dot: 'bg-amber-500',
          pill: 'bg-amber-100/90 dark:bg-amber-500/10 border-amber-300 dark:border-amber-500/35 text-amber-800 dark:text-amber-300',
        }
      : {
          text: 'All Bays Nominal',
          dot: 'bg-emerald-500',
          pill: 'bg-emerald-100/90 dark:bg-emerald-500/10 border-emerald-300 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300',
        };

  const SidebarContent = () => (
    <div className="flex h-full w-64 flex-col border-r border-[#A6E3E9]/70 dark:border-slate-800/80 bg-[#CBF1F5]/80 dark:bg-[#080D18]/90 backdrop-blur-xl p-5 text-slate-700 dark:text-slate-200 transition-colors duration-300">
      {/* Brand Header */}
      <button
        type="button"
        onClick={() => handleNavClick('overview')}
        className="flex items-center gap-3 px-2 py-2.5 mb-5 text-left cursor-pointer group"
      >
        <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-[#71C9CE] to-teal-500 dark:from-cyan-400 dark:to-teal-500 text-white dark:text-slate-950 shadow-md shadow-[#71C9CE]/30 dark:shadow-cyan-500/20 group-hover:scale-105 transition-transform">
          <HeartPulse className="h-5 w-5" />
        </div>
        <div>
          <span className="block font-display text-lg font-bold tracking-tight text-slate-800 dark:text-white">
            Waiting Guard
          </span>
          <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-teal-600 dark:text-cyan-400">
            {isRtdbReady ? 'Cloud Sync: Live' : 'Local Sandbox Mode'}
          </span>
        </div>
      </button>

      {/* Prominent QR Mobile CCTV Pairing Button */}
      <button
        type="button"
        onClick={() => {
          setIsMobileMenuOpen(false);
          setIsQrModalOpen(true);
        }}
        className="mb-4 w-full flex items-center justify-center gap-2 rounded-2xl border border-cyan-500/50 bg-gradient-to-r from-[#71C9CE]/25 to-teal-500/20 dark:from-cyan-500/20 dark:to-teal-500/15 px-3.5 py-2.5 text-xs font-bold text-teal-900 dark:text-cyan-200 hover:border-cyan-400 transition cursor-pointer shadow-xs"
      >
        <QrCode className="h-4 w-4 text-teal-700 dark:text-cyan-400" />
        <span>📱 Pair Mobile CCTV (QR)</span>
      </button>

      {/* Navigation List */}
      <nav className="flex-1 space-y-1.5">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          const showBadge =
            (item.id === 'overview' || item.id === 'incidents') && openAlertsCount > 0;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              className={`w-full flex items-center justify-between gap-3 px-4 py-3 rounded-2xl text-sm transition-all duration-200 cursor-pointer ${
                isActive
                  ? 'bg-[#71C9CE] dark:bg-cyan-500/15 text-white dark:text-cyan-200 font-bold dark:font-semibold shadow-md shadow-[#71C9CE]/25 dark:shadow-cyan-500/10 border border-transparent dark:border-cyan-400/40'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-[#A6E3E9]/45 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100 font-medium border border-transparent'
              }`}
            >
              <span className="flex items-center gap-3">
                <Icon
                  className={`h-[18px] w-[18px] ${
                    isActive
                      ? 'text-white dark:text-cyan-400'
                      : 'text-slate-500 dark:text-slate-500'
                  }`}
                />
                <span>{item.label}</span>
              </span>

              {showBadge && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    isActive
                      ? 'bg-white/25 text-white dark:bg-rose-500/25 dark:text-rose-200'
                      : highestActiveSeverity === 'RED'
                      ? 'bg-rose-500/20 text-rose-700 dark:text-rose-300'
                      : highestActiveSeverity === 'ORANGE'
                      ? 'bg-orange-500/20 text-orange-700 dark:text-orange-300'
                      : 'bg-amber-500/20 text-amber-800 dark:text-amber-300'
                  }`}
                >
                  {openAlertsCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Compact Quick System Toggles */}
      <div className="mb-4 space-y-1 rounded-2xl border border-[#A6E3E9]/70 dark:border-slate-800/80 bg-white/60 dark:bg-slate-900/50 p-2.5">
        <button
          type="button"
          onClick={toggleTheme}
          className="w-full flex items-center justify-between rounded-xl px-2.5 py-1.5 text-xs hover:bg-white/80 dark:hover:bg-slate-800/70 transition cursor-pointer"
        >
          <span className="flex items-center gap-2 text-slate-600 dark:text-slate-400 font-medium">
            {theme === 'dark' ? (
              <Moon className="h-3.5 w-3.5 text-cyan-400" />
            ) : (
              <Sun className="h-3.5 w-3.5 text-amber-500" />
            )}
            <span>Appearance</span>
          </span>
          <span className="font-mono-tech font-semibold text-teal-700 dark:text-cyan-300">
            {theme === 'dark' ? 'Dark' : 'Light'}
          </span>
        </button>

        <button
          type="button"
          onClick={togglePaLang}
          className="w-full flex items-center justify-between rounded-xl px-2.5 py-1.5 text-xs hover:bg-white/80 dark:hover:bg-slate-800/70 transition cursor-pointer"
        >
          <span className="flex items-center gap-2 text-slate-600 dark:text-slate-400 font-medium">
            <Languages className="h-3.5 w-3.5 text-teal-600 dark:text-cyan-400" />
            <span>Voice PA</span>
          </span>
          <span className="font-mono-tech font-semibold text-teal-700 dark:text-cyan-300">
            {paLang === 'id-ID' ? 'PA: ID' : 'PA: EN'}
          </span>
        </button>

        <button
          type="button"
          onClick={toggleTimeWarpMode}
          className="w-full flex items-center justify-between rounded-xl px-2.5 py-1.5 text-xs hover:bg-white/80 dark:hover:bg-slate-800/70 transition cursor-pointer"
        >
          <span className="flex items-center gap-2 text-slate-600 dark:text-slate-400 font-medium">
            <Clock className="h-3.5 w-3.5 text-teal-600 dark:text-cyan-400" />
            <span>Sleep Limit</span>
          </span>
          <span
            className={`font-mono-tech font-semibold ${
              timeWarpMode === 'JUDGE_5S'
                ? 'text-amber-600 dark:text-amber-300'
                : 'text-emerald-600 dark:text-emerald-300'
            }`}
          >
            {timeWarpMode === 'JUDGE_5S' ? 'Judge 5s' : 'Real 5m'}
          </span>
        </button>

        <button
          type="button"
          onClick={handleToggleAudio}
          className="w-full flex items-center justify-between rounded-xl px-2.5 py-1.5 text-xs hover:bg-white/80 dark:hover:bg-slate-800/70 transition cursor-pointer"
        >
          <span className="flex items-center gap-2 text-slate-600 dark:text-slate-400 font-medium">
            {isAudioMuted ? (
              <VolumeX className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
            ) : (
              <Volume2 className="h-3.5 w-3.5 text-teal-600 dark:text-cyan-400" />
            )}
            <span>Audio &amp; PA</span>
          </span>
          <span
            className={`font-mono-tech font-semibold ${
              isAudioMuted
                ? 'text-slate-400 dark:text-slate-500'
                : 'text-teal-700 dark:text-cyan-300'
            }`}
          >
            {isAudioMuted ? 'Muted' : 'Active'}
          </span>
        </button>
      </div>

      {/* User Profile & Logout Footer */}
      <div className="border-t border-[#A6E3E9]/60 dark:border-slate-800/80 pt-3.5 space-y-2">
        <div className="flex items-center gap-3 rounded-2xl border border-white/80 dark:border-slate-800/80 bg-white/75 dark:bg-slate-900/60 p-2.5 shadow-xs">
          {session?.photoURL ? (
            <img
              src={session.photoURL}
              alt={operatorName}
              referrerPolicy="no-referrer"
              className="h-9 w-9 rounded-full object-cover border-2 border-[#71C9CE] dark:border-cyan-400/50 shrink-0"
            />
          ) : (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#71C9CE]/20 dark:bg-cyan-500/15 border border-[#71C9CE] dark:border-cyan-400/40 font-display text-xs font-bold text-teal-700 dark:text-cyan-300">
              {operatorName.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-bold text-slate-800 dark:text-slate-100">
              {operatorName}
            </p>
            <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
              {session?.isJudgeBypass ? 'Judge Express Pass' : 'Frontdesk Officer'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-700 dark:hover:text-rose-300 transition text-xs font-semibold cursor-pointer"
        >
          <LogOut className="h-4 w-4" />
          <span>Log Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen relative flex font-sans text-slate-800 dark:text-slate-100 selection:bg-cyan-500/30 transition-colors duration-300 no-print">
      {/* Moving Medical Background */}
      <AnimatedMedicalBackground
        alertLevel={highestActiveSeverity || 'GREEN'}
        theme={theme}
        subtle
      />

      {/* Mobile Drawer Backdrop */}
      {isMobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 dark:bg-black/60 backdrop-blur-xs lg:hidden"
          onClick={() => setIsMobileMenuOpen(false)}
        />
      )}

      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block fixed inset-y-0 left-0 z-50">
        <SidebarContent />
      </aside>

      {/* Mobile Slide-Over Sidebar */}
      <div
        className={`fixed inset-y-0 left-0 z-50 transform transition-transform duration-300 ease-in-out lg:hidden ${
          isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <SidebarContent />
      </div>

      {/* Main Content Area */}
      <div className="relative z-10 flex-1 lg:ml-64 flex flex-col min-h-screen overflow-x-hidden">
        {/* Mobile Header Bar */}
        <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between border-b border-[#A6E3E9]/70 dark:border-slate-800/80 bg-[#CBF1F5]/85 dark:bg-[#080D18]/90 px-4 py-3.5 backdrop-blur-md">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#71C9CE] to-teal-500 text-white">
              <HeartPulse className="h-4 w-4" />
            </div>
            <span className="font-display text-sm font-bold text-slate-800 dark:text-white">
              Waiting Guard
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIsQrModalOpen(true)}
              className="rounded-xl p-2 text-teal-700 dark:text-cyan-300 hover:bg-[#A6E3E9]/40 dark:hover:bg-slate-800 transition cursor-pointer"
              aria-label="Pair Mobile CCTV"
            >
              <QrCode className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="rounded-xl p-2 text-slate-700 dark:text-slate-300 hover:bg-[#A6E3E9]/40 dark:hover:bg-slate-800 transition cursor-pointer"
              aria-label="Toggle Theme"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen((prev) => !prev)}
              className="rounded-xl p-2 text-slate-700 dark:text-slate-300 hover:bg-[#A6E3E9]/40 dark:hover:bg-slate-800 transition cursor-pointer"
              aria-label="Toggle Menu"
            >
              {isMobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </header>

        {/* Spacious Page Container */}
        <main ref={mainRef} className="mx-auto w-full max-w-6xl px-5 py-7 sm:px-8 lg:py-9">
          {/* Top Command Strip (Cloud Sync + Pair QR + PA Lang + Time-Warp + Theme + Reset) */}
          <div className="mb-7 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#A6E3E9]/70 dark:border-slate-800/80 bg-white/70 dark:bg-slate-900/55 px-4 py-2.5 backdrop-blur-xl shadow-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono-tech text-[10.5px] font-bold ${
                  isRtdbReady
                    ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300'
                }`}
              >
                <Cloud className="h-3 w-3" />
                <span>{isRtdbReady ? 'CLOUD SYNC: LIVE' : 'LOCAL SANDBOX MODE'}</span>
              </span>

              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${statusMeta.pill}`}
              >
                <span className={`h-2 w-2 rounded-full ${statusMeta.dot}`} />
                <span>{statusMeta.text}</span>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setIsQrModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#71C9CE] to-teal-500 dark:from-cyan-500 dark:to-teal-500 px-3 py-1.5 text-xs font-bold text-white dark:text-slate-950 shadow-xs hover:opacity-95 transition cursor-pointer"
              >
                <QrCode className="h-3.5 w-3.5" />
                <span>📱 Pair Mobile CCTV (QR)</span>
              </button>

              <button
                type="button"
                onClick={togglePaLang}
                title="Switch Bilingual Hospital Voice PA Intercom Language"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#A6E3E9] dark:border-slate-700 bg-white/85 dark:bg-slate-800/80 px-2.5 py-1.5 font-mono-tech text-[11px] font-bold text-teal-800 dark:text-cyan-300 hover:border-cyan-400 transition cursor-pointer"
              >
                <Languages className="h-3.5 w-3.5" />
                <span>{paLang === 'id-ID' ? 'PA: ID' : 'PA: EN'}</span>
              </button>

              <button
                type="button"
                onClick={toggleTimeWarpMode}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#A6E3E9] dark:border-slate-700 bg-white/85 dark:bg-slate-800/80 px-2.5 py-1.5 font-mono-tech text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:border-cyan-400 transition cursor-pointer"
              >
                <Clock className="h-3.5 w-3.5 text-teal-600 dark:text-cyan-400" />
                <span>{timeWarpMode === 'JUDGE_5S' ? '5s' : '5m'}</span>
              </button>

              <button
                type="button"
                onClick={handleToggleAudio}
                className="inline-flex items-center gap-1 rounded-xl border border-[#A6E3E9] dark:border-slate-700 bg-white/85 dark:bg-slate-800/80 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-cyan-400 transition cursor-pointer"
                title="Mute / Unmute Medical Alarm & Voice PA"
              >
                {isAudioMuted ? (
                  <VolumeX className="h-3.5 w-3.5 text-slate-400" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5 text-teal-600 dark:text-cyan-400" />
                )}
              </button>
            </div>
          </div>

          {/* TAB 1: OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-8">
              <div className="calm-reveal flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-800 dark:text-white">
                    {getTimeGreeting()},{' '}
                    <span className="bg-gradient-to-r from-[#0891b2] to-teal-500 dark:from-cyan-300 dark:to-teal-400 bg-clip-text text-transparent">
                      {shortName}
                    </span>
                  </h1>
                  <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                    Monitor all 12 waiting room bays in real time powered by Google MediaPipe, Firebase &amp; Gemini Flash.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={resetSeatsToDefault}
                  className="self-start sm:self-auto inline-flex items-center gap-2 rounded-2xl border border-[#A6E3E9] dark:border-slate-800 bg-white/80 dark:bg-slate-900/70 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:border-cyan-400 dark:hover:border-slate-700 transition cursor-pointer backdrop-blur-md shadow-xs"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-teal-600 dark:text-cyan-400" />
                  <span>Reset Demo</span>
                </button>
              </div>

              {/* Top Metric Cards + Primary CTA */}
              <div className="calm-reveal grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-3xl border border-[#A6E3E9]/80 dark:border-slate-800/80 bg-white/75 dark:bg-slate-900/60 p-6 backdrop-blur-xl shadow-xs flex flex-col justify-between">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-400">
                    <span className="flex items-center gap-2">
                      <AlertTriangle
                        className={`h-4 w-4 ${
                          openAlertsCount > 0
                            ? 'text-rose-500 dark:text-rose-400'
                            : 'text-emerald-500 dark:text-emerald-400'
                        }`}
                      />
                      Active Alerts
                    </span>
                    <span className="rounded-lg bg-[#E3FDFD] dark:bg-slate-800/80 px-2 py-0.5 text-[10px] text-slate-600 dark:text-slate-300">
                      Live
                    </span>
                  </div>
                  <div className="mt-4">
                    <p className="font-display text-3xl font-bold text-slate-800 dark:text-white">
                      {openAlertsCount}
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {openAlertsCount > 0
                        ? 'Frontdesk triage attention required'
                        : 'All waiting room patients stable'}
                    </p>
                  </div>
                </div>

                <div className="rounded-3xl border border-[#A6E3E9]/80 dark:border-slate-800/80 bg-white/75 dark:bg-slate-900/60 p-6 backdrop-blur-xl shadow-xs flex flex-col justify-between">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-400">
                    <span className="flex items-center gap-2">
                      <Users className="h-4 w-4 text-teal-600 dark:text-cyan-400" />
                      Monitored Bays
                    </span>
                    <span className="rounded-lg bg-[#E3FDFD] dark:bg-slate-800/80 px-2 py-0.5 text-[10px] text-slate-600 dark:text-slate-300">
                      60 FPS
                    </span>
                  </div>
                  <div className="mt-4">
                    <p className="font-display text-3xl font-bold text-slate-800 dark:text-white">
                      {occupiedCount}
                      <span className="text-lg font-medium text-slate-400 dark:text-slate-500">
                        {' '}
                        / {seatList.length}
                      </span>
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Selected target:{' '}
                      <span className="font-semibold text-teal-700 dark:text-cyan-300">
                        Seat {selectedSeatId}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="rounded-3xl border border-[#A6E3E9]/80 dark:border-slate-800/80 bg-white/75 dark:bg-slate-900/60 p-6 backdrop-blur-xl shadow-xs flex flex-col justify-between">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-400">
                    <span className="flex items-center gap-2">
                      <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                      Zero-Video Sync
                    </span>
                    <span className="rounded-lg bg-emerald-100 dark:bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                      ~1 KB JSON
                    </span>
                  </div>
                  <div className="mt-4">
                    <p className="font-display text-2xl font-bold text-emerald-600 dark:text-emerald-300">
                      99.8% Saved
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Phone-Lookdown Guard &amp; SBAR AI active
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleNavClick('vision')}
                  className="group rounded-3xl bg-gradient-to-br from-[#71C9CE] to-teal-500 dark:from-cyan-500 dark:to-teal-500 hover:from-teal-500 hover:to-[#71C9CE] dark:hover:from-cyan-400 dark:hover:to-teal-400 p-6 text-left text-white dark:text-slate-950 shadow-lg shadow-[#71C9CE]/30 dark:shadow-cyan-500/20 transition-all duration-200 hover:scale-[1.015] active:scale-[0.99] flex flex-col justify-between cursor-pointer"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/25 dark:bg-slate-950/15 backdrop-blur-xs">
                    <Camera className="h-5 w-5 text-white dark:text-slate-950" />
                  </div>
                  <div className="mt-4">
                    <p className="font-display text-base font-bold">Open 2x2 CCTV &amp; AI</p>
                    <p className="mt-0.5 text-xs font-medium text-white/85 dark:text-slate-950/75">
                      Single Focus, 2x2 Wall &amp; Webcam →
                    </p>
                  </div>
                </button>
              </div>

              {/* Spacious Full-Width 12-Bay Hospital Waiting Room Map */}
              <div className="calm-reveal">
                <InteractiveMap />
              </div>

              {/* Clean 2-Column Row Below: Active Triage Alerts + Live Vital Monitor */}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
                <div className="calm-reveal lg:col-span-6 min-w-0">
                  <TriageAlertFeed />
                </div>
                <div className="calm-reveal lg:col-span-6 min-w-0">
                  <VitalTelemetry />
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: LIVE AI VISION */}
          {activeTab === 'vision' && (
            <div className="space-y-6">
              <div className="calm-reveal flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <div className="inline-flex items-center gap-2 rounded-full border border-[#A6E3E9] dark:border-cyan-500/30 bg-[#CBF1F5]/80 dark:bg-cyan-500/10 px-3.5 py-1 text-xs font-semibold text-teal-700 dark:text-cyan-300 mb-2.5">
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>60 FPS Edge-AI • Single Focus &amp; 2x2 CCTV Wall</span>
                  </div>
                  <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-800 dark:text-white">
                    Live AI Vision Monitor
                  </h1>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                    Equipped with Anti-False Positive Phone-Lookdown Filter &amp; Live Ambient Luminance Meter.
                  </p>
                </div>
              </div>

              <div className="calm-reveal">
                <SeatSelectorStrip
                  seats={seats}
                  selectedSeatId={selectedSeatId}
                  onSelect={setSelectedSeatId}
                />
              </div>

              <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
                <div className="calm-reveal xl:col-span-8 min-w-0">
                  <LiveVisionViewport />
                </div>
                <div className="calm-reveal xl:col-span-4 min-w-0">
                  <TriageAlertFeed />
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: TELEMETRY & MATH */}
          {activeTab === 'telemetry' && (
            <div className="space-y-6">
              <div className="calm-reveal">
                <div className="inline-flex items-center gap-2 rounded-full border border-emerald-300 dark:border-emerald-500/30 bg-emerald-100/80 dark:bg-emerald-500/10 px-3.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 mb-2.5">
                  <Activity className="h-3.5 w-3.5" />
                  <span>Biometric Analytics</span>
                </div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-800 dark:text-white">
                  Vital Telemetry &amp; Clinical Math
                </h1>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  Real-time biometric waveforms paired with live KaTeX EAR &amp; head-slump angle equations.
                </p>
              </div>

              <div className="calm-reveal">
                <SeatSelectorStrip
                  seats={seats}
                  selectedSeatId={selectedSeatId}
                  onSelect={setSelectedSeatId}
                />
              </div>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
                <div className="calm-reveal lg:col-span-7 min-w-0">
                  <VitalTelemetry />
                </div>
                <div className="calm-reveal lg:col-span-5 min-w-0">
                  <MathInspector />
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: INCIDENT LOG */}
          {activeTab === 'incidents' && (
            <div className="space-y-6">
              <div className="calm-reveal flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <div className="inline-flex items-center gap-2 rounded-full border border-rose-300 dark:border-rose-500/30 bg-rose-100/80 dark:bg-rose-500/10 px-3.5 py-1 text-xs font-semibold text-rose-700 dark:text-rose-300 mb-2.5">
                    <History className="h-3.5 w-3.5" />
                    <span>Clinical Audit Trail &amp; SBAR Export</span>
                  </div>
                  <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-800 dark:text-white">
                    Triage Alerts, SBAR &amp; SLA Analytics
                  </h1>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                    Manage active clinical escalations, export A4 SBAR PDF handoff reports, and track MTTA metrics.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={resetSeatsToDefault}
                  className="self-start sm:self-auto inline-flex items-center gap-2 rounded-2xl border border-[#A6E3E9] dark:border-slate-800 bg-white/80 dark:bg-slate-900/70 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:border-cyan-400 dark:hover:border-slate-700 transition cursor-pointer backdrop-blur-md shadow-xs"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-teal-600 dark:text-cyan-400" />
                  <span>Reset Baseline</span>
                </button>
              </div>

              <div className="calm-reveal">
                <TriageAlertFeed expanded />
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Wireless Mobile CCTV QR Pairing Modal */}
      <QrPairingModal isOpen={isQrModalOpen} onClose={() => setIsQrModalOpen(false)} />
    </div>
  );
}

export default CommandCenterPage;
