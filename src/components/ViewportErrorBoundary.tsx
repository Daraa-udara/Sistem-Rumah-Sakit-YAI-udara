"use client";

import React, { Component } from "react";
import { AlertTriangle, LayoutGrid, RotateCcw } from "lucide-react";

interface Props {
  title: string;
  description?: string;
  onFallbackToSim?: () => void;
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string | null;
}

/**
 * Reusable Bright Clinical Error Boundary isolating MediaPipe WASM / Canvas 2D
 * and Three.js / WebGL viewports so a hardware/browser glitch never crashes the dashboard.
 */
export default class ViewportErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, errorMessage: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error?.message || "Unexpected rendering or WASM interruption.",
    };
  }

  componentDidCatch(error: Error) {
    console.warn(`[WatchGuard Viewport Boundary: ${this.props.title}]`, error);
  }

  handleRetry = () => {
    this.setState({ hasError: false, errorMessage: null });
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="grid min-h-[340px] place-items-center rounded-2xl border border-amber-200 bg-amber-50/70 p-6 text-center">
        <div className="max-w-md space-y-3">
          <div className="mx-auto grid h-11 w-11 place-items-center rounded-2xl border border-amber-300 bg-white text-amber-600 shadow-2xs">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <h3 className="font-display text-base font-bold text-slate-900">
            {this.props.title} Paused Safely
          </h3>
          <p className="text-xs leading-relaxed text-slate-600">
            {this.props.description ??
              "This viewport encountered a local GPU, camera, or WASM interruption. Frontdesk telemetry and all other modes remain online."}
          </p>
          {this.state.errorMessage && (
            <div className="rounded-lg border border-amber-200 bg-white px-3 py-1.5 font-mono text-[10.5px] text-amber-900">
              {this.state.errorMessage}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button onClick={this.handleRetry} className="btn-primary !px-3.5 !py-2 text-xs">
              <RotateCcw className="h-3.5 w-3.5" />
              Retry Viewport
            </button>
            {this.props.onFallbackToSim && (
              <button
                onClick={() => {
                  this.setState({ hasError: false, errorMessage: null });
                  this.props.onFallbackToSim?.();
                }}
                className="btn-ghost !px-3.5 !py-2 text-xs"
              >
                <LayoutGrid className="h-3.5 w-3.5 text-sky-600" />
                Switch to 2D Simulation
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }
}
