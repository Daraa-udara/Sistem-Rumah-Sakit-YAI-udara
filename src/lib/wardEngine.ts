// 10 Hz Client-Side Clinical Orchestrator for AegisMed WaitingGuard AI.
// Synchronizes 2D Simulation (parallel A/B worlds), Demo CCTV, Live Camera,
// and 3D Interactive Waiting Room with Web Audio alarms, Bilingual PA, and Firebase RTDB.

import {
  WardSimWorld,
  emptySimStats,
} from "./simulation";
import {
  buildAuditEntry,
  buildShowcaseSeats,
  claimEngine,
  defaultMetrics,
  registerWardEngine,
  scheduleWardBroadcast,
  startWardSync,
  useWardStore,
  type WardSyncCommand,
} from "@/store/useWardStore";
import { alertLevelForStatus } from "./status";
import {
  announceClinicalAlert,
  cancelAnnouncement,
  playClinicalAlarm,
  setAlarmMuted,
  stopAlarm,
} from "./medicalAudio";
import { isRtdbConfigured, publishSeatTelemetryRtdb, subscribeRtdbSeats } from "./firebase";
import type { ClinicalAnalysisResult } from "./clinicalAnalyzer";
import { rewindBridge } from "./rewind/bridge";
import { guardianBridge } from "./guardian/bridge";
import { oracleBridge } from "./oracle/bridge";
import { emergencyBridge } from "./emergency/bridge";
import type { DerivedMinimalPoseAngles } from "./rewind/poseExtractor";
import type {
  ClinicalScenarioEvent,
  SeatState,
  SeatStatus,
  SimSample,
  SourceMode,
  SurgeAssumptions,
  TriageEvent,
} from "./types";

const TICK_MS = 100;
const TOUR_RESUME_KEY = "aegismed-tour-resume-source";

function metricsForStatus(status: SeatStatus, sleepThresholdSec: number): SeatState["metrics"] {
  switch (status) {
    case "CRITICAL_FAINT":
      return defaultMetrics({
        ear: 0.08,
        headTiltDeg: 37.5,
        painScore: 46,
        eyesClosedSec: 5.4,
        chestClutchDetected: false,
        progressRatio: 1,
      });
    case "PAIN_DISTRESS":
      return defaultMetrics({
        ear: 0.23,
        headTiltDeg: 13.2,
        painScore: 84,
        eyesClosedSec: 0,
        chestClutchDetected: true,
        progressRatio: 1,
      });
    case "SLEEPING_WARNING":
      return defaultMetrics({
        ear: 0.11,
        headTiltDeg: 6.8,
        painScore: 10,
        eyesClosedSec: sleepThresholdSec + 4,
        chestClutchDetected: false,
        progressRatio: 1,
      });
    case "DISPATCHED":
      return defaultMetrics({
        ear: 0.2,
        headTiltDeg: 12,
        painScore: 28,
        eyesClosedSec: 0,
        progressRatio: 0.4,
      });
    case "EMPTY":
      return defaultMetrics({ ear: 0, headTiltDeg: 0, painScore: 0 });
    default:
      return defaultMetrics();
  }
}

function noteForStatus(status: SeatStatus, seatLabel: string, sleepSec: number): string {
  switch (status) {
    case "CRITICAL_FAINT":
      return `CODE BLUE — ${seatLabel}: Syncope head slump (37.5° ≥ 28°) + closed eyes (EAR 0.08). Immediate nurse dispatch & doctor transfer required.`;
    case "PAIN_DISTRESS":
      return `ACUTE PAIN — ${seatLabel}: Facial grimace 84% + chest clutching sustained ≥2.0s. Priority clinical evaluation requested.`;
    case "SLEEPING_WARNING":
      return `SLEEPING CHECK-IN — ${seatLabel}: Eyes closed continuously ≥ ${sleepSec}s with upright posture (6.8°). Verify patient is simply sleeping.`;
    case "DISPATCHED":
      return `NURSE DISPATCHED — ${seatLabel}: Triage nurse en route to escort patient to Emergency / Doctor Room.`;
    case "EMPTY":
      return `${seatLabel} vacant — awaiting next waiting room patient.`;
    default:
      return `${seatLabel} nominal — conscious blink cadence (EAR 0.31) & stable upright posture.`;
  }
}

class WardEngine {
  private timer: ReturnType<typeof setInterval> | null = null;
  private rtdbUnsub: (() => void) | null = null;
  private storeUnsub: (() => void) | null = null;
  private unloadHandler: (() => void) | null = null;
  private lastReal = 0;
  private lastUiCommit = 0;
  private lastHistoryPush = 0;
  private seed = 20261210;
  private appliedSurge: SurgeAssumptions | null = null;
  private lastSampleSimMs = 0;
  simAI: WardSimWorld | null = null;
  simManual: WardSimWorld | null = null;

  get active() {
    return this.timer !== null;
  }

  start() {
    startWardSync();
    registerWardEngine(
      (cmd) => this.handleCommand(cmd),
      () => this.active,
      () => this.stop(),
    );
    if (this.timer) return;
    claimEngine();
    this.lastReal = performance.now();
    this.initSimWorlds();
    this.timer = setInterval(() => this.tick(), TICK_MS);

    // Keep audio mute + active alarm state 100% synced even when seats are modified directly via store actions
    if (!this.storeUnsub) {
      let prevSeats = useWardStore.getState().seats;
      let prevMuted = useWardStore.getState().settings.audioMuted;
      let prevSettings = useWardStore.getState().settings;
      setAlarmMuted(prevMuted);
      this.storeUnsub = useWardStore.subscribe((state) => {
        if (state.settings.audioMuted !== prevMuted) {
          prevMuted = state.settings.audioMuted;
          setAlarmMuted(prevMuted);
          this.syncAudioAlarms();
        }
        if (
          state.settings.earClosedThreshold !== prevSettings.earClosedThreshold ||
          state.settings.headTiltFaintDeg !== prevSettings.headTiltFaintDeg ||
          state.settings.painThreshold !== prevSettings.painThreshold
        ) {
          oracleBridge.onIncompatibleAnalyzerSettingChanged();
        }
        prevSettings = state.settings;
        if (state.seats !== prevSeats) {
          prevSeats = state.seats;
          this.syncAudioAlarms();
        }
      });
    }

    if (typeof window !== "undefined" && !this.unloadHandler) {
      this.unloadHandler = () => {
        stopAlarm();
        cancelAnnouncement();
      };
      window.addEventListener("beforeunload", this.unloadHandler);
    }

    if (isRtdbConfigured && !this.rtdbUnsub) {
      useWardStore.setState({ syncTransport: "FIREBASE_RTDB" });
      this.rtdbUnsub = subscribeRtdbSeats((remoteMap) => {
        const s = useWardStore.getState();
        const acceptedRemote: { seat: SeatState; hasMetrics: boolean }[] = [];
        const nextSeats = s.seats.map((seat) => {
          const r = remoteMap[seat.id];
          if (!r || !r.status || !r.updatedAt) return seat;
          if (r.updatedAt <= s.wall - 2000) return seat;
          if (seat.overrideUntil && s.clock < seat.overrideUntil) return seat;
          const updated: SeatState = {
            ...seat,
            status: r.status,
            alertLevel: alertLevelForStatus(r.status),
            metrics: r.metrics ? { ...seat.metrics, ...r.metrics } : seat.metrics,
            aiTriageNote: r.aiTriageNote ?? seat.aiTriageNote,
          };
          acceptedRemote.push({ seat: updated, hasMetrics: Boolean(r.metrics) });
          return updated;
        });
        useWardStore.setState({ seats: nextSeats });
        if (acceptedRemote.length > 0) {
          const nowWall = Date.now();
          for (const item of acceptedRemote) {
            rewindBridge.onAcceptedRemoteUpdate({
              seat: item.seat,
              settings: s.settings,
              wallMs: nowWall,
              hasMetrics: item.hasMetrics,
            });
            guardianBridge.onRemoteSeatSnapshot(item.seat.id, nowWall);
            oracleBridge.onRemoteSnapshot(item.seat.id, nowWall);
          }
        }
      });
    }
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (this.rtdbUnsub) {
      this.rtdbUnsub();
      this.rtdbUnsub = null;
    }
    if (this.storeUnsub) {
      this.storeUnsub();
      this.storeUnsub = null;
    }
    if (typeof window !== "undefined" && this.unloadHandler) {
      window.removeEventListener("beforeunload", this.unloadHandler);
      this.unloadHandler = null;
    }
    stopAlarm();
    cancelAnnouncement();
  }

  attachPassive() {
    startWardSync();
    registerWardEngine(
      (cmd) => this.handleCommand(cmd),
      () => this.active,
      () => this.stop(),
    );
  }

  startTourPreview() {
    this.start();
    const s = useWardStore.getState();
    if (s.source !== "sim" && s.source !== "scene3d") {
      try {
        localStorage.setItem(TOUR_RESUME_KEY, s.source);
      } catch {
        /* ignore */
      }
      this.setSource("sim", true);
    }
  }

  restoreAfterTour() {
    try {
      const mode = localStorage.getItem(TOUR_RESUME_KEY) as SourceMode | null;
      localStorage.removeItem(TOUR_RESUME_KEY);
      if (mode && ["sim", "demo", "webcam", "scene3d"].includes(mode)) {
        this.setSource(mode, true);
      }
    } catch {
      /* ignore */
    }
  }

  private initSimWorlds() {
    const s = useWardStore.getState();
    this.simAI = new WardSimWorld({ aiAssisted: true, seed: this.seed, assumptions: s.settings.surge });
    this.simManual = new WardSimWorld({ aiAssisted: false, seed: this.seed, assumptions: s.settings.surge });
    const statusMap: Record<string, SeatStatus> = {};
    for (const seat of s.seats) statusMap[seat.id] = seat.status;
    this.simAI.seedFromStatuses(statusMap);
    this.simManual.seedFromStatuses(statusMap);
    this.appliedSurge = s.settings.surge;
    this.lastSampleSimMs = 0;
  }

  setSource(mode: SourceMode, quiet = false) {
    const s = useWardStore.getState();
    if (mode === s.source) return;
    rewindBridge.onSourceChanged(mode);
    useWardStore.setState((cur) => ({
      rev: cur.rev + 1,
      source: mode,
      sim: mode === "sim" || mode === "scene3d" ? cur.sim : { ...cur.sim, running: false },
    }));
    if (!quiet) {
      useWardStore
        .getState()
        .appendAudit("system", "mode_switched", `Active monitoring mode switched to ${mode.toUpperCase()}`);
    }
    scheduleWardBroadcast();
  }

  setSimRunning(on: boolean) {
    if (!this.simAI || !this.simManual) this.initSimWorlds();
    this.simAI?.setRunning(on);
    this.simManual?.setRunning(on);
    useWardStore.setState((s) => ({
      rev: s.rev + 1,
      sim: { ...s.sim, running: on },
    }));
    useWardStore
      .getState()
      .appendAudit("frontdesk", on ? "sim_started" : "sim_paused", `2D Hospital Surge Simulation ${on ? "started" : "paused"}`);
    scheduleWardBroadcast();
  }

  setSimAiMode(aiMode: boolean) {
    useWardStore.setState((s) => ({
      rev: s.rev + 1,
      sim: { ...s.sim, aiMode },
    }));
    scheduleWardBroadcast();
  }

  resetSim() {
    this.seed += 1;
    const seats = buildShowcaseSeats(0);
    useWardStore.setState((s) => ({
      rev: s.rev + 1,
      clock: 0,
      seats,
      sim: {
        running: false,
        aiMode: s.sim.aiMode,
        ai: emptySimStats(),
        manual: emptySimStats(),
        history: [],
        scene: { nurses: [null, null, null], doctorBaySeats: [], intakeCount: 8 },
      },
    }));
    this.initSimWorlds();
    rewindBridge.onWardReset(seats);
    guardianBridge.clearSession();
    oracleBridge.clearAllSessions();
    emergencyBridge.onWardReset();
    useWardStore.getState().appendAudit("frontdesk", "ward_reset", "Waiting room simulation reset to baseline showcase");
    scheduleWardBroadcast();
  }

  /**
   * Ingests live MediaPipe FaceLandmarker + PoseLandmarker clinical output for the bound seat.
   * Called throttled (~4 Hz or instant on status change) from ClinicalVisionMonitor so React never thrashes at 60 FPS!
   */
  ingestVisionAnalysis(
    seatId: string,
    analysis: ClinicalAnalysisResult,
    sourceNode: "DEMO_CCTV" | "LIVE_CAM" | "MOBILE_NODE",
    poseAngles?: DerivedMinimalPoseAngles,
  ) {
    const s = useWardStore.getState();
    const target = s.seats.find((x) => x.id === seatId);
    if (!target) return;
    if (target.overrideUntil && s.clock < target.overrideUntil && target.status === "DISPATCHED") {
      return;
    }

    const prevStatus = target.status;
    const nextStatus = analysis.detected ? analysis.status : target.status;
    const statusChanged = prevStatus !== nextStatus;
    const now = Date.now();

    const updatedSeat: SeatState = {
      ...target,
      status: nextStatus,
      alertLevel: alertLevelForStatus(nextStatus),
      postureContext: analysis.postureContext,
      statusSince: statusChanged ? s.clock : target.statusSince,
      alertStartedAt:
        statusChanged && (nextStatus === "CRITICAL_FAINT" || nextStatus === "PAIN_DISTRESS" || nextStatus === "SLEEPING_WARNING")
          ? s.clock
          : nextStatus === "SAFE"
            ? null
            : target.alertStartedAt,
      metrics: {
        ear: analysis.ear,
        headTiltDeg: analysis.headTiltDeg,
        painScore: analysis.painScore,
        eyesClosedSec: analysis.eyesClosedSec,
        chestClutchDetected: analysis.chestClutchDetected,
        luminancePct: analysis.luminancePct,
        progressRatio: analysis.progressRatio,
      },
      aiTriageNote: analysis.aiTriageNote,
      sourceNode,
    };

    const prevHist = s.biometricHistory[seatId] ?? [];
    const nextSample = {
      t: Math.round(s.clock / 1000),
      ear: analysis.ear,
      headTiltDeg: analysis.headTiltDeg,
      painScore: analysis.painScore,
    };
    const nextHist = [...prevHist.slice(-29), nextSample];

    const newEvents: TriageEvent[] = [];
    const nextAudit = [...s.audit];
    const nextKpis = { ...s.kpis };

    if (statusChanged && (nextStatus === "CRITICAL_FAINT" || nextStatus === "PAIN_DISTRESS" || nextStatus === "SLEEPING_WARNING")) {
      const kind =
        nextStatus === "CRITICAL_FAINT"
          ? "CODE_BLUE_FAINT"
          : nextStatus === "PAIN_DISTRESS"
            ? "PAIN_ALERT"
            : "SLEEPING_ALERT";
      newEvents.push({
        id: `EV-${now}-${seatId}`,
        t: s.clock,
        wall: now,
        seatId: updatedSeat.id,
        seatLabel: updatedSeat.label,
        kind,
        detail: analysis.aiTriageNote,
      });
      if (nextStatus === "CRITICAL_FAINT") nextKpis.codeBlueAlerts += 1;
      else if (nextStatus === "PAIN_DISTRESS") nextKpis.painAlerts += 1;
      else nextKpis.sleepChecks += 1;

      nextAudit.push(
        buildAuditEntry(
          nextAudit[nextAudit.length - 1],
          "agent",
          kind.toLowerCase(),
          `${updatedSeat.label} (${sourceNode}): ${analysis.aiTriageNote}`,
          now,
        ),
      );

      if (s.settings.voicePaEnabled && !s.settings.audioMuted) {
        announceClinicalAlert({
          seatId: updatedSeat.id,
          zoneLabel: updatedSeat.zoneLabel,
          status: nextStatus,
          lang: s.settings.paLanguage,
          isMuted: s.settings.audioMuted,
        });
      }
    }

    if (analysis.postureContext === "LOOKING_DOWN_PHONE" && target.postureContext !== "LOOKING_DOWN_PHONE") {
      nextKpis.falsePositivesSuppressed += 1;
    }

    useWardStore.setState({
      rev: s.rev + 1,
      wall: now,
      seats: s.seats.map((seat) => (seat.id === seatId ? updatedSeat : seat)),
      biometricHistory: { ...s.biometricHistory, [seatId]: nextHist },
      events: newEvents.length ? [...newEvents, ...s.events].slice(0, 120) : s.events,
      audit: nextAudit,
      kpis: nextKpis,
    });

    void publishSeatTelemetryRtdb(updatedSeat);
    rewindBridge.onAcceptedVisionUpdate({
      seat: updatedSeat,
      analysis,
      sourceNode,
      settings: s.settings,
      wallMs: now,
      correlatedEventId: newEvents[0]?.id,
      poseAngles,
    });
    if (newEvents[0]) {
      oracleBridge.onAcceptedClinicalEvent({
        seatId: updatedSeat.id,
        eventId: newEvents[0].id,
        label: newEvents[0].kind,
        status: updatedSeat.status,
        wallMs: now,
      });
    }
    this.syncAudioAlarms();
    if (statusChanged) scheduleWardBroadcast();
  }

  handleCommand(cmd: WardSyncCommand) {
    if (cmd.kind === "settings") {
      useWardStore.getState().updateSettings(cmd.patch);
      return;
    }
    if (cmd.kind === "complete_task") {
      useWardStore.getState().completeNurseTask(cmd.taskId);
      return;
    }
    this.triggerScenario(cmd.seatId, cmd.event, cmd.actor);
  }

  triggerScenario(seatId: string, event: ClinicalScenarioEvent, actor: "frontdesk" | "nurse" | "agent" | "system" = "frontdesk") {
    const store = useWardStore.getState();
    if (event === "dispatch_nurse") {
      store.dispatchNurseToSeat(seatId, { actor, escortToDoctor: true });
      this.syncAudioAlarms();
      return;
    }
    if (event === "mark_checked") {
      store.markSeatCheckedSleeping(seatId, actor);
      this.syncAudioAlarms();
      return;
    }

    const statusMap: Record<Exclude<ClinicalScenarioEvent, "dispatch_nurse" | "mark_checked">, SeatStatus> = {
      spawn_safe: "SAFE",
      trigger_sleeping: "SLEEPING_WARNING",
      trigger_pain: "PAIN_DISTRESS",
      trigger_faint: "CRITICAL_FAINT",
      clear_seat: "EMPTY",
    };

    const nextStatus = statusMap[event];
    const sleepSec =
      store.settings.timeWarpMode === "JUDGE_5S"
        ? store.settings.sleepJudgeSec
        : store.settings.sleepRealSec;
    const now = Date.now();
    const target = store.seats.find((seat) => seat.id === seatId);
    if (!target) return;

    const updatedSeat: SeatState = {
      ...target,
      status: nextStatus,
      alertLevel: alertLevelForStatus(nextStatus),
      postureContext:
        nextStatus === "CRITICAL_FAINT"
          ? "SLUMPED"
          : nextStatus === "PAIN_DISTRESS"
            ? "CLUTCHING"
            : "NORMAL",
      statusSince: store.clock,
      alertStartedAt:
        nextStatus === "CRITICAL_FAINT" || nextStatus === "PAIN_DISTRESS" || nextStatus === "SLEEPING_WARNING"
          ? store.clock
          : null,
      dispatchedNurse: null,
      metrics: metricsForStatus(nextStatus, sleepSec),
      aiTriageNote: noteForStatus(nextStatus, target.label, sleepSec),
      overrideUntil: store.clock + 8_000,
    };

    this.simAI?.injectEvent(seatId, nextStatus);
    this.simManual?.injectEvent(seatId, nextStatus);

    const kpis = { ...store.kpis };
    if (nextStatus === "CRITICAL_FAINT") kpis.codeBlueAlerts += 1;
    else if (nextStatus === "PAIN_DISTRESS") kpis.painAlerts += 1;
    else if (nextStatus === "SLEEPING_WARNING") kpis.sleepChecks += 1;

    const evKind: TriageEvent["kind"] =
      nextStatus === "CRITICAL_FAINT"
        ? "CODE_BLUE_FAINT"
        : nextStatus === "PAIN_DISTRESS"
          ? "PAIN_ALERT"
          : nextStatus === "SLEEPING_WARNING"
            ? "SLEEPING_ALERT"
            : "PATIENT_ARRIVED";

    const ev: TriageEvent = {
      id: `EV-${now}-${seatId}`,
      t: store.clock,
      wall: now,
      seatId: target.id,
      seatLabel: target.label,
      kind: evKind,
      detail: updatedSeat.aiTriageNote,
    };

    const nextTasks = [...store.nurseTasks];
    if (nextStatus === "CRITICAL_FAINT" || nextStatus === "PAIN_DISTRESS") {
      nextTasks.unshift({
        id: `TASK-${now}-${seatId}`,
        seatId: target.id,
        seatLabel: target.label,
        zone: target.zone,
        kind: nextStatus === "CRITICAL_FAINT" ? "CODE_BLUE" : "PAIN_EVAL",
        title:
          nextStatus === "CRITICAL_FAINT"
            ? `CODE BLUE: Rush to ${target.label} & Bring to Doctor`
            : `PAIN ALERT: Evaluate ${target.label} (${target.patientCode})`,
        detail: updatedSeat.aiTriageNote,
        priority: nextStatus === "CRITICAL_FAINT" ? "critical" : "high",
        createdAt: now,
        completed: false,
      });
    }

    const entry = buildAuditEntry(
      store.audit[store.audit.length - 1],
      actor,
      `scenario_${event}`,
      `${target.label} set to ${nextStatus}`,
      now,
    );

    useWardStore.setState({
      rev: store.rev + 1,
      wall: now,
      selectedSeatId: seatId,
      seats: store.seats.map((seat) => (seat.id === seatId ? updatedSeat : seat)),
      kpis,
      events: [ev, ...store.events].slice(0, 120),
      audit: [...store.audit, entry],
      nurseTasks: nextTasks.slice(0, 24),
    });

    if (
      store.settings.voicePaEnabled &&
      !store.settings.audioMuted &&
      (nextStatus === "CRITICAL_FAINT" || nextStatus === "PAIN_DISTRESS" || nextStatus === "SLEEPING_WARNING")
    ) {
      announceClinicalAlert({
        seatId: target.id,
        zoneLabel: target.zoneLabel,
        status: nextStatus,
        lang: store.settings.paLanguage,
        isMuted: store.settings.audioMuted,
        force: nextStatus === "CRITICAL_FAINT",
      });
    }

    void publishSeatTelemetryRtdb(updatedSeat);
    rewindBridge.onAcceptedSimSeat({
      seat: updatedSeat,
      clockMs: store.clock,
      wallMs: now,
      settings: store.settings,
      source: "SIM_MANUAL",
      correlatedEventId: ev.id,
      isStepTransition: true,
    });
    if (event === "clear_seat") {
      oracleBridge.onSeatClearedOrReused(seatId);
    } else if (store.source === "sim" || store.source === "scene3d") {
      oracleBridge.onObservedScenarioTransition(
        seatId,
        nextStatus,
        `${target.label} → ${nextStatus}`,
        now,
      );
    }
    this.syncAudioAlarms();
    scheduleWardBroadcast();
  }

  private syncAudioAlarms() {
    const s = useWardStore.getState();
    if (s.settings.audioMuted) {
      stopAlarm();
      return;
    }
    const hasCodeBlue = s.seats.some((seat) => seat.status === "CRITICAL_FAINT");
    const hasPain = s.seats.some((seat) => seat.status === "PAIN_DISTRESS");
    const hasSleep = s.seats.some((seat) => seat.status === "SLEEPING_WARNING");
    if (hasCodeBlue) playClinicalAlarm("RED", false);
    else if (hasPain) playClinicalAlarm("ORANGE", false);
    else if (hasSleep) playClinicalAlarm("YELLOW", false);
    else stopAlarm();
  }

  private tick() {
    const nowReal = performance.now();
    const dtReal = Math.min(500, nowReal - this.lastReal);
    this.lastReal = nowReal;

    const s = useWardStore.getState();
    if (this.simAI && this.simManual && s.settings.surge !== this.appliedSurge) {
      this.appliedSurge = s.settings.surge;
      this.simAI.setAssumptions(s.settings.surge);
      this.simManual.setAssumptions(s.settings.surge);
    }

    const sleepSec =
      s.settings.timeWarpMode === "JUDGE_5S"
        ? s.settings.sleepJudgeSec
        : s.settings.sleepRealSec;

    // Advance parallel A/B surge simulation when running
    if (s.sim.running && this.simAI && this.simManual) {
      const simDt = dtReal * s.settings.demoSpeed;
      this.simAI.step(simDt);
      this.simManual.step(simDt);

      const shownWorld = s.sim.aiMode ? this.simAI : this.simManual;
      const nextClock = s.clock + simDt;

      let seatsChanged = false;
      const nextSeats = s.seats.map((seat) => {
        if (seat.overrideUntil && nextClock < seat.overrideUntil) return seat;
        const simSeat = shownWorld.seats.find((x) => x.id === seat.id);
        if (!simSeat) return seat;
        if (simSeat.status === seat.status) return seat;
        seatsChanged = true;
        return {
          ...seat,
          status: simSeat.status,
          alertLevel: alertLevelForStatus(simSeat.status),
          statusSince: nextClock,
          alertStartedAt:
            simSeat.status === "CRITICAL_FAINT" ||
            simSeat.status === "PAIN_DISTRESS" ||
            simSeat.status === "SLEEPING_WARNING"
              ? nextClock
              : null,
          metrics: metricsForStatus(simSeat.status, sleepSec),
          aiTriageNote: noteForStatus(simSeat.status, seat.label, sleepSec),
        };
      });

      // Immediate UI commit on seat status change, otherwise throttle to 4 Hz (250ms) for silky 60 FPS UI/3D
      if (!seatsChanged && nowReal - this.lastUiCommit < 250) {
        return;
      }
      this.lastUiCommit = nowReal;

      let history = s.sim.history;
      if (this.simAI.t - this.lastSampleSimMs >= 30_000) {
        this.lastSampleSimMs = this.simAI.t;
        const sample: SimSample = {
          t: Math.round(this.simAI.t / 1000),
          aiAvgResp: this.simAI.stats.avgResponseSec,
          manualAvgResp: this.simManual.stats.avgResponseSec,
          aiUnattended: this.simAI.unattendedCount(),
          manualUnattended: this.simManual.unattendedCount(),
        };
        history = [...history.slice(-120), sample];
      }

      useWardStore.setState({
        clock: nextClock,
        ...(seatsChanged ? { seats: nextSeats } : {}),
        sim: {
          ...s.sim,
          ai: { ...this.simAI.stats },
          manual: { ...this.simManual.stats },
          history,
          scene: shownWorld.scene(),
        },
      });
      const nowWallSim = Date.now();
      for (const seat of nextSeats) {
        rewindBridge.onAcceptedSimSeat({
          seat,
          clockMs: nextClock,
          wallMs: nowWallSim,
          settings: s.settings,
          source: "SIM_SURGE",
          isStepTransition: true,
        });
      }
      rewindBridge.onSimTickFlush(nextClock);
      if (seatsChanged) this.syncAudioAlarms();
      return;
    }

    // Idle / Live showcase clock tick at 1 Hz + gentle biometric pulse history (every 2s)
    if (nowReal - this.lastUiCommit < 1000) return;
    this.lastUiCommit = nowReal;

    const nextClock = s.clock + 1000;
    const shouldAppendHist = nowReal - this.lastHistoryPush >= 2000;
    let nextHist = s.biometricHistory;

    if (shouldAppendHist && s.source !== "demo" && s.source !== "webcam") {
      this.lastHistoryPush = nowReal;
      const sel = s.seats.find((x) => x.id === s.selectedSeatId);
      if (sel) {
        const jitter = (Math.sin(nextClock * 0.002) * 0.012);
        const list = s.biometricHistory[sel.id] ?? [];
        nextHist = {
          ...s.biometricHistory,
          [sel.id]: [
            ...list.slice(-23),
            {
              t: Math.round(nextClock / 1000),
              ear: Number(Math.max(0.05, Math.min(0.4, sel.metrics.ear + jitter)).toFixed(2)),
              headTiltDeg: Number(
                Math.max(0, sel.metrics.headTiltDeg + Math.cos(nextClock * 0.0017) * 0.9).toFixed(1),
              ),
              painScore: Math.max(
                0,
                Math.min(100, Math.round(sel.metrics.painScore + Math.sin(nextClock * 0.0023) * 2)),
              ),
            },
          ],
        };
      }
    }

    const nowWall = Date.now();
    const prunedDispatches = s.activeDispatches.some((d) => nowWall - d.startedAt >= 18_000)
      ? s.activeDispatches.filter((d) => nowWall - d.startedAt < 18_000)
      : null;

    useWardStore.setState({
      clock: nextClock,
      biometricHistory: nextHist,
      ...(prunedDispatches ? { activeDispatches: prunedDispatches } : {}),
    });
    if (s.source === "sim" || s.source === "scene3d") {
      for (const seat of s.seats) {
        rewindBridge.onAcceptedSimSeat({
          seat,
          clockMs: nextClock,
          wallMs: nowWall,
          settings: s.settings,
          source: "SIM_MANUAL",
          isStepTransition: false,
        });
      }
      rewindBridge.onSimTickFlush(nextClock);
    }
  }
}

export const wardEngine = new WardEngine();
