"use client";

import { create } from "zustand";
import { getRuntimeSuiteFlags } from "./featureRegistry";
import { useRewindStore } from "@/lib/rewind/useRewindStore";
import { useGuardianStore } from "@/lib/guardian/useGuardianStore";
import { useOracleStore } from "@/lib/oracle/useOracleStore";
import { useEmergencyStore } from "@/lib/emergency/useEmergencyStore";
import { useSandboxStore } from "@/lib/sandbox/useSandboxStore";
import { useAcademyStore } from "@/lib/academy/useAcademyStore";

export type SuiteWorkspaceTool =
  | "rewind"
  | "guardian"
  | "oracle"
  | "emergency"
  | "sandbox"
  | "academy"
  | "sos_qr";

export interface SuiteInterruptionNotice {
  id: number;
  kind: "code_blue" | "urgent_sos";
  message: string;
  seatId?: string;
  atMs: number;
}

interface SuiteWorkspaceState {
  activeTool: SuiteWorkspaceTool | null;
  previousTool: SuiteWorkspaceTool | null;
  /** Inspected seat inside secondary tools — NEVER mutates useWardStore.selectedSeatId! */
  inspectedSeatId: string | null;
  /** Scroll position captured before opening a workspace so closing restores cleanly. */
  returnScrollY: number | null;
  /** Pointer/dialog-safe deferred interruption banner (M4). */
  interruptionNotice: SuiteInterruptionNotice | null;

  openTool: (
    tool: SuiteWorkspaceTool,
    opts?: {
      seatId?: string;
      clipId?: string;
      guardianTab?: "signal" | "planner";
    },
  ) => void;
  closeTool: () => void;
  returnToPreviousTool: () => void;
  dismissInterruptionNotice: () => void;

  /**
   * M4 Interruption Coordinator:
   *  - Pauses Sandbox playback, Academy active shifts, and private demos on a genuinely new operational Code Blue.
   *  - Keeps Rewind/Guardian/Oracle live observation active.
   *  - Surfaces Command (if enabled and safe) or posts a non-disruptive alert strip if a modal/pointer gesture is active.
   */
  handleOperationalCodeBlueInterruption: (opts: {
    seatId: string;
    deferLayoutShift: boolean;
  }) => void;

  /**
   * M4 Interruption Coordinator for urgent Patient Requests (Silent SOS):
   *  - Pauses obscuring exercises (Sandbox/Academy) so the urgent request strip is immediately visible & actionable.
   *  - NEVER mutates clinical status or steals Command Mode focus.
   */
  handleUrgentSosInterruption: (opts: { seatId?: string; count: number }) => void;

  resetSession: () => void;
}

function closeOtherToolStores(except: SuiteWorkspaceTool | null) {
  if (except !== "rewind") {
    try {
      const s = useRewindStore.getState();
      if (s.isOpen) s.closePlayer();
    } catch {}
  }
  if (except !== "guardian") {
    try {
      const s = useGuardianStore.getState();
      if (s.isOpen) s.closeInspector();
    } catch {}
  }
  if (except !== "oracle") {
    try {
      const s = useOracleStore.getState();
      if (s.isOpen) s.closeOracle();
    } catch {}
  }
  if (except !== "sandbox") {
    try {
      const s = useSandboxStore.getState();
      if (s.playing) s.setPlaying(false);
      if (s.isOpen) s.closeSandbox();
    } catch {}
  }
  if (except !== "academy") {
    try {
      const s = useAcademyStore.getState();
      if (s.isOpen) s.closeAcademy();
    } catch {}
  }
  if (except !== "emergency") {
    try {
      const s = useEmergencyStore.getState();
      if (s.live.viewMode === "expanded") s.minimizeCommandPanel();
    } catch {}
  }
}

export const useSuiteWorkspaceStore = create<SuiteWorkspaceState>((set, get) => ({
  activeTool: null,
  previousTool: null,
  inspectedSeatId: null,
  returnScrollY: null,
  interruptionNotice: null,

  openTool: (tool, opts) => {
    const flags = getRuntimeSuiteFlags();
    const allowed: Record<SuiteWorkspaceTool, boolean> = {
      rewind: flags.rewind,
      guardian: flags.guardian,
      oracle: flags.oracle,
      emergency: flags.emergency,
      sandbox: flags.sandbox,
      academy: flags.academy,
      sos_qr: flags.sos,
    };
    if (!allowed[tool]) return;

    const cur = get();
    const nextPrev =
      cur.activeTool && cur.activeTool !== tool ? cur.activeTool : cur.previousTool;
    const scrollY =
      cur.activeTool === null && typeof window !== "undefined" ? window.scrollY : cur.returnScrollY;

    // Keep only ONE active secondary workspace at a time (M2)
    closeOtherToolStores(tool);

    // Sync target tool's internal view state cleanly (zero live-ward side effects!)
    try {
      if (tool === "rewind") {
        const rs = useRewindStore.getState();
        if (opts?.clipId) {
          rs.openIncident(opts.clipId);
        } else if (rs.incidents.length > 0) {
          rs.openIncident(rs.incidents[0].id);
        } else {
          rs.openCompare();
        }
      } else if (tool === "guardian") {
        const gs = useGuardianStore.getState();
        gs.openInspector({ tab: opts?.guardianTab ?? "signal", seatId: opts?.seatId });
      } else if (tool === "oracle") {
        const os = useOracleStore.getState();
        os.openOracle(opts?.seatId ? { seatId: opts.seatId } : undefined);
      } else if (tool === "emergency") {
        const es = useEmergencyStore.getState();
        es.openCommandPanel();
      } else if (tool === "sandbox") {
        const sb = useSandboxStore.getState();
        if (!sb.isOpen) sb.openSandbox();
      } else if (tool === "academy") {
        const ac = useAcademyStore.getState();
        if (!ac.isOpen) ac.openAcademy();
      }
    } catch {
      /* isolate tool store errors */
    }

    set({
      activeTool: tool,
      previousTool: nextPrev,
      inspectedSeatId: opts?.seatId ?? cur.inspectedSeatId,
      returnScrollY: scrollY,
    });
  },

  closeTool: () => {
    const cur = get();
    const prevTool = cur.activeTool;
    closeOtherToolStores(null);
    if (prevTool === "emergency") {
      try {
        useEmergencyStore.getState().minimizeCommandPanel();
      } catch {}
    }
    const restoreY = cur.returnScrollY;
    set({
      activeTool: null,
      previousTool: prevTool ?? cur.previousTool,
      returnScrollY: null,
    });
    if (typeof window !== "undefined" && restoreY !== null) {
      requestAnimationFrame(() => {
        window.scrollTo({ top: restoreY, behavior: "auto" });
      });
    }
  },

  returnToPreviousTool: () => {
    const prev = get().previousTool;
    if (prev) get().openTool(prev);
  },

  dismissInterruptionNotice: () => set({ interruptionNotice: null }),

  handleOperationalCodeBlueInterruption: ({ seatId, deferLayoutShift }) => {
    const flags = getRuntimeSuiteFlags();

    // Always pause exercises & synthetic demos immediately (M4)
    try {
      if (flags.sandbox) {
        useSandboxStore.getState().pauseForRealEmergency();
      }
    } catch {}
    try {
      if (flags.academy) {
        const ac = useAcademyStore.getState();
        if (ac.isOpen && (ac.phase === "running" || ac.phase === "countdown")) {
          ac.pauseExercise("real_ward_emergency");
        }
      }
    } catch {}
    try {
      if (flags.guardian) {
        const g = useGuardianStore.getState();
        if (g.demoPlaying) g.setDemoPlaying(false);
      }
    } catch {}
    try {
      if (flags.oracle) {
        const o = useOracleStore.getState();
        if (o.examplePlaying) o.setExamplePlaying(false);
      }
    } catch {}

    // If reviewing a Rewind clip, keep the clip & cursor pinned (M4) while surfacing Command strip!
    const curTool = get().activeTool;
    if (flags.emergency && !deferLayoutShift && curTool !== "rewind") {
      get().openTool("emergency", { seatId });
    }

    set({
      interruptionNotice: {
        id: Date.now(),
        kind: "code_blue",
        seatId,
        message: `New operational Code Blue on ${seatId} — exercises paused.`,
        atMs: Date.now(),
      },
    });
  },

  handleUrgentSosInterruption: ({ seatId, count }) => {
    const flags = getRuntimeSuiteFlags();
    const curTool = get().activeTool;

    // Pause obscuring exercises (Sandbox / Academy) without mutating clinical ward or Command focus (M4)
    if (curTool === "sandbox" && flags.sandbox) {
      try {
        useSandboxStore.getState().pauseForRealEmergency();
      } catch {}
    }
    if (curTool === "academy" && flags.academy) {
      try {
        const ac = useAcademyStore.getState();
        if (ac.isOpen && (ac.phase === "running" || ac.phase === "countdown")) {
          ac.pauseExercise("real_ward_emergency");
        }
      } catch {}
    }

    set({
      interruptionNotice: {
        id: Date.now(),
        kind: "urgent_sos",
        seatId,
        message: seatId
          ? `Urgent Patient Request from ${seatId} (${count} unacknowledged).`
          : `${count} unacknowledged urgent Patient Request${count > 1 ? "s" : ""}.`,
        atMs: Date.now(),
      },
    });
  },

  resetSession: () => {
    closeOtherToolStores(null);
    set({
      activeTool: null,
      previousTool: null,
      inspectedSeatId: null,
      returnScrollY: null,
      interruptionNotice: null,
    });
  },
}));
