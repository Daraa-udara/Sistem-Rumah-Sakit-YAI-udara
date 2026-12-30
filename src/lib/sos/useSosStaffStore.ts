"use client";

import { create } from "zustand";
import { isSilentSosEnabled, SOS_CONFIG, type SosCloseReason, type SosSeatId } from "./config";
import type {
  SosLocationRecord,
  SosStaffActionType,
  SosStaffIdentity,
  SosStaffQueueResponse,
  SosStaffRequestView,
  SosStaffRole,
} from "./types";

export type SosConnectionState =
  | "idle"
  | "unauthorized"
  | "connected"
  | "stale"
  | "unavailable"
  | "disabled";

interface SosStaffStoreState {
  connectionState: SosConnectionState;
  staff: SosStaffIdentity | null;
  requests: SosStaffRequestView[];
  locations: SosLocationRecord[];
  summary: SosStaffQueueResponse["summary"];
  serverClockOffsetMs: number;
  lastSyncedAtMs: number | null;
  lastError: string | null;
  actionFeedbackById: Record<string, string>;
  drawerOpen: boolean;

  // Actions
  setDrawerOpen: (open: boolean) => void;
  authorizeLocalDemoStaff: (role: SosStaffRole) => Promise<boolean>;
  signOutSosStaff: () => Promise<void>;
  refreshQueue: () => Promise<void>;
  refreshLocations: () => Promise<void>;
  performAction: (params: {
    requestId: string;
    action: SosStaffActionType;
    expectedVersion: number;
    closeReason?: SosCloseReason;
  }) => Promise<{ ok: boolean; error?: string }>;
  manageLocation: (params: {
    seatId: SosSeatId;
    operation: "set_enabled" | "rotate";
    enabled?: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  resetDemoQueue: () => Promise<boolean>;
  clearLocalState: () => void;
}

const EMPTY_SUMMARY: SosStaffQueueResponse["summary"] = {
  openCount: 0,
  urgentOpenCount: 0,
  unacknowledgedUrgentCount: 0,
  oldestUnseenUrgentAtMs: null,
  inProgressCount: 0,
  closedCount: 0,
};

export const useSosStaffStore = create<SosStaffStoreState>((set, get) => ({
  connectionState: isSilentSosEnabled() ? "idle" : "disabled",
  staff: null,
  requests: [],
  locations: [],
  summary: EMPTY_SUMMARY,
  serverClockOffsetMs: 0,
  lastSyncedAtMs: null,
  lastError: null,
  actionFeedbackById: {},
  drawerOpen: false,

  setDrawerOpen: (open) => set({ drawerOpen: open }),

  authorizeLocalDemoStaff: async (role) => {
    if (!isSilentSosEnabled()) return false;
    try {
      const res = await fetch("/api/sos/staff/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
        cache: "no-store",
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        set({
          connectionState: "unauthorized",
          lastError: data.error ?? "Unable to authorize local demo staff session.",
        });
        return false;
      }
      const data = (await res.json()) as { authenticated: boolean; staff: SosStaffIdentity | null };
      if (data.authenticated && data.staff) {
        set({ staff: data.staff, lastError: null });
        await Promise.all([get().refreshQueue(), get().refreshLocations()]);
        return true;
      }
      return false;
    } catch {
      set({ connectionState: "unavailable", lastError: "Silent SOS service unavailable." });
      return false;
    }
  },

  signOutSosStaff: async () => {
    try {
      await fetch("/api/sos/staff/session", { method: "DELETE", cache: "no-store" });
    } catch {
      /* ignore */
    }
    set({
      connectionState: isSilentSosEnabled() ? "unauthorized" : "disabled",
      staff: null,
      requests: [],
      locations: [],
      summary: EMPTY_SUMMARY,
      lastError: null,
      actionFeedbackById: {},
    });
  },

  refreshQueue: async () => {
    if (!isSilentSosEnabled()) {
      set({ connectionState: "disabled" });
      return;
    }
    try {
      const res = await fetch("/api/sos/staff/queue", { cache: "no-store" });
      if (res.status === 404) {
        set({ connectionState: "disabled", lastError: null });
        return;
      }
      if (res.status === 401 || res.status === 403) {
        set({
          connectionState: "unauthorized",
          staff: null,
          requests: [],
          summary: EMPTY_SUMMARY,
          lastError: null,
        });
        return;
      }
      if (!res.ok) {
        set((prev) => ({
          connectionState: prev.lastSyncedAtMs ? "stale" : "unavailable",
          lastError: "Unable to load patient requests.",
        }));
        return;
      }
      const data = (await res.json()) as SosStaffQueueResponse;
      const now = Date.now();
      set({
        connectionState: "connected",
        staff: data.staff,
        requests: data.requests,
        summary: data.summary,
        serverClockOffsetMs: data.serverTimeMs - now,
        lastSyncedAtMs: now,
        lastError: null,
      });
    } catch {
      set((prev) => ({
        connectionState: prev.lastSyncedAtMs ? "stale" : "unavailable",
        lastError: "Connection to Silent SOS service lost.",
      }));
    }
  },

  refreshLocations: async () => {
    if (!isSilentSosEnabled()) return;
    try {
      const res = await fetch("/api/sos/staff/locations", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { locations: SosLocationRecord[] };
      if (Array.isArray(data.locations)) {
        set({ locations: data.locations });
      }
    } catch {
      /* handled by queue poll */
    }
  },

  performAction: async ({ requestId, action, expectedVersion, closeReason }) => {
    try {
      const res = await fetch(`/api/sos/staff/requests/${encodeURIComponent(requestId)}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, expectedVersion, closeReason }),
        cache: "no-store",
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        request?: SosStaffRequestView;
      };
      await get().refreshQueue();
      if (!res.ok) {
        const msg = data.error ?? "Action could not be completed.";
        set((s) => ({
          actionFeedbackById: { ...s.actionFeedbackById, [requestId]: msg },
        }));
        return { ok: false, error: msg };
      }
      set((s) => {
        const next = { ...s.actionFeedbackById };
        delete next[requestId];
        return { actionFeedbackById: next };
      });
      return { ok: true };
    } catch {
      const msg = "Connection failed — request state was not changed.";
      set((s) => ({
        actionFeedbackById: { ...s.actionFeedbackById, [requestId]: msg },
      }));
      return { ok: false, error: msg };
    }
  },

  manageLocation: async (params) => {
    try {
      const res = await fetch("/api/sos/staff/locations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(params),
        cache: "no-store",
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        return { ok: false, error: data.error ?? "Could not update seat QR label." };
      }
      await get().refreshLocations();
      return { ok: true };
    } catch {
      return { ok: false, error: "Unable to reach Silent SOS service." };
    }
  },

  resetDemoQueue: async () => {
    try {
      const res = await fetch("/api/sos/staff/reset", { method: "POST", cache: "no-store" });
      if (!res.ok) return false;
      await get().refreshQueue();
      return true;
    } catch {
      return false;
    }
  },

  clearLocalState: () => {
    set({
      connectionState: isSilentSosEnabled() ? "idle" : "disabled",
      staff: null,
      requests: [],
      locations: [],
      summary: EMPTY_SUMMARY,
      lastSyncedAtMs: null,
      lastError: null,
      actionFeedbackById: {},
      drawerOpen: false,
    });
  },
}));

/**
 * Shared singleton visibility-aware polling controller for staff screens.
 * Uses reference counting so mounting multiple components never creates duplicate polls
 * or leaking listeners across open/close cycles.
 */
let subscriberCount = 0;
let pollTimer: ReturnType<typeof setTimeout> | null = null;
let inFlight = false;
let backoffMs: number = SOS_CONFIG.staffPollIntervalMs;
let listenersAttached = false;

async function runPollTick() {
  if (subscriberCount <= 0 || !isSilentSosEnabled()) return;
  if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
  if (inFlight) return;
  inFlight = true;
  try {
    await useSosStaffStore.getState().refreshQueue();
    const state = useSosStaffStore.getState().connectionState;
    if (state === "connected") {
      backoffMs = SOS_CONFIG.staffPollIntervalMs;
    } else if (state === "unauthorized" || state === "disabled") {
      backoffMs = 4000;
    } else {
      backoffMs = Math.min(SOS_CONFIG.maxPollBackoffMs, Math.round(backoffMs * 1.6));
    }
  } finally {
    inFlight = false;
    if (subscriberCount > 0 && isSilentSosEnabled()) {
      pollTimer = setTimeout(() => void runPollTick(), backoffMs);
    }
  }
}

function handleVisibilityOrOnline() {
  if (subscriberCount <= 0 || !isSilentSosEnabled()) return;
  if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
  if (pollTimer) {
    clearTimeout(pollTimer);
    pollTimer = null;
  }
  backoffMs = SOS_CONFIG.staffPollIntervalMs;
  void runPollTick();
}

export function subscribeSosStaffFeed(opts?: { autoDemoRole?: SosStaffRole }): () => void {
  if (!isSilentSosEnabled() || typeof window === "undefined") {
    return () => {};
  }
  subscriberCount += 1;

  if (!listenersAttached) {
    listenersAttached = true;
    document.addEventListener("visibilitychange", handleVisibilityOrOnline);
    window.addEventListener("online", handleVisibilityOrOnline);
  }

  if (subscriberCount === 1) {
    backoffMs = SOS_CONFIG.staffPollIntervalMs;
    // Check current staff session first; if in local dev loopback & unauthorized & autoDemoRole specified, check without forcing cross-role overwrite
    void (async () => {
      await useSosStaffStore.getState().refreshQueue();
      const cur = useSosStaffStore.getState();
      if (
        cur.connectionState === "unauthorized" &&
        opts?.autoDemoRole &&
        process.env.NODE_ENV !== "production" &&
        (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1")
      ) {
        await useSosStaffStore.getState().authorizeLocalDemoStaff(opts.autoDemoRole);
      } else if (cur.connectionState === "connected" && cur.locations.length === 0) {
        await useSosStaffStore.getState().refreshLocations();
      }
      if (subscriberCount > 0 && !pollTimer) {
        pollTimer = setTimeout(() => void runPollTick(), backoffMs);
      }
    })();
  }

  return () => {
    subscriberCount = Math.max(0, subscriberCount - 1);
    if (subscriberCount === 0) {
      if (pollTimer) {
        clearTimeout(pollTimer);
        pollTimer = null;
      }
      if (listenersAttached) {
        listenersAttached = false;
        document.removeEventListener("visibilitychange", handleVisibilityOrOnline);
        window.removeEventListener("online", handleVisibilityOrOnline);
      }
    }
  };
}
