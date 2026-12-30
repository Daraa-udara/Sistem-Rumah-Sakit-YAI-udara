import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  SOS_CATEGORIES,
  SOS_CLOSE_REASONS,
  SOS_CONFIG,
  SOS_PUBLIC_SEAT_CATALOG,
  SOS_SEAT_IDS,
  type SosCategoryCode,
  type SosCloseReason,
  type SosSeatId,
} from "./config";
import type {
  SosHistoryEntry,
  SosLocationRecord,
  SosPatientReceiptView,
  SosPublicLocationView,
  SosRequestRecord,
  SosStaffActionType,
  SosStaffIdentity,
  SosStaffQueueResponse,
  SosStaffRequestView,
  SosStaffRole,
} from "./types";

/**
 * Isolated, transactional local server store for WatchGuard Silent SOS (Feature #06).
 *
 * Storage choice & restart behavior:
 * - Persists synthetic demo records & opaque seat tags as an atomic JSON file in
 *   `os.tmpdir()/watchguard-silent-sos-local-v1.json` (overrideable via
 *   `WATCHGUARD_SOS_STORE_PATH` in isolated unit tests).
 * - Survives normal Next.js dev reloads and restarts so printed QR codes and open
 *   requests remain consistent across independent browser contexts.
 * - Strictly separate from `useWardStore`, `BroadcastChannel`, clinical telemetry,
 *   and Firebase RTDB.
 */

interface StoredPatientSession {
  sidHash: string;
  createdAtMs: number;
  expiresAtMs: number;
  submitTimestamps: number[];
}

interface StoredStaffSession {
  sidHash: string;
  staff: SosStaffIdentity;
  createdAtMs: number;
  expiresAtMs: number;
}

interface IdempotencyRecord {
  keyHash: string;
  requestId: string;
  action: string;
  createdAtMs: number;
}

interface SosPersistedState {
  schemaVersion: 1;
  nextRequestSeq: number;
  locations: Record<SosSeatId, SosLocationRecord>;
  requests: SosRequestRecord[];
  idempotency: Record<string, IdempotencyRecord>;
  patientSessions: Record<string, StoredPatientSession>;
  staffSessions: Record<string, StoredStaffSession>;
}

const DEFAULT_OPAQUE_TAGS: Record<SosSeatId, string> = {
  A1: "wg-a1-7k4m",
  A2: "wg-a2-3n8q",
  A3: "wg-a3-5v2p",
  A4: "wg-a4-8c6r",
  B1: "wg-b1-4t9w",
  B2: "wg-b2-6h3y",
  B3: "wg-b3-9p2x",
  B4: "wg-b4-2m7z",
};

const SYNTHETIC_STAFF_PROFILES: Record<SosStaffRole, SosStaffIdentity> = {
  frontdesk: {
    staffId: "demo-fd-01",
    displayName: "Frontdesk Lead (Local Demo)",
    role: "frontdesk",
    facilityId: SOS_CONFIG.facilityId,
  },
  nurse: {
    staffId: "demo-rn-02",
    displayName: "Nurse Sari (Local Demo)",
    role: "nurse",
    facilityId: SOS_CONFIG.facilityId,
  },
};

export interface SosResult<T> {
  ok: boolean;
  status: number;
  data?: T;
  error?: string;
  code?: string;
}

function sha256(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

function randomToken(bytes = 24): string {
  return crypto.randomBytes(bytes).toString("base64url");
}

function generateNewOpaqueTag(seatId: SosSeatId): string {
  const suffix = crypto.randomBytes(3).toString("hex").slice(0, 5);
  return `wg-${seatId.toLowerCase()}-${suffix}`;
}

function createInitialLocations(nowMs: number): Record<SosSeatId, SosLocationRecord> {
  const out = {} as Record<SosSeatId, SosLocationRecord>;
  for (const seatId of SOS_SEAT_IDS) {
    out[seatId] = {
      seatId,
      zone: SOS_PUBLIC_SEAT_CATALOG[seatId].zone,
      tag: DEFAULT_OPAQUE_TAGS[seatId],
      enabled: true,
      rotatedAtMs: nowMs,
      retiredTags: [],
    };
  }
  return out;
}

function createEmptyState(nowMs: number): SosPersistedState {
  return {
    schemaVersion: 1,
    nextRequestSeq: 1,
    locations: createInitialLocations(nowMs),
    requests: [],
    idempotency: {},
    patientSessions: {},
    staffSessions: {},
  };
}

function toPatientView(r: SosRequestRecord, nowMs: number): SosPatientReceiptView {
  return {
    id: r.id,
    shortRef: r.shortRef,
    seatId: r.seatId,
    zone: r.zone,
    category: r.category,
    initialCategory: r.initialCategory,
    urgent: r.urgent,
    status: r.status,
    version: r.version,
    needVersion: r.needVersion,
    acknowledgedNeedVersion: r.acknowledgedNeedVersion,
    createdAtMs: r.createdAtMs,
    updatedAtMs: r.updatedAtMs,
    escalatedAtMs: r.escalatedAtMs,
    acknowledgedAtMs: r.acknowledgedAtMs,
    respondingAtMs: r.respondingAtMs,
    closedAtMs: r.closedAtMs,
    patientCorrectionFlag: r.patientCorrectionFlag,
    serverTimeMs: nowMs,
  };
}

function toStaffView(r: SosRequestRecord): SosStaffRequestView {
  const { patientSessionHash: _p, tabHandleHash: _t, ...rest } = r;
  void _p;
  void _t;
  return {
    ...rest,
    history: [...rest.history],
  };
}

function compareStaffQueuePriority(a: SosRequestRecord, b: SosRequestRecord): number {
  const aOpen = a.status !== "CLOSED";
  const bOpen = b.status !== "CLOSED";
  if (aOpen !== bOpen) return aOpen ? -1 : 1;

  if (aOpen && bOpen) {
    const aUnseenUrgent = a.urgent && a.acknowledgedNeedVersion < a.needVersion;
    const bUnseenUrgent = b.urgent && b.acknowledgedNeedVersion < b.needVersion;
    if (aUnseenUrgent !== bUnseenUrgent) return aUnseenUrgent ? -1 : 1;

    if (a.urgent !== b.urgent) return a.urgent ? -1 : 1;

    // Oldest active/urgent first
    const aTime = a.urgent ? a.escalatedAtMs ?? a.createdAtMs : a.createdAtMs;
    const bTime = b.urgent ? b.escalatedAtMs ?? b.createdAtMs : b.createdAtMs;
    if (aTime !== bTime) return aTime - bTime;
  } else {
    // Closed: newest closed first
    const cDiff = (b.closedAtMs ?? b.updatedAtMs) - (a.closedAtMs ?? a.updatedAtMs);
    if (cDiff !== 0) return cDiff;
  }

  return a.id.localeCompare(b.id);
}

export class LocalSosServerStore {
  private readonly filePath: string;
  private memoryFallback: SosPersistedState | null = null;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(customFilePath?: string) {
    let defaultPath = "/tmp/watchguard-silent-sos-local-v1.json";
    try {
      defaultPath = path.join(os.tmpdir(), "watchguard-silent-sos-local-v1.json");
    } catch {
      /* Workers isolate fallback — uses memoryFallback */
    }
    this.filePath =
      customFilePath ??
      process.env.WATCHGUARD_SOS_STORE_PATH ??
      defaultPath;
  }

  private runSerialized<T>(fn: () => T): Promise<T> {
    const next = this.queue.then(fn, fn);
    this.queue = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  private loadState(nowMs: number): SosPersistedState {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, "utf8");
        const parsed = JSON.parse(raw) as SosPersistedState;
        if (parsed && parsed.schemaVersion === 1 && parsed.locations && Array.isArray(parsed.requests)) {
          return parsed;
        }
      }
    } catch {
      if (this.memoryFallback) return this.memoryFallback;
    }
    const fresh = this.memoryFallback ?? createEmptyState(nowMs);
    this.saveState(fresh);
    return fresh;
  }

  private saveState(state: SosPersistedState): void {
    this.memoryFallback = state;
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      const tmp = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(state), "utf8");
      fs.renameSync(tmp, this.filePath);
    } catch {
      // Fallback to in-memory only if filesystem is read-only (e.g., serverless sandbox)
    }
  }

  private pruneExpired(state: SosPersistedState, nowMs: number): void {
    for (const [k, s] of Object.entries(state.patientSessions)) {
      if (s.expiresAtMs <= nowMs) delete state.patientSessions[k];
    }
    for (const [k, s] of Object.entries(state.staffSessions)) {
      if (s.expiresAtMs <= nowMs) delete state.staffSessions[k];
    }
    // Bound closed requests while NEVER silently discarding open requests
    const open = state.requests.filter((r) => r.status !== "CLOSED");
    const closed = state.requests
      .filter((r) => r.status === "CLOSED")
      .sort((a, b) => (b.closedAtMs ?? b.updatedAtMs) - (a.closedAtMs ?? a.updatedAtMs));
    const maxClosed = Math.max(20, SOS_CONFIG.maxRequestsRetained - open.length);
    if (closed.length > maxClosed) {
      const keptClosed = closed.slice(0, maxClosed);
      state.requests = [...open, ...keptClosed];
    }
    // Keep idempotency entries bounded (6 hours)
    for (const [k, entry] of Object.entries(state.idempotency)) {
      if (nowMs - entry.createdAtMs > 6 * 60 * 60 * 1000) {
        delete state.idempotency[k];
      }
    }
  }

  /** Resolves an opaque public location tag. Never returns request history or clinical data. */
  async resolvePublicLocation(
    tag: string,
    nowMs = Date.now(),
  ): Promise<SosResult<SosPublicLocationView & { retired?: boolean }>> {
    return this.runSerialized(() => {
      const clean = tag.trim();
      if (!clean || clean.length > 64) {
        return { ok: false, status: 404, code: "LOCATION_NOT_FOUND", error: "Location code not recognized." };
      }
      const state = this.loadState(nowMs);
      for (const seatId of SOS_SEAT_IDS) {
        const loc = state.locations[seatId];
        if (loc.tag === clean) {
          const meta = SOS_PUBLIC_SEAT_CATALOG[seatId];
          return {
            ok: true,
            status: 200,
            data: {
              tag: loc.tag,
              seatId: loc.seatId,
              seatLabel: meta.seatLabel,
              zone: loc.zone,
              zoneLabelEn: meta.zoneLabelEn,
              zoneLabelId: meta.zoneLabelId,
              facilityLabel: SOS_CONFIG.facilityLabel,
              enabled: loc.enabled,
              serverTimeMs: nowMs,
            },
          };
        }
        if (loc.retiredTags.includes(clean)) {
          const meta = SOS_PUBLIC_SEAT_CATALOG[seatId];
          return {
            ok: true,
            status: 200,
            data: {
              tag: clean,
              seatId: loc.seatId,
              seatLabel: meta.seatLabel,
              zone: loc.zone,
              zoneLabelEn: meta.zoneLabelEn,
              zoneLabelId: meta.zoneLabelId,
              facilityLabel: SOS_CONFIG.facilityLabel,
              enabled: false,
              retired: true,
              serverTimeMs: nowMs,
            },
          };
        }
      }
      return { ok: false, status: 404, code: "LOCATION_NOT_FOUND", error: "Location code not recognized." };
    });
  }

  /** Ensures or issues a private server-managed patient session token (separate from clinician auth). */
  async ensurePatientSession(
    existingToken: string | null | undefined,
    nowMs = Date.now(),
  ): Promise<{ rawToken: string; sidHash: string; isNew: boolean }> {
    return this.runSerialized(() => {
      const state = this.loadState(nowMs);
      this.pruneExpired(state, nowMs);

      if (existingToken && existingToken.length >= 16) {
        const h = sha256(existingToken);
        const existing = state.patientSessions[h];
        if (existing && existing.expiresAtMs > nowMs) {
          existing.expiresAtMs = nowMs + SOS_CONFIG.patientSessionTtlMs;
          this.saveState(state);
          return { rawToken: existingToken, sidHash: h, isNew: false };
        }
      }

      const rawToken = randomToken(24);
      const sidHash = sha256(rawToken);
      state.patientSessions[sidHash] = {
        sidHash,
        createdAtMs: nowMs,
        expiresAtMs: nowMs + SOS_CONFIG.patientSessionTtlMs,
        submitTimestamps: [],
      };
      this.saveState(state);
      return { rawToken, sidHash, isNew: true };
    });
  }

  /** Submits a patient help request atomically with idempotency and per-session rate limiting. */
  async submitPatientRequest(params: {
    patientToken: string;
    tabHandle: string;
    locationTag: string;
    category: SosCategoryCode;
    idempotencyKey: string;
    nowMs?: number;
  }): Promise<SosResult<{ receipt: SosPatientReceiptView; deduplicated: boolean }>> {
    const nowMs = params.nowMs ?? Date.now();
    return this.runSerialized(() => {
      if (!params.patientToken || !params.tabHandle || params.tabHandle.length < 8) {
        return { ok: false, status: 401, code: "SESSION_REQUIRED", error: "Missing private patient session." };
      }
      if (!SOS_CATEGORIES.includes(params.category)) {
        return { ok: false, status: 400, code: "INVALID_CATEGORY", error: "Unsupported assistance category." };
      }
      if (!params.idempotencyKey || params.idempotencyKey.length < 8 || params.idempotencyKey.length > 128) {
        return { ok: false, status: 400, code: "INVALID_IDEMPOTENCY", error: "Missing idempotency key." };
      }

      const state = this.loadState(nowMs);
      this.pruneExpired(state, nowMs);

      const sidHash = sha256(params.patientToken);
      const tabHash = sha256(params.tabHandle);
      const session = state.patientSessions[sidHash];
      if (!session || session.expiresAtMs <= nowMs) {
        return { ok: false, status: 401, code: "SESSION_EXPIRED", error: "Patient session expired. Please reload." };
      }

      // 1. Check exact idempotency key first (safe replay on retry or double-tap)
      const idemComposite = sha256(`submit:${sidHash}:${tabHash}:${params.locationTag}:${params.idempotencyKey}`);
      const existingIdem = state.idempotency[idemComposite];
      if (existingIdem) {
        const existingReq = state.requests.find((r) => r.id === existingIdem.requestId);
        if (existingReq) {
          return {
            ok: true,
            status: 200,
            data: { receipt: toPatientView(existingReq, nowMs), deduplicated: true },
          };
        }
      }

      // 2. Validate active location tag on the server (never trust client seatId!)
      const activeLoc = Object.values(state.locations).find((l) => l.tag === params.locationTag);
      if (!activeLoc) {
        return { ok: false, status: 404, code: "LOCATION_INVALID", error: "Chair code is invalid or retired." };
      }
      if (!activeLoc.enabled) {
        return { ok: false, status: 403, code: "LOCATION_DISABLED", error: "This chair code is disabled." };
      }

      // 3. If this exact (patientSession, tabHandle) ALREADY has an open request at this seat,
      //    prevent duplicate ticket spam (if URGENT_HELP, escalate in-place; otherwise return existing open ticket!)
      const openOwn = state.requests.find(
        (r) =>
          r.status !== "CLOSED" &&
          r.patientSessionHash === sidHash &&
          r.tabHandleHash === tabHash &&
          r.seatId === activeLoc.seatId,
      );
      if (openOwn) {
        if (params.category === "URGENT_HELP" && !openOwn.urgent) {
          openOwn.category = "URGENT_HELP";
          openOwn.urgent = true;
          openOwn.escalatedAtMs = nowMs;
          openOwn.updatedAtMs = nowMs;
          openOwn.version += 1;
          openOwn.needVersion += 1;
          openOwn.history.push({
            id: `h-${openOwn.id}-${openOwn.version}`,
            atMs: nowMs,
            kind: "ESCALATED_URGENT",
            actorType: "patient",
            actorLabel: `Patient (${openOwn.seatId})`,
            detail: "Urgency increased to: I need help now (requires new acknowledgement)",
            needVersion: openOwn.needVersion,
            version: openOwn.version,
          });
          if (openOwn.history.length > SOS_CONFIG.maxHistoryPerRequest) {
            openOwn.history = openOwn.history.slice(-SOS_CONFIG.maxHistoryPerRequest);
          }
          state.idempotency[idemComposite] = {
            keyHash: idemComposite,
            requestId: openOwn.id,
            action: "submit_escalate",
            createdAtMs: nowMs,
          };
          this.saveState(state);
        }
        return {
          ok: true,
          status: 200,
          data: { receipt: toPatientView(openOwn, nowMs), deduplicated: true },
        };
      }

      // 4. Per-session burst rate limiting (never blocks other chairs on same hospital Wi-Fi)
      session.submitTimestamps = session.submitTimestamps.filter(
        (ts) => nowMs - ts < SOS_CONFIG.rateLimitWindowMs,
      );
      if (session.submitTimestamps.length >= SOS_CONFIG.rateLimitMaxSubmitsPerSession) {
        return {
          ok: false,
          status: 429,
          code: "RATE_LIMITED",
          error: "Too many requests in a short time. Please alert someone nearby if you need help now.",
        };
      }
      session.submitTimestamps.push(nowMs);

      // 5. Commit new request atomically
      const seq = state.nextRequestSeq++;
      const id = `SOS-${String(seq).padStart(4, "0")}`;
      const shortRef = `#${String(seq).padStart(3, "0")}`;
      const isUrgent = params.category === "URGENT_HELP";

      const record: SosRequestRecord = {
        id,
        shortRef,
        facilityId: SOS_CONFIG.facilityId,
        seatId: activeLoc.seatId,
        zone: activeLoc.zone,
        locationTag: activeLoc.tag,
        category: params.category,
        initialCategory: params.category,
        urgent: isUrgent,
        status: "OPEN",
        version: 1,
        needVersion: 1,
        acknowledgedNeedVersion: 0,
        createdAtMs: nowMs,
        updatedAtMs: nowMs,
        escalatedAtMs: isUrgent ? nowMs : null,
        acknowledgedAtMs: null,
        acknowledgedBy: null,
        ownerStaffId: null,
        ownerName: null,
        claimedAtMs: null,
        respondingAtMs: null,
        closedAtMs: null,
        closedBy: null,
        closeReason: null,
        patientCorrectionFlag: false,
        patientCorrectionAtMs: null,
        patientSessionHash: sidHash,
        tabHandleHash: tabHash,
        history: [
          {
            id: `h-${id}-1`,
            atMs: nowMs,
            kind: "SUBMITTED",
            actorType: "patient",
            actorLabel: `Patient button (${activeLoc.seatId})`,
            detail: `Request received (${params.category})`,
            needVersion: 1,
            version: 1,
          },
        ],
      };

      state.requests.push(record);
      state.idempotency[idemComposite] = {
        keyHash: idemComposite,
        requestId: id,
        action: "submit",
        createdAtMs: nowMs,
      };
      this.saveState(state);

      return {
        ok: true,
        status: 201,
        data: { receipt: toPatientView(record, nowMs), deduplicated: false },
      };
    });
  }

  /** Reads the patient's own request receipt (scoped strictly to session + tab handle). */
  async getPatientRequest(params: {
    patientToken: string;
    tabHandle: string;
    requestId: string;
    nowMs?: number;
  }): Promise<SosResult<{ receipt: SosPatientReceiptView }>> {
    const nowMs = params.nowMs ?? Date.now();
    return this.runSerialized(() => {
      if (!params.patientToken || !params.tabHandle) {
        return { ok: false, status: 401, code: "UNAUTHORIZED", error: "Private receipt session required." };
      }
      const state = this.loadState(nowMs);
      const sidHash = sha256(params.patientToken);
      const tabHash = sha256(params.tabHandle);
      const session = state.patientSessions[sidHash];
      if (!session || session.expiresAtMs <= nowMs) {
        return { ok: false, status: 401, code: "SESSION_EXPIRED", error: "Receipt access expired." };
      }
      const req = state.requests.find(
        (r) => r.id === params.requestId && r.patientSessionHash === sidHash && r.tabHandleHash === tabHash,
      );
      if (!req) {
        return { ok: false, status: 404, code: "RECEIPT_NOT_FOUND", error: "Receipt not found for this session." };
      }
      return { ok: true, status: 200, data: { receipt: toPatientView(req, nowMs) } };
    });
  }

  /** Recovers the active open request for this exact (patientSession, tabHandle, locationTag) after refresh or lost POST response. */
  async reconcileOwnActiveRequest(params: {
    patientToken: string;
    tabHandle: string;
    locationTag: string;
    idempotencyKey?: string | null;
    nowMs?: number;
  }): Promise<SosResult<{ receipt: SosPatientReceiptView | null }>> {
    const nowMs = params.nowMs ?? Date.now();
    return this.runSerialized(() => {
      if (!params.patientToken || !params.tabHandle) {
        return { ok: true, status: 200, data: { receipt: null } };
      }
      const state = this.loadState(nowMs);
      const sidHash = sha256(params.patientToken);
      const tabHash = sha256(params.tabHandle);
      const session = state.patientSessions[sidHash];
      if (!session || session.expiresAtMs <= nowMs) {
        return { ok: true, status: 200, data: { receipt: null } };
      }

      if (params.idempotencyKey) {
        const idemComposite = sha256(`submit:${sidHash}:${tabHash}:${params.locationTag}:${params.idempotencyKey}`);
        const entry = state.idempotency[idemComposite];
        if (entry) {
          const found = state.requests.find(
            (r) => r.id === entry.requestId && r.patientSessionHash === sidHash && r.tabHandleHash === tabHash,
          );
          if (found) return { ok: true, status: 200, data: { receipt: toPatientView(found, nowMs) } };
        }
      }

      const activeLoc = Object.values(state.locations).find((l) => l.tag === params.locationTag);
      if (!activeLoc) return { ok: true, status: 200, data: { receipt: null } };

      const matching = state.requests
        .filter(
          (r) =>
            r.patientSessionHash === sidHash &&
            r.tabHandleHash === tabHash &&
            r.seatId === activeLoc.seatId &&
            r.status !== "CLOSED",
        )
        .sort((a, b) => b.createdAtMs - a.createdAtMs);

      return {
        ok: true,
        status: 200,
        data: { receipt: matching[0] ? toPatientView(matching[0], nowMs) : null },
      };
    });
  }

  /** Patient update on own open request: escalate to URGENT_HELP or flag Sent by mistake. */
  async updatePatientRequest(params: {
    patientToken: string;
    tabHandle: string;
    requestId: string;
    action: "escalate_urgent" | "sent_by_mistake";
    idempotencyKey: string;
    nowMs?: number;
  }): Promise<SosResult<{ receipt: SosPatientReceiptView }>> {
    const nowMs = params.nowMs ?? Date.now();
    return this.runSerialized(() => {
      if (!params.patientToken || !params.tabHandle) {
        return { ok: false, status: 401, code: "UNAUTHORIZED", error: "Private receipt session required." };
      }
      const state = this.loadState(nowMs);
      const sidHash = sha256(params.patientToken);
      const tabHash = sha256(params.tabHandle);
      const session = state.patientSessions[sidHash];
      if (!session || session.expiresAtMs <= nowMs) {
        return { ok: false, status: 401, code: "SESSION_EXPIRED", error: "Receipt access expired." };
      }
      const req = state.requests.find(
        (r) => r.id === params.requestId && r.patientSessionHash === sidHash && r.tabHandleHash === tabHash,
      );
      if (!req) {
        return { ok: false, status: 404, code: "RECEIPT_NOT_FOUND", error: "Request not found for this session." };
      }
      if (req.status === "CLOSED") {
        return { ok: false, status: 409, code: "ALREADY_CLOSED", error: "This request is already closed." };
      }

      const idemComposite = sha256(`upd:${params.action}:${sidHash}:${tabHash}:${req.id}:${params.idempotencyKey}`);
      if (state.idempotency[idemComposite]) {
        return { ok: true, status: 200, data: { receipt: toPatientView(req, nowMs) } };
      }

      if (params.action === "escalate_urgent") {
        // Idempotent if already urgent and unacknowledged — never spams needVersion
        if (!req.urgent || req.acknowledgedNeedVersion >= req.needVersion) {
          req.category = "URGENT_HELP";
          req.urgent = true;
          req.escalatedAtMs = nowMs;
          req.updatedAtMs = nowMs;
          req.version += 1;
          req.needVersion += 1;
          req.history.push({
            id: `h-${req.id}-${req.version}`,
            atMs: nowMs,
            kind: "ESCALATED_URGENT",
            actorType: "patient",
            actorLabel: `Patient (${req.seatId})`,
            detail: "Urgent update: I need help now — new staff acknowledgement required",
            needVersion: req.needVersion,
            version: req.version,
          });
        }
      } else if (params.action === "sent_by_mistake") {
        if (!req.patientCorrectionFlag) {
          req.patientCorrectionFlag = true;
          req.patientCorrectionAtMs = nowMs;
          req.updatedAtMs = nowMs;
          req.version += 1;
          req.history.push({
            id: `h-${req.id}-${req.version}`,
            atMs: nowMs,
            kind: "PATIENT_CORRECTION",
            actorType: "patient",
            actorLabel: `Patient (${req.seatId})`,
            detail: "Patient noted: Sent by mistake (staff review required before closing)",
            needVersion: req.needVersion,
            version: req.version,
          });
        }
      }

      if (req.history.length > SOS_CONFIG.maxHistoryPerRequest) {
        req.history = req.history.slice(-SOS_CONFIG.maxHistoryPerRequest);
      }

      state.idempotency[idemComposite] = {
        keyHash: idemComposite,
        requestId: req.id,
        action: params.action,
        createdAtMs: nowMs,
      };
      this.saveState(state);
      return { ok: true, status: 200, data: { receipt: toPatientView(req, nowMs) } };
    });
  }

  /** Provisions an isolated local-demo staff session (frontdesk or nurse). */
  async createLocalDemoStaffSession(
    role: SosStaffRole,
    nowMs = Date.now(),
  ): Promise<{ rawToken: string; staff: SosStaffIdentity }> {
    return this.runSerialized(() => {
      const state = this.loadState(nowMs);
      this.pruneExpired(state, nowMs);
      const staff = SYNTHETIC_STAFF_PROFILES[role];
      const rawToken = randomToken(24);
      const sidHash = sha256(rawToken);
      state.staffSessions[sidHash] = {
        sidHash,
        staff,
        createdAtMs: nowMs,
        expiresAtMs: nowMs + SOS_CONFIG.staffSessionTtlMs,
      };
      this.saveState(state);
      return { rawToken, staff };
    });
  }

  /** Verifies a staff session cookie against the authoritative server session store. */
  async verifyStaffSession(
    rawToken: string | null | undefined,
    nowMs = Date.now(),
  ): Promise<SosStaffIdentity | null> {
    if (!rawToken || rawToken.length < 16) return null;
    return this.runSerialized(() => {
      const state = this.loadState(nowMs);
      const sidHash = sha256(rawToken);
      const sess = state.staffSessions[sidHash];
      if (!sess || sess.expiresAtMs <= nowMs) return null;
      return sess.staff;
    });
  }

  async clearStaffSession(rawToken: string | null | undefined, nowMs = Date.now()): Promise<void> {
    if (!rawToken) return;
    return this.runSerialized(() => {
      const state = this.loadState(nowMs);
      delete state.staffSessions[sha256(rawToken)];
      this.saveState(state);
    });
  }

  /** Reads the full prioritized staff queue for an authorized staff member. */
  async getStaffQueue(
    staff: SosStaffIdentity,
    nowMs = Date.now(),
  ): Promise<SosStaffQueueResponse> {
    return this.runSerialized(() => {
      const state = this.loadState(nowMs);
      const sorted = [...state.requests].sort(compareStaffQueuePriority);
      const open = sorted.filter((r) => r.status !== "CLOSED");
      const urgentOpen = open.filter((r) => r.urgent);
      const unseenUrgent = urgentOpen.filter((r) => r.acknowledgedNeedVersion < r.needVersion);
      const oldestUnseenUrgentAtMs =
        unseenUrgent.length > 0
          ? Math.min(...unseenUrgent.map((r) => r.escalatedAtMs ?? r.createdAtMs))
          : null;

      return {
        serverTimeMs: nowMs,
        staff,
        requests: sorted.map(toStaffView),
        summary: {
          openCount: open.length,
          urgentOpenCount: urgentOpen.length,
          unacknowledgedUrgentCount: unseenUrgent.length,
          oldestUnseenUrgentAtMs,
          inProgressCount: open.filter((r) => r.status === "RESPONDING").length,
          closedCount: sorted.length - open.length,
        },
      };
    });
  }

  /** Atomic concurrency-safe staff state transition. */
  async applyStaffAction(params: {
    staff: SosStaffIdentity;
    requestId: string;
    action: SosStaffActionType;
    expectedVersion: number;
    closeReason?: SosCloseReason;
    nowMs?: number;
  }): Promise<SosResult<{ request: SosStaffRequestView }>> {
    const nowMs = params.nowMs ?? Date.now();
    return this.runSerialized(() => {
      const state = this.loadState(nowMs);
      const req = state.requests.find((r) => r.id === params.requestId);
      if (!req) {
        return { ok: false, status: 404, code: "NOT_FOUND", error: "Request not found." };
      }

      if (req.status === "CLOSED") {
        return {
          ok: false,
          status: 409,
          code: "ALREADY_CLOSED",
          error: "This request is already closed.",
          data: { request: toStaffView(req) },
        };
      }

      if (req.version !== params.expectedVersion) {
        return {
          ok: false,
          status: 409,
          code: "VERSION_CONFLICT",
          error: "This request was updated by another action. Review the latest state first.",
          data: { request: toStaffView(req) },
        };
      }

      const pushHistory = (kind: SosHistoryEntry["kind"], detail: string) => {
        req.history.push({
          id: `h-${req.id}-${req.version}`,
          atMs: nowMs,
          kind,
          actorType: "staff",
          actorLabel: params.staff.displayName,
          detail,
          needVersion: req.needVersion,
          version: req.version,
        });
        if (req.history.length > SOS_CONFIG.maxHistoryPerRequest) {
          req.history = req.history.slice(-SOS_CONFIG.maxHistoryPerRequest);
        }
      };

      switch (params.action) {
        case "acknowledge": {
          if (req.acknowledgedNeedVersion >= req.needVersion) {
            return { ok: true, status: 200, data: { request: toStaffView(req) } };
          }
          req.acknowledgedNeedVersion = req.needVersion;
          req.acknowledgedAtMs = nowMs;
          req.acknowledgedBy = params.staff.displayName;
          if (req.status === "OPEN") req.status = "ACKNOWLEDGED";
          req.updatedAtMs = nowMs;
          req.version += 1;
          pushHistory(
            "ACKNOWLEDGED",
            req.needVersion > 1
              ? `Acknowledged urgent update (v${req.needVersion})`
              : "Acknowledged patient request",
          );
          break;
        }

        case "take": {
          if (req.ownerStaffId && req.ownerStaffId !== params.staff.staffId) {
            return {
              ok: false,
              status: 409,
              code: "ALREADY_CLAIMED",
              error: `Already claimed by ${req.ownerName ?? "another staff member"}.`,
              data: { request: toStaffView(req) },
            };
          }
          const needsAck = req.acknowledgedNeedVersion < req.needVersion;
          req.ownerStaffId = params.staff.staffId;
          req.ownerName = params.staff.displayName;
          req.claimedAtMs = nowMs;
          if (needsAck) {
            req.acknowledgedNeedVersion = req.needVersion;
            req.acknowledgedAtMs = nowMs;
            req.acknowledgedBy = params.staff.displayName;
          }
          if (req.status === "OPEN") req.status = "ACKNOWLEDGED";
          req.updatedAtMs = nowMs;
          req.version += 1;
          pushHistory(
            "CLAIMED",
            needsAck
              ? `Claimed request and acknowledged current need (v${req.needVersion})`
              : "Claimed request",
          );
          break;
        }

        case "start_responding": {
          if (!req.ownerStaffId) {
            return {
              ok: false,
              status: 409,
              code: "CLAIM_REQUIRED",
              error: "Claim the request before marking it in progress.",
              data: { request: toStaffView(req) },
            };
          }
          if (req.ownerStaffId !== params.staff.staffId) {
            return {
              ok: false,
              status: 409,
              code: "OWNER_MISMATCH",
              error: `Owned by ${req.ownerName ?? "another staff member"}.`,
              data: { request: toStaffView(req) },
            };
          }
          const needsAck = req.acknowledgedNeedVersion < req.needVersion;
          if (needsAck) {
            req.acknowledgedNeedVersion = req.needVersion;
            req.acknowledgedAtMs = nowMs;
            req.acknowledgedBy = params.staff.displayName;
          }
          req.status = "RESPONDING";
          req.respondingAtMs = nowMs;
          req.updatedAtMs = nowMs;
          req.version += 1;
          pushHistory("RESPONDING", "Marked request as in progress (responding)");
          break;
        }

        case "release": {
          if (req.ownerStaffId !== params.staff.staffId) {
            return {
              ok: false,
              status: 409,
              code: "OWNER_MISMATCH",
              error: "Only the current owner can release this claim.",
              data: { request: toStaffView(req) },
            };
          }
          req.ownerStaffId = null;
          req.ownerName = null;
          req.claimedAtMs = null;
          req.status = req.acknowledgedNeedVersion > 0 ? "ACKNOWLEDGED" : "OPEN";
          req.updatedAtMs = nowMs;
          req.version += 1;
          pushHistory("RELEASED", "Released claim back to team queue");
          break;
        }

        case "close": {
          if (req.acknowledgedNeedVersion < req.needVersion) {
            return {
              ok: false,
              status: 409,
              code: "UNACKNOWLEDGED_UPDATE",
              error: "Cannot close before acknowledging the latest urgent update.",
              data: { request: toStaffView(req) },
            };
          }
          const reason = params.closeReason;
          if (!reason || !SOS_CLOSE_REASONS.includes(reason)) {
            return { ok: false, status: 400, code: "CLOSE_REASON_REQUIRED", error: "Select a closing reason." };
          }
          req.status = "CLOSED";
          req.closedAtMs = nowMs;
          req.closedBy = params.staff.displayName;
          req.closeReason = reason;
          req.updatedAtMs = nowMs;
          req.version += 1;
          pushHistory("CLOSED", `Closed request (${reason})`);
          break;
        }

        default:
          return { ok: false, status: 400, code: "INVALID_ACTION", error: "Unsupported staff action." };
      }

      this.saveState(state);
      return { ok: true, status: 200, data: { request: toStaffView(req) } };
    });
  }

  /** Lists all 8 seat QR tags for authorized staff QR card management. */
  async listLocations(nowMs = Date.now()): Promise<SosLocationRecord[]> {
    return this.runSerialized(() => {
      const state = this.loadState(nowMs);
      return SOS_SEAT_IDS.map((sid) => ({
        ...state.locations[sid],
        retiredTags: [...state.locations[sid].retiredTags],
      }));
    });
  }

  /** Controlled staff tag management: disable/enable or rotate opaque tag without erasing active requests. */
  async manageLocation(params: {
    seatId: SosSeatId;
    operation: "set_enabled" | "rotate";
    enabled?: boolean;
    nowMs?: number;
  }): Promise<SosResult<SosLocationRecord>> {
    const nowMs = params.nowMs ?? Date.now();
    return this.runSerialized(() => {
      if (!SOS_SEAT_IDS.includes(params.seatId)) {
        return { ok: false, status: 400, code: "INVALID_SEAT", error: "Unknown seat ID." };
      }
      const state = this.loadState(nowMs);
      const loc = state.locations[params.seatId];
      if (params.operation === "set_enabled") {
        loc.enabled = Boolean(params.enabled);
      } else if (params.operation === "rotate") {
        loc.retiredTags = [...loc.retiredTags.slice(-9), loc.tag];
        loc.tag = generateNewOpaqueTag(params.seatId);
        loc.enabled = true;
        loc.rotatedAtMs = nowMs;
      }
      this.saveState(state);
      return { ok: true, status: 200, data: { ...loc, retiredTags: [...loc.retiredTags] } };
    });
  }

  /** Demo-only reset: clears synthetic requests & temporary patient sessions while preserving QR tags (or optionally resetting tags). */
  async resetDemoRequests(nowMs = Date.now()): Promise<void> {
    return this.runSerialized(() => {
      const state = this.loadState(nowMs);
      state.requests = [];
      state.idempotency = {};
      state.patientSessions = {};
      state.nextRequestSeq = 1;
      this.saveState(state);
    });
  }
}

// Singleton local demo store shared across Next.js route handlers in the same Node process
const globalForSos = globalThis as unknown as { __watchguardSosStore?: LocalSosServerStore };

export function getLocalSosStore(): LocalSosServerStore {
  if (!globalForSos.__watchguardSosStore) {
    globalForSos.__watchguardSosStore = new LocalSosServerStore();
  }
  return globalForSos.__watchguardSosStore;
}
