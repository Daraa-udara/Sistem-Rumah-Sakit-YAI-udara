import {
  SANDBOX_CONFIG,
  SANDBOX_SEAT_ORDER,
  type SandboxCameraId,
  type SandboxSeatId,
} from "./config";
import {
  SANDBOX_DISPATCH_START,
  SANDBOX_PHYSICAL_ANCHORS,
  computeRouteForAnchor,
  interpolateRouteXZ,
  validateLayout,
} from "./layout";
import type {
  SandboxAnchorId,
  SandboxIncidentKind,
  SandboxIncidentOutcome,
  SandboxLogEntry,
  SandboxNurseInterval,
  SandboxNurseTokenState,
  SandboxPlanConfig,
  SandboxPlanResult,
  SandboxPlaybackSnapshot,
  SandboxQueueSeriesPoint,
  SandboxSnapshotParticipant,
  SandboxWaitExplanation,
  SandboxWorkload,
} from "./types";

const SEVERITY_RANK: Record<SandboxIncidentKind, number> = {
  code_blue: 0,
  pain: 1,
  sleep: 2,
};

export function validateSandboxWorkload(workload: SandboxWorkload): string[] {
  const errors: string[] = [];
  const a = workload.assumptions;
  if (!Number.isFinite(a.horizonSec) || a.horizonSec < SANDBOX_CONFIG.minHorizonSec || a.horizonSec > SANDBOX_CONFIG.maxHorizonSec) {
    errors.push(`Horizon must be between ${SANDBOX_CONFIG.minHorizonSec} and ${SANDBOX_CONFIG.maxHorizonSec} s.`);
  }
  if (!Number.isFinite(a.travelSpeedUnitsPerSec) || a.travelSpeedUnitsPerSec <= 0) {
    errors.push("Travel speed must be a positive number.");
  }
  if (!Number.isFinite(a.bayServiceSec) || a.bayServiceSec <= 0) {
    errors.push("Doctor bay service duration must be positive.");
  }
  if (!Number.isFinite(a.codeBlueTargetSec) || a.codeBlueTargetSec <= 0) {
    errors.push("Code Blue arrival target must be positive.");
  }
  if (workload.participants.length > SANDBOX_CONFIG.maxParticipants) {
    errors.push(`Participants capped at ${SANDBOX_CONFIG.maxParticipants} per shift.`);
  }

  const pMap = new Map<string, { arrivalSec: number; routineStaySec: number }>();
  for (const p of workload.participants) {
    if (pMap.has(p.id)) errors.push(`Duplicate participant ID: ${p.id}`);
    if (!Number.isFinite(p.arrivalSec) || p.arrivalSec < 0 || p.arrivalSec >= a.horizonSec) {
      errors.push(`Participant ${p.id} arrival (${p.arrivalSec}s) must be in [0, ${a.horizonSec}).`);
    }
    if (!Number.isFinite(p.routineStaySec) || p.routineStaySec <= 0) {
      errors.push(`Participant ${p.id} routine stay must be positive.`);
    }
    pMap.set(p.id, { arrivalSec: p.arrivalSec, routineStaySec: p.routineStaySec });
  }

  const eIds = new Set<string>();
  const incidentByParticipant = new Set<string>();
  for (const ev of workload.incidents) {
    if (eIds.has(ev.id)) errors.push(`Duplicate incident ID: ${ev.id}`);
    eIds.add(ev.id);
    const p = pMap.get(ev.participantId);
    if (!p) {
      errors.push(`Incident ${ev.id} references unknown participant ${ev.participantId}.`);
      continue;
    }
    if (incidentByParticipant.has(ev.participantId)) {
      errors.push(`Participant ${ev.participantId} has more than one scheduled incident (v1 allows at most one).`);
    }
    incidentByParticipant.add(ev.participantId);
    if (!Number.isFinite(ev.onsetSec) || ev.onsetSec < p.arrivalSec || ev.onsetSec >= a.horizonSec) {
      errors.push(`Incident ${ev.id} onset (${ev.onsetSec}s) must occur on or after arrival (${p.arrivalSec}s) and before horizon.`);
    }
    if (ev.onsetSec >= p.arrivalSec + p.routineStaySec) {
      errors.push(`Incident ${ev.id} onset (${ev.onsetSec}s) occurs after ${ev.participantId}'s scheduled routine stay (${p.arrivalSec + p.routineStaySec}s).`);
    }
  }
  return errors;
}

export function validateSandboxPlan(plan: SandboxPlanConfig, horizonSec: number): string[] {
  const errors: string[] = [];
  if (plan.nurses < SANDBOX_CONFIG.minNurses || plan.nurses > SANDBOX_CONFIG.maxNurses) {
    errors.push(`Plan ${plan.id}: nurses must be between ${SANDBOX_CONFIG.minNurses} and ${SANDBOX_CONFIG.maxNurses}.`);
  }
  if (plan.doctorBays < SANDBOX_CONFIG.minDoctorBays || plan.doctorBays > SANDBOX_CONFIG.maxDoctorBays) {
    errors.push(`Plan ${plan.id}: doctor bays must be between ${SANDBOX_CONFIG.minDoctorBays} and ${SANDBOX_CONFIG.maxDoctorBays}.`);
  }
  if (!Number.isFinite(plan.assistedNoticeSec) || plan.assistedNoticeSec <= 0) {
    errors.push(`Plan ${plan.id}: assisted notice delay must be positive.`);
  }
  if (!Number.isFinite(plan.manualNoticeSec) || plan.manualNoticeSec <= 0) {
    errors.push(`Plan ${plan.id}: manual notice delay must be positive.`);
  }
  for (const o of plan.outages) {
    if (!Number.isFinite(o.startSec) || !Number.isFinite(o.endSec) || o.startSec < 0 || o.endSec <= o.startSec || o.startSec >= horizonSec) {
      errors.push(`Plan ${plan.id}: invalid outage interval [${o.startSec}, ${o.endSec}) for ${o.cameraId}.`);
    }
  }
  const lv = validateLayout(plan.layout);
  if (!lv.valid) errors.push(...lv.errors.map((e) => `Plan ${plan.id}: ${e}`));
  return errors;
}

/** Checks whether a physical anchor has at least one enabled, non-outaged camera at time `tSec` (start-inclusive, end-exclusive outages). */
export function isAnchorCoveredAt(
  plan: SandboxPlanConfig,
  anchorId: SandboxAnchorId,
  tSec: number,
): boolean {
  const spec = SANDBOX_PHYSICAL_ANCHORS[anchorId];
  if (!spec) return false;
  for (const camId of spec.coveredByCameras) {
    const cam = plan.cameras[camId];
    if (!cam?.enabled) continue;
    const inOutage = plan.outages.some(
      (o) => o.cameraId === camId && tSec >= o.startSec && tSec < o.endSec,
    );
    if (!inOutage) return true;
  }
  return false;
}

/** Returns cameras currently disabled or in outage at `tSec`. */
export function getActiveOutageCamerasAt(plan: SandboxPlanConfig, tSec: number): SandboxCameraId[] {
  const out: SandboxCameraId[] = [];
  for (const camId of ["V1", "V2", "V3", "V4"] as const) {
    const cam = plan.cameras[camId];
    if (!cam?.enabled) {
      out.push(camId);
      continue;
    }
    if (plan.outages.some((o) => o.cameraId === camId && tSec >= o.startSec && tSec < o.endSec)) {
      out.push(camId);
    }
  }
  return out;
}

interface SimParticipantRuntime {
  id: string;
  arrivalSec: number;
  routineStaySec: number;
  location: "not_arrived" | "intake" | "seated" | "intake_response" | "in_bay" | "departed";
  seatId: SandboxSeatId | null;
  seatedAtSec: number | null;
  routineDepartSec: number | null;
  bayIndex: number | null;
  incidentId: string | null;
}

interface SimIncidentRuntime {
  id: string;
  participantId: string;
  kind: SandboxIncidentKind;
  onsetSec: number;
  started: boolean;
  seatAtOnset: SandboxSeatId | null;
  /** Continuous assisted coverage start time (null if currently uncovered or manual-only). */
  assistedStreakStartSec: number | null;
  noticedSec: number | null;
  noticeMethod: "assisted" | "manual" | null;
  assignedSec: number | null;
  nurseIndex: number | null;
  locationAtAssignment: SandboxSeatId | "INTAKE" | null;
  anchorAtAssignment: SandboxAnchorId | "INTAKE" | null;
  outboundTravelSec: number | null;
  arrivedSec: number | null;
  onSceneEndSec: number | null;
  bayReadySec: number | null;
  bayAdmittedSec: number | null;
  bayIndex: number | null;
  bayEndSec: number | null;
}

interface SimNurseRuntime {
  index: number; // 1-based
  busyEventId: string | null;
  arrivedSec: number | null;
  onSceneEndSec: number | null;
  freeAtSec: number | null;
  intervalStartSec: number | null;
  locationLabel: string;
  anchorId: SandboxAnchorId | "INTAKE";
}

interface SimBayRuntime {
  index: number; // 1-based
  eventId: string | null;
  participantId: string | null;
  freeAtSec: number | null;
}

/**
 * Pure deterministic discrete-event simulation engine for WatchGuard Hospital Sandbox.
 *
 * - Runs completely independent of animation, wall time, or React renders.
 * - Evaluates every integer event timestamp in exact deterministic tie-break order.
 * - Verifies participant conservation at every processed timestamp.
 */
export function runSandboxPlan(
  workload: SandboxWorkload,
  plan: SandboxPlanConfig,
): SandboxPlanResult {
  const frozenPlan: SandboxPlanConfig = {
    ...plan,
    cameras: {
      V1: { ...plan.cameras.V1 },
      V2: { ...plan.cameras.V2 },
      V3: { ...plan.cameras.V3 },
      V4: { ...plan.cameras.V4 },
    },
    outages: plan.outages.map((o) => ({ ...o })),
    layout: { ...plan.layout },
  };

  const horizon = workload.assumptions.horizonSec;
  const speed = workload.assumptions.travelSpeedUnitsPerSec;
  const onSceneSec = workload.assumptions.onSceneSec;
  const bayServiceSec = workload.assumptions.bayServiceSec;
  const codeBlueTargetSec = workload.assumptions.codeBlueTargetSec;

  const participants = new Map<string, SimParticipantRuntime>();
  for (const p of workload.participants) {
    participants.set(p.id, {
      id: p.id,
      arrivalSec: p.arrivalSec,
      routineStaySec: p.routineStaySec,
      location: "not_arrived",
      seatId: null,
      seatedAtSec: null,
      routineDepartSec: null,
      bayIndex: null,
      incidentId: null,
    });
  }

  const incidents = new Map<string, SimIncidentRuntime>();
  for (const ev of workload.incidents) {
    incidents.set(ev.id, {
      id: ev.id,
      participantId: ev.participantId,
      kind: ev.kind,
      onsetSec: ev.onsetSec,
      started: false,
      seatAtOnset: null,
      assistedStreakStartSec: null,
      noticedSec: null,
      noticeMethod: null,
      assignedSec: null,
      nurseIndex: null,
      locationAtAssignment: null,
      anchorAtAssignment: null,
      outboundTravelSec: null,
      arrivedSec: null,
      onSceneEndSec: null,
      bayReadySec: null,
      bayAdmittedSec: null,
      bayIndex: null,
      bayEndSec: null,
    });
  }

  const seatOccupant = new Map<SandboxSeatId, string | null>();
  for (const s of SANDBOX_SEAT_ORDER) seatOccupant.set(s, null);

  const intakeQueue: string[] = [];
  const awaitingNurseIds: string[] = [];
  const awaitingBayIds: string[] = [];

  const nurses: SimNurseRuntime[] = Array.from({ length: frozenPlan.nurses }, (_, i) => ({
    index: i + 1,
    busyEventId: null,
    arrivedSec: null,
    onSceneEndSec: null,
    freeAtSec: null,
    intervalStartSec: null,
    locationLabel: "",
    anchorId: "A1",
  }));

  const bays: SimBayRuntime[] = Array.from({ length: frozenPlan.doctorBays }, (_, i) => ({
    index: i + 1,
    eventId: null,
    participantId: null,
    freeAtSec: null,
  }));

  const log: SandboxLogEntry[] = [];
  const nurseIntervals: SandboxNurseInterval[] = [];
  const queueSeries: SandboxQueueSeriesPoint[] = [];
  let seq = 1;
  let conservationVerified = true;
  let initialOccupiedSeats = 0;
  let initialIntakeOverflow = 0;

  const pushLog = (entry: Omit<SandboxLogEntry, "seq">) => {
    log.push({ seq: seq++, ...entry });
  };

  // Pre-seed known external timestamps
  const pendingTimestamps = new Set<number>();
  pendingTimestamps.add(0);
  pendingTimestamps.add(horizon);
  for (const p of workload.participants) {
    if (p.arrivalSec < horizon) pendingTimestamps.add(p.arrivalSec);
  }
  for (const ev of workload.incidents) {
    if (ev.onsetSec < horizon) pendingTimestamps.add(ev.onsetSec);
  }
  for (const o of frozenPlan.outages) {
    if (o.startSec >= 0 && o.startSec <= horizon) pendingTimestamps.add(o.startSec);
    if (o.endSec >= 0 && o.endSec <= horizon) pendingTimestamps.add(o.endSec);
  }

  const scheduleTime = (t: number) => {
    if (t >= 0 && t <= horizon) pendingTimestamps.add(t);
  };

  const getNextTimestamp = (afterSec: number): number | null => {
    let best: number | null = null;
    for (const t of pendingTimestamps) {
      if (t > afterSec && (best === null || t < best)) best = t;
    }
    return best;
  };

  // Time-weighted queue accumulators
  let prevSeriesSec = 0;
  let areaIntake = 0;
  let areaAwaitNurse = 0;
  let areaAwaitBay = 0;
  let areaBayBusy = 0;
  let peakIntake = 0;
  let peakAwaitNurse = 0;
  let peakAwaitBay = 0;

  const recordSeriesPoint = (tSec: number) => {
    if (queueSeries.length > 0 && tSec > prevSeriesSec) {
      const prev = queueSeries[queueSeries.length - 1];
      const dt = tSec - prevSeriesSec;
      areaIntake += prev.intakeQueue * dt;
      areaAwaitNurse += prev.awaitingNurse * dt;
      areaAwaitBay += prev.awaitingBay * dt;
      areaBayBusy += prev.baysOccupied * dt;
    }
    prevSeriesSec = tSec;

    const nursesBusy = nurses.filter((n) => n.busyEventId !== null).length;
    const baysOccupied = bays.filter((b) => b.eventId !== null).length;
    peakIntake = Math.max(peakIntake, intakeQueue.length);
    peakAwaitNurse = Math.max(peakAwaitNurse, awaitingNurseIds.length);
    peakAwaitBay = Math.max(peakAwaitBay, awaitingBayIds.length);

    const point: SandboxQueueSeriesPoint = {
      tSec,
      intakeQueue: intakeQueue.length,
      awaitingNurse: awaitingNurseIds.length,
      awaitingBay: awaitingBayIds.length,
      nursesBusy,
      baysOccupied,
    };
    if (queueSeries.length > 0 && queueSeries[queueSeries.length - 1].tSec === tSec) {
      queueSeries[queueSeries.length - 1] = point;
    } else {
      queueSeries.push(point);
    }
  };

  const checkConservation = (tSec: number) => {
    let arrived = 0;
    let seated = 0;
    let intake = 0;
    let intakeResp = 0;
    let inBay = 0;
    let departed = 0;
    for (const p of participants.values()) {
      if (p.arrivalSec <= tSec && p.arrivalSec < horizon) arrived += 1;
      if (p.location === "seated") seated += 1;
      else if (p.location === "intake") intake += 1;
      else if (p.location === "intake_response") intakeResp += 1;
      else if (p.location === "in_bay") inBay += 1;
      else if (p.location === "departed") departed += 1;
    }
    const occupiedSeats = Array.from(seatOccupant.values()).filter(Boolean).length;
    const occupiedBays = bays.filter((b) => b.eventId !== null).length;
    if (
      seated + intake + intakeResp + inBay + departed !== arrived ||
      occupiedSeats !== seated ||
      intakeQueue.length !== intake ||
      occupiedBays !== inBay ||
      occupiedBays > frozenPlan.doctorBays
    ) {
      conservationVerified = false;
    }
  };

  let curSec: number | null = 0;
  while (curSec !== null) {
    const t = curSec;
    pendingTimestamps.delete(t);

    // ------------------------------------------------------------------
    // 1. Complete nurse arrivals, on-scene services, and nurse returns
    // ------------------------------------------------------------------
    for (const nurse of nurses) {
      if (!nurse.busyEventId) continue;
      const inc = incidents.get(nurse.busyEventId)!;
      const p = participants.get(inc.participantId)!;

      // 1a. Nurse arrives at response location
      if (nurse.arrivedSec === t && inc.arrivedSec === null) {
        inc.arrivedSec = t;
        const serviceDur = onSceneSec[inc.kind];
        nurse.onSceneEndSec = t + serviceDur;
        scheduleTime(nurse.onSceneEndSec);
        pushLog({
          tSec: t,
          type: "nurse_arrived",
          participantId: p.id,
          eventId: inc.id,
          seatId: inc.locationAtAssignment !== "INTAKE" ? inc.locationAtAssignment ?? undefined : undefined,
          nurseIndex: nurse.index,
          detail: `N${nurse.index} arrived at ${nurse.locationLabel} (${inc.kind})`,
        });
      }

      // 1b. On-scene service completes -> nurse starts return walk; sleeping leaves, Code Blue/pain enters bay queue
      if (nurse.onSceneEndSec === t && inc.onSceneEndSec === null) {
        inc.onSceneEndSec = t;
        const returnWalk = inc.outboundTravelSec ?? 1;
        nurse.freeAtSec = t + returnWalk;
        scheduleTime(nurse.freeAtSec);
        pushLog({
          tSec: t,
          type: "on_scene_complete",
          participantId: p.id,
          eventId: inc.id,
          seatId: p.seatId ?? undefined,
          nurseIndex: nurse.index,
          detail: `N${nurse.index} completed on-scene work for ${inc.id}; walking back (${returnWalk}s)`,
        });

        if (inc.kind === "sleep") {
          // Completed sleeping check frees seat/response location and leaves model
          if (p.seatId) {
            seatOccupant.set(p.seatId, null);
            p.seatId = null;
          }
          p.location = "departed";
        } else {
          inc.bayReadySec = t;
          awaitingBayIds.push(inc.id);
        }
      }

      // 1c. Nurse returns to dispatch point -> becomes free!
      if (nurse.freeAtSec === t) {
        nurseIntervals.push({
          nurseIndex: nurse.index,
          eventId: inc.id,
          participantId: p.id,
          kind: inc.kind,
          locationLabel: nurse.locationLabel,
          anchorId: nurse.anchorId,
          assignedSec: nurse.intervalStartSec ?? t,
          arrivedSec: inc.arrivedSec ?? t,
          onSceneEndSec: inc.onSceneEndSec ?? t,
          returnedSec: t,
        });
        pushLog({
          tSec: t,
          type: "nurse_returned",
          eventId: inc.id,
          nurseIndex: nurse.index,
          detail: `N${nurse.index} returned to frontdesk and became available`,
        });
        nurse.busyEventId = null;
        nurse.arrivedSec = null;
        nurse.onSceneEndSec = null;
        nurse.freeAtSec = null;
        nurse.intervalStartSec = null;
      }
    }

    // ------------------------------------------------------------------
    // 2. Complete doctor bay services
    // ------------------------------------------------------------------
    for (const bay of bays) {
      if (bay.eventId && bay.freeAtSec === t) {
        const inc = incidents.get(bay.eventId)!;
        const p = participants.get(inc.participantId)!;
        inc.bayEndSec = t;
        p.location = "departed";
        p.bayIndex = null;
        pushLog({
          tSec: t,
          type: "bay_complete",
          participantId: p.id,
          eventId: inc.id,
          bayIndex: bay.index,
          detail: `Bay ${bay.index} finished service for ${p.id} (${inc.id})`,
        });
        bay.eventId = null;
        bay.participantId = null;
        bay.freeAtSec = null;
      }
    }

    // ------------------------------------------------------------------
    // 3. Evaluate notices completing AT t BEFORE camera outages starting at t!
    //    (Deterministic boundary rule: an assisted notice completing at exact outage start is accepted!)
    // ------------------------------------------------------------------
    const checkCompletedNoticesBeforeOutage = () => {
      for (const inc of incidents.values()) {
        if (!inc.started || inc.noticedSec !== null) continue;
        const manualDue = inc.onsetSec + frozenPlan.manualNoticeSec;
        const assistedDue =
          frozenPlan.observationMode === "assisted" && inc.assistedStreakStartSec !== null
            ? inc.assistedStreakStartSec + frozenPlan.assistedNoticeSec
            : null;
        const assistedReady = assistedDue !== null && t >= assistedDue;
        const manualReady = t >= manualDue;
        if (assistedReady || manualReady) {
          inc.noticedSec = t;
          inc.noticeMethod = assistedReady ? "assisted" : "manual";
          awaitingNurseIds.push(inc.id);
          pushLog({
            tSec: t,
            type: "incident_noticed",
            participantId: inc.participantId,
            eventId: inc.id,
            seatId: participants.get(inc.participantId)?.seatId ?? undefined,
            detail: `${inc.id} noticed via ${inc.noticeMethod} observation`,
          });
        }
      }
    };
    checkCompletedNoticesBeforeOutage();

    // Log camera outage transitions at t
    for (const o of frozenPlan.outages) {
      if (o.startSec === t) {
        pushLog({ tSec: t, type: "camera_outage_start", detail: `Camera ${o.cameraId} outage started` });
      }
      if (o.endSec === t) {
        pushLog({ tSec: t, type: "camera_outage_end", detail: `Camera ${o.cameraId} restored` });
      }
    }

    // ------------------------------------------------------------------
    // 4. Routine departures (only if no incident started)
    // ------------------------------------------------------------------
    for (const p of participants.values()) {
      if (p.location === "seated" && p.incidentId === null && p.routineDepartSec === t) {
        if (p.seatId) {
          seatOccupant.set(p.seatId, null);
          pushLog({
            tSec: t,
            type: "routine_departure",
            participantId: p.id,
            seatId: p.seatId,
            detail: `${p.id} completed routine stay and departed ${p.seatId}`,
          });
          p.seatId = null;
        }
        p.location = "departed";
      }
    }

    // ------------------------------------------------------------------
    // 5. External arrivals (strictly before horizon)
    // ------------------------------------------------------------------
    if (t < horizon) {
      const arriving = workload.participants
        .filter((spec) => spec.arrivalSec === t)
        .sort((a, b) => a.id.localeCompare(b.id));
      for (const spec of arriving) {
        const p = participants.get(spec.id)!;
        if (p.location !== "not_arrived") continue;
        p.location = "intake";
        intakeQueue.push(p.id);
        pushLog({
          tSec: t,
          type: "arrival",
          participantId: p.id,
          detail: `${p.id} arrived at intake`,
        });
      }
    }

    // ------------------------------------------------------------------
    // 6. Incident onsets (strictly before horizon)
    // ------------------------------------------------------------------
    if (t < horizon) {
      const starting = workload.incidents
        .filter((ev) => ev.onsetSec === t)
        .sort((a, b) => a.id.localeCompare(b.id));
      for (const ev of starting) {
        const inc = incidents.get(ev.id)!;
        const p = participants.get(ev.participantId)!;
        if (inc.started || p.location === "departed" || p.location === "not_arrived") continue;
        inc.started = true;
        inc.seatAtOnset = p.seatId;
        p.incidentId = inc.id;
        p.routineDepartSec = null; // Cancel routine departure when incident starts
        scheduleTime(t + frozenPlan.manualNoticeSec);
        pushLog({
          tSec: t,
          type: "incident_onset",
          participantId: p.id,
          eventId: inc.id,
          seatId: p.seatId ?? undefined,
          detail: `${inc.id} (${inc.kind}) onset on ${p.id} (${p.seatId ?? "Intake"})`,
        });
      }
    }

    // ------------------------------------------------------------------
    // 7. Admit bay-ready cases to lowest-numbered free bays (frees waiting seat!)
    // ------------------------------------------------------------------
    awaitingBayIds.sort((aId, bId) => {
      const a = incidents.get(aId)!;
      const b = incidents.get(bId)!;
      const rDiff = (a.bayReadySec ?? 0) - (b.bayReadySec ?? 0);
      return rDiff !== 0 ? rDiff : a.id.localeCompare(b.id);
    });
    for (const bay of bays) {
      if (bay.eventId !== null) continue;
      const nextEventId = awaitingBayIds.shift();
      if (!nextEventId) break;
      const inc = incidents.get(nextEventId)!;
      const p = participants.get(inc.participantId)!;
      // Transfer to doctor bay frees their seat immediately
      if (p.seatId) {
        seatOccupant.set(p.seatId, null);
        p.seatId = null;
      }
      p.location = "in_bay";
      p.bayIndex = bay.index;
      inc.bayAdmittedSec = t;
      inc.bayIndex = bay.index;
      bay.eventId = inc.id;
      bay.participantId = p.id;
      bay.freeAtSec = t + bayServiceSec;
      scheduleTime(bay.freeAtSec);
      pushLog({
        tSec: t,
        type: "bay_admitted",
        participantId: p.id,
        eventId: inc.id,
        bayIndex: bay.index,
        detail: `${p.id} (${inc.id}) admitted to Doctor Bay ${bay.index} (wait ${t - (inc.bayReadySec ?? t)}s)`,
      });
    }

    // ------------------------------------------------------------------
    // 8. Refill free seats in stable order A1..B4 from FIFO intake queue
    // ------------------------------------------------------------------
    for (const seatId of SANDBOX_SEAT_ORDER) {
      if (seatOccupant.get(seatId) !== null) continue;
      const nextPid = intakeQueue.shift();
      if (!nextPid) break;
      const p = participants.get(nextPid)!;
      p.location = "seated";
      p.seatId = seatId;
      p.seatedAtSec = t;
      seatOccupant.set(seatId, p.id);
      if (p.incidentId === null) {
        p.routineDepartSec = t + p.routineStaySec;
        scheduleTime(p.routineDepartSec);
      }
      pushLog({
        tSec: t,
        type: "seated",
        participantId: p.id,
        seatId,
        detail: `${p.id} seated at ${seatId}`,
      });
    }

    if (t === 0) {
      initialOccupiedSeats = Array.from(seatOccupant.values()).filter(Boolean).length;
      initialIntakeOverflow = intakeQueue.length;
    }

    // ------------------------------------------------------------------
    // 9. Update continuous assisted coverage streaks & schedule future notice times
    // ------------------------------------------------------------------
    for (const inc of incidents.values()) {
      if (!inc.started || inc.noticedSec !== null) continue;
      const p = participants.get(inc.participantId)!;
      if (frozenPlan.observationMode === "assisted" && p.seatId !== null) {
        const anchor = frozenPlan.layout[p.seatId];
        const covered = isAnchorCoveredAt(frozenPlan, anchor, t);
        if (covered) {
          if (inc.assistedStreakStartSec === null) {
            inc.assistedStreakStartSec = t;
            scheduleTime(t + frozenPlan.assistedNoticeSec);
          }
        } else {
          // Coverage broken -> discard incomplete assisted progress; restarts when restored!
          inc.assistedStreakStartSec = null;
        }
      } else {
        // In intake overflow or manual mode -> assisted coverage does not apply (manual fallback runs)
        inc.assistedStreakStartSec = null;
      }
    }

    // ------------------------------------------------------------------
    // 10. Assign lowest-numbered idle nurses to noticed waiting cases
    // ------------------------------------------------------------------
    if (awaitingNurseIds.length > 0) {
      awaitingNurseIds.sort((aId, bId) => {
        const a = incidents.get(aId)!;
        const b = incidents.get(bId)!;
        if (frozenPlan.assignmentPolicy === "severity_first") {
          const sDiff = SEVERITY_RANK[a.kind] - SEVERITY_RANK[b.kind];
          if (sDiff !== 0) return sDiff;
          const oDiff = a.onsetSec - b.onsetSec;
          return oDiff !== 0 ? oDiff : a.id.localeCompare(b.id);
        }
        const nDiff = (a.noticedSec ?? 0) - (b.noticedSec ?? 0);
        return nDiff !== 0 ? nDiff : a.id.localeCompare(b.id);
      });

      for (const nurse of nurses) {
        if (nurse.busyEventId !== null) continue;
        const nextEvId = awaitingNurseIds.shift();
        if (!nextEvId) break;
        const inc = incidents.get(nextEvId)!;
        const p = participants.get(inc.participantId)!;

        // Lock response location at assignment
        let anchorForRoute: SandboxAnchorId | "INTAKE";
        let locLabel: string;
        if (p.seatId) {
          inc.locationAtAssignment = p.seatId;
          anchorForRoute = frozenPlan.layout[p.seatId];
          inc.anchorAtAssignment = anchorForRoute;
          locLabel = p.seatId;
        } else {
          // Remove from intake overflow into dedicated intake response area
          const qIdx = intakeQueue.indexOf(p.id);
          if (qIdx >= 0) intakeQueue.splice(qIdx, 1);
          p.location = "intake_response";
          inc.locationAtAssignment = "INTAKE";
          anchorForRoute = "INTAKE";
          inc.anchorAtAssignment = "INTAKE";
          locLabel = "Intake";
        }

        const route = computeRouteForAnchor(anchorForRoute, speed);
        inc.assignedSec = t;
        inc.nurseIndex = nurse.index;
        inc.outboundTravelSec = route.travelSec;

        nurse.busyEventId = inc.id;
        nurse.intervalStartSec = t;
        nurse.arrivedSec = t + route.travelSec;
        nurse.locationLabel = locLabel;
        nurse.anchorId = anchorForRoute;
        scheduleTime(nurse.arrivedSec);

        pushLog({
          tSec: t,
          type: "nurse_assigned",
          participantId: p.id,
          eventId: inc.id,
          seatId: p.seatId ?? undefined,
          nurseIndex: nurse.index,
          detail: `N${nurse.index} assigned to ${inc.id} at ${locLabel} (walk ${route.travelSec}s)`,
        });
      }
    }

    // Record exact queue series point & verify participant conservation at t
    recordSeriesPoint(t);
    checkConservation(t);

    curSec = getNextTimestamp(t);
  }

  // Record any still-active nurses at horizon so playback/timeline render them accurately
  for (const nurse of nurses) {
    if (nurse.busyEventId && nurse.intervalStartSec !== null) {
      const inc = incidents.get(nurse.busyEventId)!;
      const arrivedSec = nurse.arrivedSec ?? inc.arrivedSec ?? horizon + 1;
      const onSceneEndSec =
        nurse.onSceneEndSec ?? inc.onSceneEndSec ?? arrivedSec + onSceneSec[inc.kind];
      const returnedSec =
        nurse.freeAtSec ?? onSceneEndSec + (inc.outboundTravelSec ?? 0);
      nurseIntervals.push({
        nurseIndex: nurse.index,
        eventId: inc.id,
        participantId: inc.participantId,
        kind: inc.kind,
        locationLabel: nurse.locationLabel ?? String(inc.locationAtAssignment ?? "Intake"),
        anchorId: nurse.anchorId ?? "INTAKE",
        assignedSec: nurse.intervalStartSec,
        arrivedSec,
        onSceneEndSec,
        returnedSec,
      });
    }
  }

  // Exact nurse busy-seconds strictly clamped to [0, horizon]
  let totalNurseBusySec = 0;
  for (const iv of nurseIntervals) {
    totalNurseBusySec += Math.max(0, Math.min(horizon, iv.returnedSec) - iv.assignedSec);
  }

  // Build per-incident outcomes
  const incidentOutcomes: SandboxIncidentOutcome[] = Array.from(incidents.values())
    .sort((a, b) => a.onsetSec - b.onsetSec || a.id.localeCompare(b.id))
    .map((inc) => {
      const noticeLagSec = inc.noticedSec !== null ? inc.noticedSec - inc.onsetSec : null;
      const assignmentWaitSec =
        inc.assignedSec !== null && inc.noticedSec !== null ? inc.assignedSec - inc.noticedSec : null;
      const onsetToArrivalSec = inc.arrivedSec !== null ? inc.arrivedSec - inc.onsetSec : null;
      const bayWaitSec =
        inc.bayAdmittedSec !== null && inc.bayReadySec !== null
          ? inc.bayAdmittedSec - inc.bayReadySec
          : null;

      let codeBlueTargetStatus: SandboxIncidentOutcome["codeBlueTargetStatus"] = null;
      if (inc.kind === "code_blue") {
        if (onsetToArrivalSec !== null) {
          codeBlueTargetStatus = onsetToArrivalSec <= codeBlueTargetSec ? "met" : "missed";
        } else if (horizon - inc.onsetSec > codeBlueTargetSec) {
          codeBlueTargetStatus = "missed";
        } else {
          codeBlueTargetStatus = "pending";
        }
      }

      return {
        eventId: inc.id,
        participantId: inc.participantId,
        kind: inc.kind,
        onsetSec: inc.onsetSec,
        seatAtOnset: inc.seatAtOnset,
        locationAtAssignment: inc.locationAtAssignment,
        anchorAtAssignment: inc.anchorAtAssignment,
        noticedSec: inc.noticedSec,
        noticeMethod: inc.noticeMethod,
        assignedSec: inc.assignedSec,
        nurseIndex: inc.nurseIndex,
        arrivedSec: inc.arrivedSec,
        onSceneEndSec: inc.onSceneEndSec,
        bayAdmittedSec: inc.bayAdmittedSec,
        bayIndex: inc.bayIndex,
        bayEndSec: inc.bayEndSec,
        noticeLagSec,
        assignmentWaitSec,
        outboundTravelSec: inc.outboundTravelSec,
        onsetToArrivalSec,
        bayWaitSec,
        codeBlueTargetStatus,
      };
    });

  // Aggregate exact metrics
  const cohortStats = (kind: SandboxIncidentKind) => {
    const reached = incidentOutcomes
      .filter((o) => o.kind === kind && o.onsetToArrivalSec !== null)
      .map((o) => o.onsetToArrivalSec!);
    if (reached.length === 0) return { mean: null, max: null, count: 0 };
    const mean = Math.round((reached.reduce((a, b) => a + b, 0) / reached.length) * 10) / 10;
    return { mean, max: Math.max(...reached), count: reached.length };
  };

  const cbStats = cohortStats("code_blue");
  const painStats = cohortStats("pain");
  const sleepStats = cohortStats("sleep");

  const cbAll = incidentOutcomes.filter((o) => o.kind === "code_blue");
  const cbMet = cbAll.filter((o) => o.codeBlueTargetStatus === "met").length;
  const cbMissed = cbAll.filter((o) => o.codeBlueTargetStatus === "missed").length;
  const cbPending = cbAll.filter((o) => o.codeBlueTargetStatus === "pending").length;
  const cbRate =
    cbAll.length > 0 ? Math.round((cbMet / cbAll.length) * 1000) / 10 : null;

  const completedBayWaits = incidentOutcomes
    .filter((o) => o.bayWaitSec !== null)
    .map((o) => o.bayWaitSec!);
  const pendingBayWaits = Array.from(incidents.values())
    .filter((inc) => inc.bayReadySec !== null && inc.bayAdmittedSec === null)
    .map((inc) => horizon - inc.bayReadySec!);
  const bayEnds = incidentOutcomes.filter((o) => o.bayEndSec !== null).map((o) => o.bayEndSec!);

  const allDeparted = Array.from(participants.values()).every((p) => p.location === "departed");
  const allDepartedSec = allDeparted
    ? log.reduce((acc, e) => (e.type === "bay_complete" || e.type === "routine_departure" || e.type === "on_scene_complete" ? Math.max(acc, e.tSec) : acc), 0)
    : null;

  const availNurseSec = frozenPlan.nurses * horizon;
  const availBaySec = frozenPlan.doctorBays * horizon;

  return {
    planId: frozenPlan.id,
    planName: frozenPlan.name,
    workloadId: workload.id,
    modelVersion: SANDBOX_CONFIG.modelVersion,
    frozenPlan,
    incidents: incidentOutcomes,
    nurseIntervals,
    eventLog: log,
    queueSeries,
    metrics: {
      horizonSec: horizon,
      initialOccupiedSeats,
      initialIntakeOverflow,
      codeBlueCount: cbAll.length,
      codeBlueReachedCount: cbStats.count,
      codeBlueMeanResponseSec: cbStats.mean,
      codeBlueMaxResponseSec: cbStats.max,
      codeBlueMetTarget: cbMet,
      codeBlueMissedTarget: cbMissed,
      codeBluePendingTarget: cbPending,
      codeBlueTargetRatePct: cbRate,
      painMeanResponseSec: painStats.mean,
      painMaxResponseSec: painStats.max,
      painReachedCount: painStats.count,
      sleepMeanResponseSec: sleepStats.mean,
      sleepMaxResponseSec: sleepStats.max,
      sleepReachedCount: sleepStats.count,
      longestCompletedBayWaitSec: completedBayWaits.length > 0 ? Math.max(...completedBayWaits) : null,
      longestCurrentPendingBayWaitSec: pendingBayWaits.length > 0 ? Math.max(...pendingBayWaits) : null,
      lastBayServiceEndSec: bayEnds.length > 0 ? Math.max(...bayEnds) : null,
      allDepartedSec,
      totalNurseBusySec,
      availableNurseSec: availNurseSec,
      nurseUtilizationPct: Math.round((totalNurseBusySec / Math.max(1, availNurseSec)) * 1000) / 10,
      totalBayBusySec: areaBayBusy,
      availableBaySec: availBaySec,
      bayUtilizationPct: Math.round((areaBayBusy / Math.max(1, availBaySec)) * 1000) / 10,
      peakIntakeQueue: peakIntake,
      meanIntakeQueue: Math.round((areaIntake / Math.max(1, horizon)) * 100) / 100,
      peakAwaitingNurse: peakAwaitNurse,
      meanAwaitingNurse: Math.round((areaAwaitNurse / Math.max(1, horizon)) * 100) / 100,
      peakAwaitingBay: peakAwaitBay,
      meanAwaitingBay: Math.round((areaAwaitBay / Math.max(1, horizon)) * 100) / 100,
      unfinishedCounts: {
        inIntake: intakeQueue.length,
        awaitingNurse: awaitingNurseIds.length,
        inOnSceneOrTravel: nurses.filter((n) => n.busyEventId !== null).length,
        awaitingBay: awaitingBayIds.length,
        inBay: bays.filter((b) => b.eventId !== null).length,
      },
    },
    conservationVerified,
  };
}

/**
 * Reconstructs the exact synchronized room & resource snapshot at ANY playhead `tSec`
 * purely from the immutable event log & intervals (instant seek, zero look-ahead!).
 */
export function buildPlaybackSnapshotAt(
  workload: SandboxWorkload,
  result: SandboxPlanResult,
  tSec: number,
): SandboxPlaybackSnapshot {
  const plan = result.frozenPlan;
  const speed = workload.assumptions.travelSpeedUnitsPerSec;
  const pState = new Map<string, SandboxSnapshotParticipant>();
  for (const p of workload.participants) {
    pState.set(p.id, {
      participantId: p.id,
      location: "not_arrived",
      seatId: null,
      bayIndex: null,
      incidentId: null,
      incidentKind: null,
      incidentStage: "none",
      bayQueuePosition: null,
    });
  }

  const incidentKindById = new Map(workload.incidents.map((e) => [e.id, e.kind]));
  const intakeQueue: string[] = [];
  const intakeResponse: string[] = [];
  const awaitingNurse: string[] = [];
  const awaitingBay: string[] = [];
  const bays: (SandboxSnapshotParticipant | null)[] = Array.from({ length: plan.doctorBays }, () => null);

  for (const entry of result.eventLog) {
    if (entry.tSec > tSec) break;
    const p = entry.participantId ? pState.get(entry.participantId) : undefined;
    switch (entry.type) {
      case "arrival":
        if (p) {
          p.location = "intake";
          intakeQueue.push(p.participantId);
        }
        break;
      case "seated":
        if (p && entry.seatId) {
          const i = intakeQueue.indexOf(p.participantId);
          if (i >= 0) intakeQueue.splice(i, 1);
          p.location = "seated";
          p.seatId = entry.seatId;
        }
        break;
      case "routine_departure":
        if (p) {
          p.location = "departed";
          p.seatId = null;
        }
        break;
      case "incident_onset":
        if (p && entry.eventId) {
          p.incidentId = entry.eventId;
          p.incidentKind = incidentKindById.get(entry.eventId) ?? null;
          p.incidentStage = "unnoticed";
        }
        break;
      case "incident_noticed":
        if (p && entry.eventId) {
          p.incidentStage = "awaiting_nurse";
          awaitingNurse.push(entry.eventId);
        }
        break;
      case "nurse_assigned":
        if (p && entry.eventId) {
          const ni = awaitingNurse.indexOf(entry.eventId);
          if (ni >= 0) awaitingNurse.splice(ni, 1);
          if (p.location === "intake") {
            const qi = intakeQueue.indexOf(p.participantId);
            if (qi >= 0) intakeQueue.splice(qi, 1);
            p.location = "intake_response";
            intakeResponse.push(p.participantId);
          }
          p.incidentStage = "nurse_en_route";
        }
        break;
      case "nurse_arrived":
        if (p) p.incidentStage = "on_scene";
        break;
      case "on_scene_complete":
        if (p && entry.eventId) {
          if (p.incidentKind === "sleep") {
            p.location = "departed";
            p.seatId = null;
            p.incidentStage = "completed";
          } else {
            p.incidentStage = "awaiting_bay";
            awaitingBay.push(entry.eventId);
          }
        }
        break;
      case "bay_admitted":
        if (p && entry.eventId && entry.bayIndex) {
          const bi = awaitingBay.indexOf(entry.eventId);
          if (bi >= 0) awaitingBay.splice(bi, 1);
          if (p.location === "intake_response") {
            const ri = intakeResponse.indexOf(p.participantId);
            if (ri >= 0) intakeResponse.splice(ri, 1);
          }
          p.seatId = null;
          p.location = "in_bay";
          p.bayIndex = entry.bayIndex;
          p.incidentStage = "in_bay";
          bays[entry.bayIndex - 1] = p;
        }
        break;
      case "bay_complete":
        if (p && entry.bayIndex) {
          bays[entry.bayIndex - 1] = null;
          p.bayIndex = null;
          p.location = "departed";
          p.incidentStage = "completed";
        }
        break;
    }
  }

  // Assign 1-based bay queue positions
  awaitingBay.forEach((evId, idx) => {
    for (const p of pState.values()) {
      if (p.incidentId === evId) p.bayQueuePosition = idx + 1;
    }
  });

  const seatedBySeatId: Partial<Record<SandboxSeatId, SandboxSnapshotParticipant>> = {};
  let departedCount = 0;
  for (const p of pState.values()) {
    if (p.location === "seated" && p.seatId) seatedBySeatId[p.seatId] = p;
    if (p.location === "departed") departedCount += 1;
  }

  // Compute exact interpolated nurse token positions along modeled paths
  const nurses: SandboxNurseTokenState[] = Array.from({ length: plan.nurses }, (_, idx) => {
    const nIdx = idx + 1;
    const activeIv = result.nurseIntervals.find(
      (iv) => iv.nurseIndex === nIdx && tSec >= iv.assignedSec && tSec < iv.returnedSec,
    );
    if (!activeIv) {
      return {
        nurseIndex: nIdx,
        status: "idle",
        eventId: null,
        seatOrIntake: null,
        x: SANDBOX_DISPATCH_START[0] - (idx % 3) * 0.35,
        z: SANDBOX_DISPATCH_START[2] - 0.35 - Math.floor(idx / 3) * 0.35,
        freeAtSec: null,
      };
    }
    const route = computeRouteForAnchor(activeIv.anchorId, speed);
    if (tSec < activeIv.arrivedSec) {
      const u =
        activeIv.arrivedSec > activeIv.assignedSec
          ? (tSec - activeIv.assignedSec) / (activeIv.arrivedSec - activeIv.assignedSec)
          : 1;
      const pos = interpolateRouteXZ(route.points, u, false);
      return {
        nurseIndex: nIdx,
        status: "outbound",
        eventId: activeIv.eventId,
        seatOrIntake: activeIv.locationLabel,
        x: pos.x,
        z: pos.z,
        freeAtSec: activeIv.returnedSec,
      };
    }
    if (tSec < activeIv.onSceneEndSec) {
      const stop = route.points[route.points.length - 1];
      return {
        nurseIndex: nIdx,
        status: "on_scene",
        eventId: activeIv.eventId,
        seatOrIntake: activeIv.locationLabel,
        x: stop[0],
        z: stop[2],
        freeAtSec: activeIv.returnedSec,
      };
    }
    const u =
      activeIv.returnedSec > activeIv.onSceneEndSec
        ? (tSec - activeIv.onSceneEndSec) / (activeIv.returnedSec - activeIv.onSceneEndSec)
        : 1;
    const pos = interpolateRouteXZ(route.points, u, true);
    return {
      nurseIndex: nIdx,
      status: "returning",
      eventId: activeIv.eventId,
      seatOrIntake: activeIv.locationLabel,
      x: pos.x,
      z: pos.z,
      freeAtSec: activeIv.returnedSec,
    };
  });

  return {
    tSec,
    seatedBySeatId,
    intakeQueueIds: intakeQueue,
    intakeResponseIds: intakeResponse,
    awaitingNurseEventIds: awaitingNurse,
    awaitingBayEventIds: awaitingBay,
    bays,
    nurses,
    departedCount,
    activeOutageCameras: getActiveOutageCamerasAt(plan, tSec),
  };
}

/**
 * Finds the first timestamp where participant handling diverges between Plan A and Plan B
 * (ignoring roster-size differences at t = 0).
 */
export function findFirstDifferenceSec(
  resA: SandboxPlanResult,
  resB: SandboxPlanResult,
): number | null {
  const keyOf = (e: SandboxLogEntry) =>
    `${e.tSec}|${e.type}|${e.participantId ?? ""}|${e.eventId ?? ""}|${e.seatId ?? ""}`;
  const setA = resA.eventLog.map(keyOf);
  const setB = resB.eventLog.map(keyOf);
  const maxLen = Math.max(setA.length, setB.length);
  for (let i = 0; i < maxLen; i++) {
    if (setA[i] !== setB[i]) {
      const tA = resA.eventLog[i]?.tSec ?? Infinity;
      const tB = resB.eventLog[i]?.tSec ?? Infinity;
      const first = Math.min(tA, tB);
      return Number.isFinite(first) ? first : null;
    }
  }
  return null;
}

/**
 * Generates an event-derived, zero-hardcoding explanation of why an incident waited
 * (at notice/assignment AND at the doctor bay) respecting cursor time `atSec` (no look-ahead!).
 */
export function explainIncidentWait(
  result: SandboxPlanResult,
  eventId: string,
  atSec?: number,
): SandboxWaitExplanation | null {
  const inc = result.incidents.find((o) => o.eventId === eventId);
  if (!inc) return null;
  const cursor = atSec ?? result.metrics.horizonSec;
  const seatLabel = inc.locationAtAssignment ?? inc.seatAtOnset ?? "Intake";

  const busyNursesAtNotice =
    inc.noticedSec !== null && inc.noticedSec <= cursor
      ? result.nurseIntervals
          .filter(
            (iv) =>
              iv.eventId !== inc.eventId &&
              iv.assignedSec <= inc.noticedSec! &&
              iv.returnedSec > inc.noticedSec!,
          )
          .map((iv) => ({
            nurseIndex: iv.nurseIndex,
            eventId: iv.eventId,
            locationLabel: iv.locationLabel,
            freeAtSec: iv.returnedSec,
          }))
      : [];

  const bayHoldersAtReady =
    inc.onSceneEndSec !== null && inc.onSceneEndSec <= cursor
      ? result.incidents
          .filter(
            (other) =>
              other.eventId !== inc.eventId &&
              other.bayAdmittedSec !== null &&
              other.bayEndSec !== null &&
              other.bayAdmittedSec <= inc.onSceneEndSec! &&
              other.bayEndSec > inc.onSceneEndSec!,
          )
          .map((other) => ({
            bayIndex: other.bayIndex ?? 1,
            eventId: other.eventId,
            seatLabel: other.locationAtAssignment ?? other.seatAtOnset ?? "Intake",
            freeAtSec: other.bayEndSec!,
          }))
      : [];

  let formulaBreakdown = "Awaiting arrival within displayed cursor.";
  if (inc.arrivedSec !== null && inc.arrivedSec <= cursor) {
    formulaBreakdown = `${inc.noticeLagSec ?? 0} + ${inc.assignmentWaitSec ?? 0} + ${inc.outboundTravelSec ?? 0} = ${inc.onsetToArrivalSec ?? 0} s (notice + nurse wait + walk)`;
  } else if (inc.assignedSec !== null && inc.assignedSec <= cursor) {
    formulaBreakdown = `${inc.noticeLagSec ?? 0} s notice + ${inc.assignmentWaitSec ?? 0} s nurse wait (N${inc.nurseIndex} en route, ${inc.outboundTravelSec ?? 0} s walk)`;
  } else if (inc.noticedSec !== null && inc.noticedSec <= cursor) {
    const waitingNow = Math.max(0, cursor - inc.noticedSec);
    formulaBreakdown = `${inc.noticeLagSec ?? 0} s notice + ${waitingNow} s awaiting free nurse so far`;
  }

  const parts: string[] = [];
  if (inc.noticedSec !== null && inc.noticedSec <= cursor) {
    if ((inc.assignmentWaitSec ?? 0) > 0 || (inc.assignedSec === null || inc.assignedSec > cursor)) {
      const busyDesc = busyNursesAtNotice
        .map((n) => `N${n.nurseIndex} on ${n.locationLabel} (${n.eventId})`)
        .join(", ");
      const waitClause =
        inc.assignedSec !== null && inc.assignedSec <= cursor
          ? `waited ${inc.assignmentWaitSec} s until N${inc.nurseIndex} freed at ${inc.assignedSec} s`
          : `is awaiting a free nurse`;
      parts.push(
        `At notice (${inc.noticedSec} s), ${seatLabel} ${waitClause}${busyDesc ? ` because ${busyDesc} were busy` : ""}.`,
      );
    } else {
      parts.push(
        `At notice (${inc.noticedSec} s), N${inc.nurseIndex} was immediately free and left for ${seatLabel} with 0 s wait.`,
      );
    }
  }
  if (inc.bayAdmittedSec !== null && inc.bayAdmittedSec <= cursor && (inc.bayWaitSec ?? 0) > 0) {
    parts.push(
      `After on-scene work finished at ${inc.onSceneEndSec} s, ${seatLabel} waited ${inc.bayWaitSec} s for Doctor Bay ${inc.bayIndex} (admitted ${inc.bayAdmittedSec} s).`,
    );
  } else if (inc.onSceneEndSec !== null && inc.onSceneEndSec <= cursor && inc.bayAdmittedSec === null) {
    parts.push(`Ready for a doctor bay since ${inc.onSceneEndSec} s; all ${result.frozenPlan.doctorBays} bay(s) busy.`);
  }

  return {
    eventId: inc.eventId,
    participantId: inc.participantId,
    seatLabel: String(seatLabel),
    kind: inc.kind,
    summary: parts.join(" ") || `No delay recorded for ${seatLabel} by ${cursor} s.`,
    formulaBreakdown,
    busyNursesAtNotice,
    bayHoldersAtReady,
  };
}
