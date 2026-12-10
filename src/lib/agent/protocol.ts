import type { BiometricMetrics, ClinicalKpis, NurseMember, SeatState } from "@/lib/types";

export type ClinicalToolName =
  | "inspect_ward_telemetry"
  | "draft_code_blue_dispatch"
  | "draft_pain_priority_escort"
  | "draft_sleeping_wellness_check";

export type ClinicalAction =
  | {
      tool: "draft_code_blue_dispatch";
      input: {
        seat_id: string;
        nurse_id: string;
        doctor_bay: string;
        urgency_note: string;
      };
    }
  | {
      tool: "draft_pain_priority_escort";
      input: {
        seat_id: string;
        nurse_id: string;
        evaluation_protocol: string;
      };
    }
  | {
      tool: "draft_sleeping_wellness_check";
      input: {
        seat_id: string;
        nurse_id: string;
        check_note: string;
      };
    };

export interface PendingClinicalAction {
  toolUseId: string;
  action: ClinicalAction;
  title: string;
  target: string;
  evidence: string;
  reasoning: string;
  risk: "critical" | "high" | "routine";
  estimatedResponseSec: number;
  timeSavedSec: number;
  warnings: string[];
}

export type TraceKind =
  | "goal"
  | "plan"
  | "thought"
  | "tool_call"
  | "tool_result"
  | "hitl_request"
  | "hitl_decision"
  | "final"
  | "error";

export interface TraceStep {
  id: string;
  kind: TraceKind;
  title: string;
  tool?: ClinicalToolName;
  detail?: string;
  data?: unknown;
}

export interface WardSnapshot {
  capturedAt: string;
  source: string;
  timeWarpMode: string;
  seats: Pick<
    SeatState,
    | "id"
    | "label"
    | "zone"
    | "zoneLabel"
    | "patientCode"
    | "chiefComplaint"
    | "status"
    | "postureContext"
    | "metrics"
    | "aiTriageNote"
  >[];
  nurses: NurseMember[];
  kpis: ClinicalKpis;
}

export interface ClinicalDecision {
  toolUseId: string;
  approved: boolean;
  note?: string;
  modifiedInput?: ClinicalAction["input"];
  markSleepingSafe?: boolean;
}

export interface ClinicalAgentResponse {
  status: "awaiting_approval" | "completed" | "error";
  engine: "gemini-2.5-flash" | "clinical-rule-engine";
  trace: TraceStep[];
  pending: PendingClinicalAction[];
  summary?: string;
  error?: string;
}

export interface SbarRequestBody {
  mode: "sbar";
  incident: {
    seatId: string;
    zoneLabel: string;
    patientCode: string;
    status: string;
    responseSec?: number;
    metrics: BiometricMetrics;
  };
}
