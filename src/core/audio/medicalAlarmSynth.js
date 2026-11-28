/**
 * Waiting Guard — Pure Web Audio API Clinical Alarm Synthesizer
 * Zero external audio files. Uses native AudioContext, OscillatorNode,
 * GainNode, and BiquadFilterNode with safe autoplay & mute handling.
 */

let audioCtx = null;
let activeIntervalId = null;
let activeNodes = new Set();
let activeMode = null; // null | 'YELLOW' | 'ORANGE' | 'RED'
let mutedState = false;

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      audioCtx = new AudioCtx();
    } catch {
      return null;
    }
  }
  return audioCtx;
}

export function unlockAudio() {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {
      // Browser autoplay policy will allow resume on next user gesture
    });
  }
}

export function setAlarmMuted(isMuted) {
  mutedState = Boolean(isMuted);
  if (mutedState) {
    stopAlarm();
  }
}

export function getActiveAlarmMode() {
  return activeMode;
}

function trackNode(node) {
  activeNodes.add(node);
  return node;
}

function releaseAllActiveNodes() {
  for (const node of activeNodes) {
    try {
      if (typeof node.stop === 'function') {
        node.stop();
      }
    } catch {
      // Already stopped
    }
    try {
      if (typeof node.disconnect === 'function') {
        node.disconnect();
      }
    } catch {
      // Already disconnected
    }
  }
  activeNodes.clear();
}

export function stopAlarm() {
  if (activeIntervalId !== null) {
    clearInterval(activeIntervalId);
    activeIntervalId = null;
  }
  activeMode = null;
  releaseAllActiveNodes();
}

function ensureReadyContext(overrideMuted) {
  if (mutedState || overrideMuted) {
    stopAlarm();
    return null;
  }
  const ctx = getAudioContext();
  if (!ctx) return null;
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  return ctx;
}

function triggerYellowChimePulse(ctx) {
  const t0 = ctx.currentTime + 0.02;

  // Calm two-tone nurse chime: 660Hz -> 880Hz sine wave with smooth envelope
  const tones = [
    { freq: 660, start: t0, dur: 0.28, peak: 0.11 },
    { freq: 880, start: t0 + 0.24, dur: 0.42, peak: 0.12 },
  ];

  tones.forEach(({ freq, start, dur, peak }) => {
    const osc = trackNode(ctx.createOscillator());
    const gain = trackNode(ctx.createGain());

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(peak, start + 0.035);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.onended = () => {
      activeNodes.delete(osc);
      activeNodes.delete(gain);
      try {
        osc.disconnect();
        gain.disconnect();
      } catch {
        // Ignore
      }
    };

    osc.start(start);
    osc.stop(start + dur + 0.03);
  });
}

function triggerOrangePainPulse(ctx) {
  const t0 = ctx.currentTime + 0.02;

  // Distinct triple-pulse mid-urgency clinical tone: 780Hz triangle wave
  for (let i = 0; i < 3; i += 1) {
    const start = t0 + i * 0.19;
    const dur = 0.13;

    const osc = trackNode(ctx.createOscillator());
    const filter = trackNode(ctx.createBiquadFilter());
    const gain = trackNode(ctx.createGain());

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(780, start);
    osc.frequency.linearRampToValueAtTime(810, start + dur);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2200, start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(0.14, start + 0.015);
    gain.gain.setValueAtTime(0.13, start + dur - 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.onended = () => {
      activeNodes.delete(osc);
      activeNodes.delete(filter);
      activeNodes.delete(gain);
      try {
        osc.disconnect();
        filter.disconnect();
        gain.disconnect();
      } catch {
        // Ignore
      }
    };

    osc.start(start);
    osc.stop(start + dur + 0.02);
  }
}

function triggerRedCodeBluePulse(ctx) {
  const t0 = ctx.currentTime + 0.02;

  // Urgent intermittent Code Blue siren pulse: 980Hz / 1240Hz blended waveform through low-pass filter
  const bursts = [
    { start: t0, f1: 980, f2: 1240, dur: 0.24 },
    { start: t0 + 0.28, f1: 1240, f2: 980, dur: 0.28 },
  ];

  bursts.forEach(({ start, f1, f2, dur }) => {
    const oscA = trackNode(ctx.createOscillator());
    const oscB = trackNode(ctx.createOscillator());
    const filter = trackNode(ctx.createBiquadFilter());
    const gain = trackNode(ctx.createGain());

    oscA.type = 'sawtooth';
    oscA.frequency.setValueAtTime(f1, start);
    oscA.frequency.linearRampToValueAtTime(f2, start + dur);

    oscB.type = 'triangle';
    oscB.frequency.setValueAtTime(f2, start);
    oscB.frequency.linearRampToValueAtTime(f1, start + dur);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1750, start);
    filter.Q.setValueAtTime(2.5, start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(0.15, start + 0.02);
    gain.gain.setValueAtTime(0.14, start + dur - 0.03);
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
      try {
        oscA.disconnect();
        oscB.disconnect();
        filter.disconnect();
        gain.disconnect();
      } catch {
        // Ignore
      }
    };

    oscA.start(start);
    oscB.start(start);
    oscA.stop(start + dur + 0.03);
    oscB.stop(start + dur + 0.03);
  });
}

/**
 * Calm two-tone nurse chime (660Hz -> 880Hz sine wave) for sleeping check-in alerts.
 */
export function playYellowCheckIn(isMuted = false) {
  if (mutedState || isMuted) {
    stopAlarm();
    return;
  }
  if (activeMode === 'YELLOW') return;
  stopAlarm();

  const ctx = ensureReadyContext(isMuted);
  if (!ctx) return;

  activeMode = 'YELLOW';
  triggerYellowChimePulse(ctx);
  activeIntervalId = window.setInterval(() => {
    if (mutedState || activeMode !== 'YELLOW') {
      stopAlarm();
      return;
    }
    const c = ensureReadyContext(false);
    if (c && c.state === 'running') {
      triggerYellowChimePulse(c);
    }
  }, 8500);
}

/**
 * Distinct triple-pulse mid-urgency clinical tone (780Hz triangle wave) for pain/distress.
 */
export function playOrangePainAlert(isMuted = false) {
  if (mutedState || isMuted) {
    stopAlarm();
    return;
  }
  if (activeMode === 'ORANGE') return;
  stopAlarm();

  const ctx = ensureReadyContext(isMuted);
  if (!ctx) return;

  activeMode = 'ORANGE';
  triggerOrangePainPulse(ctx);
  activeIntervalId = window.setInterval(() => {
    if (mutedState || activeMode !== 'ORANGE') {
      stopAlarm();
      return;
    }
    const c = ensureReadyContext(false);
    if (c && c.state === 'running') {
      triggerOrangePainPulse(c);
    }
  }, 3200);
}

/**
 * Urgent intermittent emergency siren pulse (980Hz/1240Hz blended through low-pass filter,
 * repeating every 1.2s) until stopAlarm() is called.
 */
export function playRedCodeBlue(isMuted = false) {
  if (mutedState || isMuted) {
    stopAlarm();
    return;
  }
  if (activeMode === 'RED') return;
  stopAlarm();

  const ctx = ensureReadyContext(isMuted);
  if (!ctx) return;

  activeMode = 'RED';
  triggerRedCodeBluePulse(ctx);
  activeIntervalId = window.setInterval(() => {
    if (mutedState || activeMode !== 'RED') {
      stopAlarm();
      return;
    }
    const c = ensureReadyContext(false);
    if (c && c.state === 'running') {
      triggerRedCodeBluePulse(c);
    }
  }, 1200);
}

export default {
  unlockAudio,
  setAlarmMuted,
  getActiveAlarmMode,
  playYellowCheckIn,
  playOrangePainAlert,
  playRedCodeBlue,
  stopAlarm,
};
