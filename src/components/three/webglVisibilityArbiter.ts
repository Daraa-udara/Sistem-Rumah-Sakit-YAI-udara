/**
 * Strict Mutual-Exclusion WebGL Visibility Arbiter.
 * Guarantees AT MOST ONE WebGL canvas ("hospital" OR "guide") renders on any frame,
 * eliminating dual-GPU contention across the 3D Hospital Tour -> AI Vision Guide boundary.
 */

export type WebGLOwner = "hospital" | "guide";

const ratios: Record<WebGLOwner, number> = {
  hospital: 1,
  guide: 0,
};

let currentActive: WebGLOwner | null = "hospital";
const listeners = new Set<(owner: WebGLOwner | null) => void>();

function recompute() {
  let next: WebGLOwner | null = null;
  if (ratios.hospital > 0 && ratios.guide > 0) {
    // Strictly award WebGL to whichever section covers more of the viewport
    next = ratios.guide >= ratios.hospital ? "guide" : "hospital";
  } else if (ratios.hospital > 0) {
    next = "hospital";
  } else if (ratios.guide > 0) {
    next = "guide";
  }
  if (next !== currentActive) {
    currentActive = next;
    if (typeof document !== "undefined") {
      document.documentElement.dataset.watchguardArbiter = currentActive ?? "none";
    }
    listeners.forEach((fn) => fn(currentActive));
  }
}

export function reportWebGLVisibility(owner: WebGLOwner, intersectionRatio: number) {
  ratios[owner] = intersectionRatio > 0.001 ? intersectionRatio : 0;
  recompute();
}

export function subscribeWebGLOwner(fn: (owner: WebGLOwner | null) => void): () => void {
  listeners.add(fn);
  if (typeof document !== "undefined") {
    document.documentElement.dataset.watchguardArbiter = currentActive ?? "none";
  }
  fn(currentActive);
  return () => {
    listeners.delete(fn);
  };
}
