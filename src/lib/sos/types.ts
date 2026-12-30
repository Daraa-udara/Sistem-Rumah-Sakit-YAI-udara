import type { SosCategoryCode, SosCloseReason, SosSeatId } from "./config";

export type SosLocale = "en" | "id";

export type SosRequestStatus = "OPEN" | "ACKNOWLEDGED" | "RESPONDING" | "CLOSED";

export type SosStaffRole = "frontdesk" | "nurse";

export interface SosStaffIdentity {
  staffId: string;
  displayName: string;
  role: SosStaffRole;
  facilityId: string;
}

export interface SosLocationRecord {
  seatId: SosSeatId;
  zone: "A" | "B";
  tag: string;
  enabled: boolean;
  rotatedAtMs: number;
  retiredTags: string[];
}

export interface SosPublicLocationView {
  tag: string;
  seatId: SosSeatId;
  seatLabel: string;
  zone: "A" | "B";
  zoneLabelEn: string;
  zoneLabelId: string;
  facilityLabel: string;
  enabled: boolean;
  serverTimeMs: number;
}

export type SosHistoryEventKind =
  | "SUBMITTED"
  | "ESCALATED_URGENT"
  | "PATIENT_CORRECTION"
  | "ACKNOWLEDGED"
  | "CLAIMED"
  | "RESPONDING"
  | "RELEASED"
  | "CLOSED";

export interface SosHistoryEntry {
  id: string;
  atMs: number;
  kind: SosHistoryEventKind;
  actorType: "patient" | "staff";
  actorLabel: string;
  detail: string;
  needVersion: number;
  version: number;
}

export interface SosRequestRecord {
  id: string;
  shortRef: string;
  facilityId: string;
  seatId: SosSeatId;
  zone: "A" | "B";
  locationTag: string;
  category: SosCategoryCode;
  initialCategory: SosCategoryCode;
  urgent: boolean;
  status: SosRequestStatus;
  /** Concurrency revision — increments on every transition. */
  version: number;
  /** Need revision — increments on initial submit (1) and on urgent escalation (2+). */
  needVersion: number;
  /** Highest needVersion explicitly acknowledged by staff (0 = unacknowledged). */
  acknowledgedNeedVersion: number;
  createdAtMs: number;
  updatedAtMs: number;
  escalatedAtMs: number | null;
  acknowledgedAtMs: number | null;
  acknowledgedBy: string | null;
  ownerStaffId: string | null;
  ownerName: string | null;
  claimedAtMs: number | null;
  respondingAtMs: number | null;
  closedAtMs: number | null;
  closedBy: string | null;
  closeReason: SosCloseReason | null;
  patientCorrectionFlag: boolean;
  patientCorrectionAtMs: number | null;
  /** Server-only ownership hashes — stripped before returning to clients. */
  patientSessionHash: string;
  tabHandleHash: string;
  history: SosHistoryEntry[];
}

/** Public-safe view returned strictly to the originating patient session. */
export interface SosPatientReceiptView {
  id: string;
  shortRef: string;
  seatId: SosSeatId;
  zone: "A" | "B";
  category: SosCategoryCode;
  initialCategory: SosCategoryCode;
  urgent: boolean;
  status: SosRequestStatus;
  version: number;
  needVersion: number;
  acknowledgedNeedVersion: number;
  createdAtMs: number;
  updatedAtMs: number;
  escalatedAtMs: number | null;
  acknowledgedAtMs: number | null;
  respondingAtMs: number | null;
  closedAtMs: number | null;
  patientCorrectionFlag: boolean;
  serverTimeMs: number;
}

/** Authorized staff-facing view (strips server ownership hashes). */
export type SosStaffRequestView = Omit<SosRequestRecord, "patientSessionHash" | "tabHandleHash">;

export interface SosStaffQueueResponse {
  serverTimeMs: number;
  staff: SosStaffIdentity;
  requests: SosStaffRequestView[];
  summary: {
    openCount: number;
    urgentOpenCount: number;
    unacknowledgedUrgentCount: number;
    oldestUnseenUrgentAtMs: number | null;
    inProgressCount: number;
    closedCount: number;
  };
}

export type SosStaffActionType =
  | "acknowledge"
  | "take"
  | "start_responding"
  | "release"
  | "close";
