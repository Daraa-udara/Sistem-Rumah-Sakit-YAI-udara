import { GoogleGenAI } from '@google/genai';

function cleanKey(val) {
  if (typeof val !== 'string') return '';
  return val.trim().replace(/^["']|["']$/g, '');
}

const rawGeminiKey = cleanKey(import.meta.env.VITE_GEMINI_API_KEY);
export const isGeminiConfigured = Boolean(
  rawGeminiKey && !rawGeminiKey.includes('YOUR_') && rawGeminiKey.length > 12
);

let aiClient = null;
function getAiClient() {
  if (!isGeminiConfigured) return null;
  if (!aiClient) {
    try {
      aiClient = new GoogleGenAI({ apiKey: rawGeminiKey });
    } catch {
      aiClient = null;
    }
  }
  return aiClient;
}

function buildFallbackTriageNote(seatId, metrics = {}, status = 'SAFE') {
  const ear = Number(metrics.ear ?? 0.3).toFixed(2);
  const tilt = Number(metrics.headTiltDeg ?? 3).toFixed(1);
  const pain = Math.round(metrics.painScore ?? 8);
  const closed = Math.round(metrics.eyesClosedSec ?? 0);

  if (status === 'CRITICAL_FAINT') {
    return `CODE BLUE at Seat ${seatId}: Acute lateral head slump (${tilt}° ≥ 28°) with ocular closure (EAR ${ear}). Immediate bedside syncope response & vitals assessment required.`;
  }
  if (status === 'PAIN_DISTRESS') {
    return `URGENT PAIN TRIAGE at Seat ${seatId}: Nociceptive grimace index at ${pain}%${
      metrics.chestClutchDetected ? ' accompanied by chest/head clutching gesture' : ''
    }. Dispatch triage nurse to evaluate cardiac or acute pain etiology.`;
  }
  if (status === 'SLEEPING_WARNING') {
    return `WELLNESS CHECK at Seat ${seatId}: Continuous eye closure (${closed}s, EAR ${ear}) with stable upright posture (${tilt}°). Verify patient responsiveness.`;
  }
  return `Seat ${seatId} nominal: Conscious posture (${tilt}°), regular blink cadence (EAR ${ear}), and calm facial baseline (${pain}%).`;
}

function buildFallbackSbarReport(incidentData = {}) {
  const seatId = incidentData.seatId || 'A4';
  const zone = incidentData.zone || 'Cardiology Priority';
  const patientCode = incidentData.patientCode || 'PT-2026-089';
  const type = incidentData.type || incidentData.status || 'CRITICAL_FAINT';
  const m = incidentData.metrics || incidentData.metricsSnapshot || {};

  const ear = Number(m.ear ?? 0.11).toFixed(2);
  const tilt = Number(m.headTiltDeg ?? 35.4).toFixed(1);
  const pain = Math.round(m.painScore ?? 72);
  const closed = Math.round(m.eyesClosedSec ?? 12);
  const light = Math.round(m.luminancePct ?? 74);
  const responseSec = incidentData.responseTimeSec
    ? `${incidentData.responseTimeSec}s`
    : 'Pending bedside arrival';

  if (type === 'CRITICAL_FAINT') {
    return {
      priorityCode: 'CODE BLUE • ESI LEVEL 1 (IMMEDIATE)',
      situation: `Unwitnessed acute postural collapse and suspected syncope detected by Waiting Guard Edge-AI at Seat ${seatId} (${zone}) for patient ${patientCode}.`,
      background: `Patient was seated in ${zone} under continuous 60 FPS HIPAA Zero-Video optical telemetry. Frontdesk alert triggered automatically after ≥2.0s sustained cervical slump threshold breach (Response time: ${responseSec}).`,
      assessment: `Ocular Eye Aspect Ratio dropped to ${ear} (<0.18 closed threshold) for ${closed}s, concurrent with severe lateral cranio-cervical roll angle of ${tilt}° (≥28° syncope threshold) and facial distress score of ${pain}%. Ambient bay luminance verified at ${light}%.`,
      recommendation: `1) Assess airway, breathing, circulation (ABC) and responsiveness immediately at Seat ${seatId}. 2) Obtain stat fingerstick glucose, SpO2, blood pressure, and 12-lead ECG. 3) Transfer patient to Emergency Resuscitation Bay via stretcher if orthostatic or cardiac syncope is suspected.`,
      generatedAt: new Date().toISOString(),
      poweredBy: 'Clinical Rule Engine',
    };
  }

  if (type === 'PAIN_DISTRESS') {
    return {
      priorityCode: 'ORANGE URGENT • ESI LEVEL 2 (EMERGENT)',
      situation: `Acute facial nociceptive distress${
        m.chestClutchDetected ? ' with upper-chest/head clutching posture' : ''
      } detected at Seat ${seatId} (${zone}) for patient ${patientCode}.`,
      background: `Patient awaiting evaluation in ${zone}. Edge-AI blendshape & upper-body pose analyzer flagged sustained acute discomfort (Frontdesk response: ${responseSec}).`,
      assessment: `Facial Pain Grimace Index elevated at ${pain}% (≥62% threshold), EAR ${ear}, head roll ${tilt}°, chest/head clutching: ${
        m.chestClutchDetected ? 'POSITIVE' : 'NEGATIVE'
      }. Ambient bay luminance: ${light}%.`,
      recommendation: `1) Escort patient from Seat ${seatId} to triage bay for immediate pain & cardiac rule-out assessment. 2) Perform stat vitals and 12-lead ECG if chest discomfort is confirmed. 3) Re-prioritize outpatient queue to ESI Level 2.`,
      generatedAt: new Date().toISOString(),
      poweredBy: 'Clinical Rule Engine',
    };
  }

  return {
    priorityCode: 'YELLOW ADVISORY • ROUTINE WELLNESS CHECK',
    situation: `Prolonged ocular closure / unresponsive resting state flagged at Seat ${seatId} (${zone}) for patient ${patientCode}.`,
    background: `Patient seated in ${zone} exceeded continuous eye-closure safety timer while maintaining upright torso alignment (Frontdesk response: ${responseSec}).`,
    assessment: `Bilateral EAR measured at ${ear} (<0.18) for ${closed}s; cervical tilt stable at ${tilt}° (<28° collapse threshold); facial pain score low at ${pain}%; ambient luminance ${light}%. Likely physiological sleep, though silent lethargy/hypoglycemia must be excluded.`,
    recommendation: `1) Perform gentle verbal and tactile wellness check at Seat ${seatId}. 2) Confirm orientation and baseline comfort. 3) Return optical node to passive monitoring once verified.`,
    generatedAt: new Date().toISOString(),
    poweredBy: 'Clinical Rule Engine',
  };
}

/**
 * Generates a concise 1-2 sentence clinical triage note using Gemini 2.5 Flash
 * with automatic fallback to deterministic clinical template.
 */
export async function generateLiveTriageNote(seatId, metrics = {}, status = 'SAFE') {
  const client = getAiClient();
  if (!client) {
    return buildFallbackTriageNote(seatId, metrics, status);
  }

  try {
    const prompt = `You are an ER Triage Clinical AI assistant for "Waiting Guard" hospital monitoring.
Write a concise, urgent 1-2 sentence clinical triage note (max 38 words) for the frontdesk nurse.
Seat: ${seatId}
Status: ${status}
Metrics: EAR=${Number(metrics.ear ?? 0).toFixed(2)}, HeadTilt=${Number(
      metrics.headTiltDeg ?? 0
    ).toFixed(1)} deg, PainScore=${Math.round(metrics.painScore ?? 0)}%, EyesClosed=${Math.round(
      metrics.eyesClosedSec ?? 0
    )}s, ChestClutch=${Boolean(metrics.chestClutchDetected)}.
Output plain text only, no markdown.`;

    const response = await client.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
    });

    const text = response?.text?.trim();
    return text || buildFallbackTriageNote(seatId, metrics, status);
  } catch {
    return buildFallbackTriageNote(seatId, metrics, status);
  }
}

/**
 * Generates a structured JSON hospital handoff report following international SBAR protocol.
 */
export async function generateSbarReport(incidentData = {}) {
  const fallback = buildFallbackSbarReport(incidentData);
  const client = getAiClient();
  if (!client) {
    return fallback;
  }

  try {
    const m = incidentData.metrics || incidentData.metricsSnapshot || {};
    const prompt = `You are a Senior Emergency Department Triage Physician generating an official SBAR Clinical Handoff Report from Edge-AI waiting room telemetry.
Return ONLY valid JSON matching this exact schema (no markdown code fences):
{
  "priorityCode": "string (e.g. CODE BLUE • ESI LEVEL 1)",
  "situation": "string (concise clinical situation with seat, zone, patient code)",
  "background": "string (context of waiting room monitoring & response time)",
  "assessment": "string (cite exact EAR, head tilt deg, pain %, eye closure sec, chest clutch, luminance %)",
  "recommendation": "string (numbered actionable clinical next steps)"
}

Incident Data:
- Incident ID: ${incidentData.id || 'INC-LIVE'}
- Seat: ${incidentData.seatId || 'A4'} (${incidentData.zone || 'Cardiology Priority'})
- Patient Code: ${incidentData.patientCode || 'PT-2026-089'}
- Incident Type: ${incidentData.type || incidentData.status || 'CRITICAL_FAINT'}
- Response Time: ${incidentData.responseTimeSec ? `${incidentData.responseTimeSec}s` : 'Active'}
- EAR: ${Number(m.ear ?? 0.11).toFixed(2)} (closed threshold <0.18)
- Head Slump Angle: ${Number(m.headTiltDeg ?? 36.8).toFixed(1)}° (syncope threshold >=28°)
- Pain Grimace Score: ${Math.round(m.painScore ?? 75)}% (distress >=62%)
- Eyes Closed Duration: ${Math.round(m.eyesClosedSec ?? 12)}s
- Chest/Head Clutching: ${Boolean(m.chestClutchDetected)}
- Ambient Luminance: ${Math.round(m.luminancePct ?? 72)}%`;

    const response = await client.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
      },
    });

    const rawText = (response?.text || '').trim().replace(/^```json\s*|```$/g, '');
    const parsed = JSON.parse(rawText);

    if (parsed?.situation && parsed?.assessment && parsed?.recommendation) {
      return {
        priorityCode: parsed.priorityCode || fallback.priorityCode,
        situation: parsed.situation,
        background: parsed.background || fallback.background,
        assessment: parsed.assessment,
        recommendation: parsed.recommendation,
        generatedAt: new Date().toISOString(),
        poweredBy: 'Gemini 2.5 Flash',
      };
    }

    return fallback;
  } catch {
    return fallback;
  }
}

export default {
  isGeminiConfigured,
  generateLiveTriageNote,
  generateSbarReport,
};
