import type { PaLanguage, SeatStatus } from "./types";

/**
 * AegisMed WaitingGuard — Pure Web Audio API Clinical Alarm Synthesizer
 * + Bilingual Web Speech PA Intercom (EN / ID). Zero external audio files.
 */

type AlarmTier = "YELLOW" | "ORANGE" | "RED" | null;

let audioCtx: AudioContext | null = null;
let activeIntervalId: number | null = null;
const activeNodes = new Set<AudioNode>();
let activeTier: AlarmTier = null;
let mutedState = false;

const PA_COOLDOWN_MS = 18_000;
const lastSpokenMap = new Map<string, number>();

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!audioCtx) {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      audioCtx = new AudioCtx();
    } catch {
      return null;
    }
  }
  return audioCtx;
}

export function unlockAudio(): void {
  const ctx = getAudioContext();
  if (ctx && ctx.state === "suspended") {
    void ctx.resume().catch(() => {});
  }
}

export function setAlarmMuted(isMuted: boolean): void {
  mutedState = Boolean(isMuted);
  if (mutedState) {
    stopAlarm();
    cancelAnnouncement();
  }
}

function trackNode<T extends AudioNode>(node: T): T {
  activeNodes.add(node);
  return node;
}

function releaseAllActiveNodes(): void {
  for (const node of activeNodes) {
    try {
      if ("stop" in node && typeof (node as OscillatorNode).stop === "function") {
        (node as OscillatorNode).stop();
      }
    } catch {
      // Already stopped
    }
    try {
      node.disconnect();
    } catch {
      // Already disconnected
    }
  }
  activeNodes.clear();
}

export function stopAlarm(): void {
  if (activeIntervalId !== null && typeof window !== "undefined") {
    window.clearInterval(activeIntervalId);
    activeIntervalId = null;
  }
  activeTier = null;
  releaseAllActiveNodes();
}

function ensureReadyContext(overrideMuted: boolean): AudioContext | null {
  if (mutedState || overrideMuted) {
    stopAlarm();
    return null;
  }
  const ctx = getAudioContext();
  if (!ctx) return null;
  if (ctx.state === "suspended") void ctx.resume().catch(() => {});
  return ctx;
}

function pulseYellowChime(ctx: AudioContext): void {
  const t0 = ctx.currentTime + 0.02;
  const tones = [
    { freq: 660, start: t0, dur: 0.26, peak: 0.09 },
    { freq: 880, start: t0 + 0.22, dur: 0.38, peak: 0.1 },
  ];
  for (const { freq, start, dur, peak } of tones) {
    const osc = trackNode(ctx.createOscillator());
    const gain = trackNode(ctx.createGain());
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(peak, start + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.onended = () => {
      activeNodes.delete(osc);
      activeNodes.delete(gain);
    };
    osc.start(start);
    osc.stop(start + dur + 0.03);
  }
}

function pulseOrangePain(ctx: AudioContext): void {
  const t0 = ctx.currentTime + 0.02;
  for (let i = 0; i < 3; i += 1) {
    const start = t0 + i * 0.18;
    const dur = 0.12;
    const osc = trackNode(ctx.createOscillator());
    const filter = trackNode(ctx.createBiquadFilter());
    const gain = trackNode(ctx.createGain());
    osc.type = "triangle";
    osc.frequency.setValueAtTime(780, start);
    osc.frequency.linearRampToValueAtTime(830, start + dur);
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(2200, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(0.11, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.onended = () => {
      activeNodes.delete(osc);
      activeNodes.delete(filter);
      activeNodes.delete(gain);
    };
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }
}

function pulseRedCodeBlue(ctx: AudioContext): void {
  const t0 = ctx.currentTime + 0.02;
  const bursts = [
    { start: t0, f1: 980, f2: 1280, dur: 0.22 },
    { start: t0 + 0.26, f1: 1280, f2: 980, dur: 0.24 },
  ];
  for (const { start, f1, f2, dur } of bursts) {
    const oscA = trackNode(ctx.createOscillator());
    const oscB = trackNode(ctx.createOscillator());
    const filter = trackNode(ctx.createBiquadFilter());
    const gain = trackNode(ctx.createGain());
    oscA.type = "sawtooth";
    oscA.frequency.setValueAtTime(f1, start);
    oscA.frequency.linearRampToValueAtTime(f2, start + dur);
    oscB.type = "triangle";
    oscB.frequency.setValueAtTime(f2, start);
    oscB.frequency.linearRampToValueAtTime(f1, start + dur);
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(1800, start);
    filter.Q.setValueAtTime(2.4, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(0.12, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    oscA.connect(filter);
    oscB.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    oscA.onended = () => {
      activeNodes.delete(oscA);
      activeNodes.delete(oscB);
      activeNodes.delete(filter);
      activeNodes.delete(gain);
    };
    oscA.start(start);
    oscB.start(start);
    oscA.stop(start + dur + 0.03);
    oscB.stop(start + dur + 0.03);
  }
}

export function playClinicalAlarm(tier: AlarmTier, isMuted = false): void {
  if (!tier || mutedState || isMuted) {
    stopAlarm();
    return;
  }
  if (activeTier === tier) return;
  stopAlarm();
  const ctx = ensureReadyContext(isMuted);
  if (!ctx || typeof window === "undefined") return;

  activeTier = tier;
  if (tier === "RED") {
    pulseRedCodeBlue(ctx);
    activeIntervalId = window.setInterval(() => {
      const c = ensureReadyContext(false);
      if (c && activeTier === "RED" && c.state === "running") pulseRedCodeBlue(c);
    }, 1350);
  } else if (tier === "ORANGE") {
    pulseOrangePain(ctx);
    activeIntervalId = window.setInterval(() => {
      const c = ensureReadyContext(false);
      if (c && activeTier === "ORANGE" && c.state === "running") pulseOrangePain(c);
    }, 3400);
  } else {
    pulseYellowChime(ctx);
    activeIntervalId = window.setInterval(() => {
      const c = ensureReadyContext(false);
      if (c && activeTier === "YELLOW" && c.state === "running") pulseYellowChime(c);
    }, 8500);
  }
}

function isSpeechSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    typeof window.SpeechSynthesisUtterance !== "undefined"
  );
}

export function cancelAnnouncement(): void {
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore
  }
}

export function announceClinicalAlert({
  seatId,
  zoneLabel,
  status,
  lang = "en-US",
  isMuted = false,
  force = false,
}: {
  seatId: string;
  zoneLabel?: string;
  status: SeatStatus;
  lang?: PaLanguage;
  isMuted?: boolean;
  force?: boolean;
}): boolean {
  if (isMuted || mutedState || !isSpeechSupported()) return false;
  const zone = zoneLabel || "Waiting Room";
  let script = "";
  if (lang === "id-ID") {
    if (status === "CRITICAL_FAINT") {
      script = `Perhatian Tim Triase. Kode Biru di Kursi ${seatId}, ${zone}. Dugaan pasien pingsan. Segera kirim perawat dan bawa ke ruang dokter.`;
    } else if (status === "PAIN_DISTRESS") {
      script = `Peringatan Triase. Pasien di Kursi ${seatId} mengalami kesakitan akut. Mohon evaluasi medis segera.`;
    } else if (status === "SLEEPING_WARNING") {
      script = `Pemberitahuan Frontdesk. Pasien di Kursi ${seatId} memejamkan mata melebihi batas waktu. Mohon pengecekan kondisi pasien.`;
    }
  } else {
    if (status === "CRITICAL_FAINT") {
      script = `Attention Triage Team. Code Blue at Seat ${seatId}, ${zone}. Suspected patient syncope. Dispatch nurse and rush to doctor immediately.`;
    } else if (status === "PAIN_DISTRESS") {
      script = `Triage Alert. Acute pain distress detected at Seat ${seatId}. Priority nurse evaluation requested.`;
    } else if (status === "SLEEPING_WARNING") {
      script = `Frontdesk notice. Extended eye closure detected at Seat ${seatId}. Routine wellness check advised.`;
    }
  }
  if (!script) return false;

  const key = `${seatId}:${status}:${lang}`;
  const now = Date.now();
  if (!force && now - (lastSpokenMap.get(key) ?? 0) < PA_COOLDOWN_MS) return false;
  lastSpokenMap.set(key, now);

  try {
    if (status === "CRITICAL_FAINT") window.speechSynthesis.cancel();
    const utt = new window.SpeechSynthesisUtterance(script);
    utt.lang = lang;
    utt.rate = status === "CRITICAL_FAINT" ? 1.05 : 0.98;
    utt.volume = 0.9;
    const voices = window.speechSynthesis.getVoices?.() ?? [];
    const prefix = lang === "id-ID" ? "id" : "en";
    const match =
      voices.find((v) => v.lang.toLowerCase() === lang.toLowerCase()) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(prefix));
    if (match) utt.voice = match;
    window.speechSynthesis.speak(utt);
    return true;
  } catch {
    return false;
  }
}
