import { isEmergencyCommandEnabled } from "./config";
import {
  registerEmergencyDispatchBoundary,
  unregisterEmergencyDispatchBoundary,
  useEmergencyStore,
} from "./useEmergencyStore";
import { isWardEngineOwner, useWardStore } from "@/store/useWardStore";
import { wardEngine } from "@/lib/wardEngine";
import type { EmergencyReconcileInput } from "./types";

let dashboardActive = false;
let storeUnsub: (() => void) | null = null;

function buildReconcileInput(isBaselineSync: boolean): EmergencyReconcileInput {
  const s = useWardStore.getState();
  return {
    seats: s.seats,
    events: s.events,
    nurseTasks: s.nurseTasks,
    nurses: s.nurses,
    source: s.source,
    simRunning: s.sim.running,
    clock: s.clock,
    nowMonoMs: typeof performance !== "undefined" ? performance.now() : Date.now(),
    nowWallMs: Date.now(),
    isBaselineSync,
  };
}

function hasBlockingDialogOrInput(): boolean {
  if (typeof document === "undefined") return false;
  if (document.querySelector('[role="dialog"][aria-modal="true"]')) return true;
  const active = document.activeElement;
  if (
    active &&
    (active.tagName === "INPUT" ||
      active.tagName === "TEXTAREA" ||
      active.tagName === "SELECT" ||
      (active as HTMLElement).isContentEditable)
  ) {
    return true;
  }
  return false;
}

/**
 * Isolated, fail-safe bridge between WatchGuard ward state and Emergency Command Mode.
 *
 * - 100% no-op when NEXT_PUBLIC_WATCHGUARD_EMERGENCY_COMMAND is disabled.
 * - Subscribes to accepted ward commits ONLY while `/dashboard` is active.
 * - Reconciles initial/hydrated/reset state as baseline (ZERO auto takeover on refresh!).
 * - Routes real dispatch strictly through the active ward owner's single frontdesk path.
 */
export const emergencyBridge = {
  activateDashboard() {
    if (!isEmergencyCommandEnabled()) return;
    dashboardActive = true;
    try {
      registerEmergencyDispatchBoundary({
        isActiveWardOwner: () => isWardEngineOwner(),
        readLatestSeatStatus: (seatId) => {
          const seat = useWardStore.getState().seats.find((x) => x.id === seatId);
          return { found: Boolean(seat), status: seat?.status ?? "EMPTY" };
        },
        executeFrontdeskDispatch: (seatId) => {
          if (!isWardEngineOwner()) {
            return {
              ok: false,
              error: "Passive tab — dispatch is only allowed on the active ward owner tab.",
            };
          }
          wardEngine.triggerScenario(seatId, "dispatch_nurse", "frontdesk");
          return { ok: true };
        },
      });

      // Baseline reconciliation after dashboard mount (does NOT auto-expand pre-existing alerts!)
      useEmergencyStore.getState().reconcileWard(buildReconcileInput(true));

      if (!storeUnsub) {
        let prevSeats = useWardStore.getState().seats;
        let prevEvents = useWardStore.getState().events;
        let prevTasks = useWardStore.getState().nurseTasks;
        let prevSimRunning = useWardStore.getState().sim.running;
        storeUnsub = useWardStore.subscribe((state) => {
          if (!dashboardActive) return;
          if (
            state.seats === prevSeats &&
            state.events === prevEvents &&
            state.nurseTasks === prevTasks &&
            state.sim.running === prevSimRunning
          ) {
            return;
          }
          prevSeats = state.seats;
          prevEvents = state.events;
          prevTasks = state.nurseTasks;
          prevSimRunning = state.sim.running;
          try {
            useEmergencyStore
              .getState()
              .reconcileWard(buildReconcileInput(false), {
                deferAutoExpand: hasBlockingDialogOrInput(),
              });
          } catch {
            /* isolate failure so clinical dashboard never crashes */
          }
        });
      }
    } catch {
      /* isolate failure */
    }
  },

  disposeDashboard() {
    dashboardActive = false;
    if (storeUnsub) {
      storeUnsub();
      storeUnsub = null;
    }
    unregisterEmergencyDispatchBoundary();
    if (!isEmergencyCommandEnabled()) return;
    try {
      useEmergencyStore.getState().resetSession();
    } catch {
      /* isolate */
    }
  },

  onWardReset() {
    if (!isEmergencyCommandEnabled() || !dashboardActive) return;
    try {
      useEmergencyStore.getState().resetSession();
      useEmergencyStore.getState().reconcileWard(buildReconcileInput(true));
    } catch {
      /* isolate */
    }
  },

  clearSession() {
    if (!isEmergencyCommandEnabled()) return;
    try {
      useEmergencyStore.getState().resetSession();
    } catch {
      /* isolate */
    }
  },
};
