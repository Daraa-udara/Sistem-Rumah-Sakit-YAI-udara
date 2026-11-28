/**
 * Waiting Guard — Bilingual Hospital Voice PA Intercom (Web Speech API)
 * Zero external dependencies. Supports English ('en-US') & Indonesian ('id-ID')
 * with per-seat/status cooldown protection and strict mute compliance.
 */

const COOLDOWN_MS = 20000;
const lastSpokenMap = new Map();

function isSpeechSupported() {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance !== 'undefined'
  );
}

function buildAnnouncementScript({ seatId, zone, status, lang }) {
  const cleanZone = zone || 'Waiting Area';

  if (lang === 'id-ID') {
    switch (status) {
      case 'CRITICAL_FAINT':
        return `Perhatian Tim Triase. Kode Biru terdeteksi di Kursi ${seatId}, zona ${cleanZone}. Dugaan pasien pingsan. Harap segera kirim tim medis.`;
      case 'PAIN_DISTRESS':
        return `Peringatan Triase. Pasien di Kursi ${seatId} menunjukkan tanda kesakitan akut. Mohon segera periksa kondisi pasien.`;
      case 'SLEEPING_WARNING':
        return `Pemberitahuan Frontdesk. Pasien di Kursi ${seatId} memejamkan mata cukup lama. Mohon lakukan pengecekan berkala.`;
      default:
        return '';
    }
  }

  // Default: English ('en-US')
  switch (status) {
    case 'CRITICAL_FAINT':
      return `Attention Triage Team. Code Blue detected at Seat ${seatId}, ${cleanZone}. Suspected syncope. Immediate medical dispatch required.`;
    case 'PAIN_DISTRESS':
      return `Triage Alert. Acute patient distress detected at Seat ${seatId}. Please verify patient condition.`;
    case 'SLEEPING_WARNING':
      return `Frontdesk notice. Patient at Seat ${seatId} unresponsive with eyes closed. Routine wellness check advised.`;
    default:
      return '';
  }
}

function pickBestVoice(lang) {
  if (!isSpeechSupported()) return null;
  const voices = window.speechSynthesis.getVoices?.() || [];
  if (!voices.length) return null;

  const prefix = lang === 'id-ID' ? 'id' : 'en';
  return (
    voices.find((v) => v.lang?.toLowerCase() === lang.toLowerCase()) ||
    voices.find((v) => v.lang?.toLowerCase().startsWith(prefix)) ||
    null
  );
}

export function cancelAnnouncement() {
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore speech synthesis cancel errors
  }
}

export function announceAlert({
  seatId,
  zone = 'Waiting Room',
  status,
  lang = 'en-US',
  isMuted = false,
  force = false,
} = {}) {
  if (isMuted || !seatId || !status || !isSpeechSupported()) {
    if (isMuted) cancelAnnouncement();
    return false;
  }

  const script = buildAnnouncementScript({ seatId, zone, status, lang });
  if (!script) return false;

  const key = `${seatId}:${status}:${lang}`;
  const now = Date.now();
  const prevTs = lastSpokenMap.get(key) || 0;

  if (!force && now - prevTs < COOLDOWN_MS) {
    return false;
  }

  lastSpokenMap.set(key, now);

  try {
    // Preempt lower-priority queued utterances when Code Blue fires
    if (status === 'CRITICAL_FAINT') {
      window.speechSynthesis.cancel();
    }

    const utterance = new window.SpeechSynthesisUtterance(script);
    utterance.lang = lang === 'id-ID' ? 'id-ID' : 'en-US';
    utterance.rate = status === 'CRITICAL_FAINT' ? 1.03 : 0.98;
    utterance.pitch = 1.0;
    utterance.volume = 0.92;

    const matchedVoice = pickBestVoice(utterance.lang);
    if (matchedVoice) {
      utterance.voice = matchedVoice;
    }

    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

export default {
  announceAlert,
  cancelAnnouncement,
};
