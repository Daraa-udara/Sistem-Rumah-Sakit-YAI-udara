import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  resolveSilentSosEnabled,
  resolveSilentSosServerEnabled,
  SOS_CATEGORIES,
  SOS_SEAT_IDS,
} from "../config";
import { LocalSosServerStore } from "../serverStore";

function createTempStore() {
  const filePath = path.join(
    os.tmpdir(),
    `watchguard-sos-test-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}.json`,
  );
  const store = new LocalSosServerStore(filePath);
  const cleanup = () => {
    try {
      fs.rmSync(filePath, { force: true });
    } catch {
      /* ignore */
    }
  };
  return { store, filePath, cleanup };
}

// ---------------------------------------------------------------------------
// 1. Feature Switch & Server Production Guard
// ---------------------------------------------------------------------------
test("feature flag & server guard: public build flag alone NEVER activates production backend", () => {
  assert.equal(resolveSilentSosEnabled(undefined, "development"), true);
  assert.equal(resolveSilentSosEnabled(undefined, "production"), false);
  assert.equal(resolveSilentSosEnabled("false", "development"), false);
  assert.equal(resolveSilentSosEnabled("true", "production"), true);

  // Server guard blocks production even if NEXT_PUBLIC_WATCHGUARD_SILENT_SOS=true!
  assert.equal(resolveSilentSosServerEnabled("true", undefined, "production"), false);
  assert.equal(resolveSilentSosServerEnabled("true", "true", "production"), true);
  assert.equal(resolveSilentSosServerEnabled("false", "true", "development"), false);
  assert.equal(resolveSilentSosServerEnabled(undefined, undefined, "development"), true);
});

// ---------------------------------------------------------------------------
// 2. Public Location Resolution, Privacy & Tag Rotation
// ---------------------------------------------------------------------------
test("all 8 seats have distinct opaque tags, minimal public projection, and safe rotation", async () => {
  const { store, cleanup } = createTempStore();
  try {
    const locs = await store.listLocations(1000);
    assert.equal(locs.length, 8);
    const tags = new Set(locs.map((l) => l.tag));
    assert.equal(tags.size, 8);
    for (const seatId of SOS_SEAT_IDS) {
      const loc = locs.find((l) => l.seatId === seatId)!;
      const pub = await store.resolvePublicLocation(loc.tag, 1000);
      assert.equal(pub.ok, true);
      assert.equal(pub.data!.seatId, seatId);
      assert.equal(pub.data!.enabled, true);
      // Verify zero clinical or patient fields leak into public projection
      const keys = Object.keys(pub.data!);
      assert.equal(keys.includes("patientCode"), false);
      assert.equal(keys.includes("chiefComplaint"), false);
      assert.equal(keys.includes("requests"), false);
    }

    // Invalid tag rejected (never defaults to A4!)
    const bad = await store.resolvePublicLocation("invalid-tag-xyz", 1000);
    assert.equal(bad.ok, false);
    assert.equal(bad.status, 404);

    // Rotate B3 tag -> old printed card is retired and rejected for new submits, while existing open ticket stays visible to staff!
    const b3Before = locs.find((l) => l.seatId === "B3")!;
    const sess = await store.ensurePatientSession(null, 1000);
    const sub = await store.submitPatientRequest({
      patientToken: sess.rawToken,
      tabHandle: "tab-handle-b3-001",
      locationTag: b3Before.tag,
      category: "COMMUNICATION",
      idempotencyKey: "idem-b3-initial-1",
      nowMs: 1100,
    });
    assert.equal(sub.ok, true);

    const rotated = await store.manageLocation({ seatId: "B3", operation: "rotate", nowMs: 2000 });
    assert.equal(rotated.ok, true);
    assert.notEqual(rotated.data!.tag, b3Before.tag);

    // Old tag resolves as disabled/retired & rejects new submissions
    const oldResolved = await store.resolvePublicLocation(b3Before.tag, 2100);
    assert.equal(oldResolved.ok, true);
    assert.equal(oldResolved.data!.enabled, false);
    const sess2 = await store.ensurePatientSession(null, 2100);
    const rejectedOld = await store.submitPatientRequest({
      patientToken: sess2.rawToken,
      tabHandle: "tab-handle-b3-002",
      locationTag: b3Before.tag,
      category: "NURSE",
      idempotencyKey: "idem-old-tag-1",
      nowMs: 2150,
    });
    assert.equal(rejectedOld.ok, false);

    // Existing open ticket from before rotation stays visible in staff queue
    const { staff } = await store.createLocalDemoStaffSession("frontdesk", 2200);
    const q = await store.getStaffQueue(staff, 2200);
    assert.equal(q.requests.length, 1);
    assert.equal(q.requests[0].id, sub.data!.receipt.id);
  } finally {
    cleanup();
  }
});

// ---------------------------------------------------------------------------
// 3. Complete Section 8 Signature Walkthrough + Concurrency + Privacy Isolation
// ---------------------------------------------------------------------------
test("Section 8 full B3 + A2 walkthrough, two-way ack, urgent re-ack, stale close rejection & atomic claim", async () => {
  const { store, cleanup } = createTempStore();
  try {
    const locs = await store.listLocations(10_000);
    const b3Tag = locs.find((l) => l.seatId === "B3")!.tag;
    const a2Tag = locs.find((l) => l.seatId === "A2")!.tag;

    const fdAuth = await store.createLocalDemoStaffSession("frontdesk", 10_000);
    const nurseAuth = await store.createLocalDemoStaffSession("nurse", 10_000);

    // Patient 1 at B3 submits COMMUNICATION
    const p1 = await store.ensurePatientSession(null, 10_000);
    const p1Tab = "tab-b3-patient-1";
    const r1 = await store.submitPatientRequest({
      patientToken: p1.rawToken,
      tabHandle: p1Tab,
      locationTag: b3Tag,
      category: "COMMUNICATION",
      idempotencyKey: "idem-b3-comm-1",
      nowMs: 11_000,
    });
    assert.equal(r1.ok, true);
    const b3Id = r1.data!.receipt.id;
    assert.equal(r1.data!.receipt.status, "OPEN");
    assert.equal(r1.data!.receipt.acknowledgedNeedVersion, 0);

    // 10 rapid duplicate taps with same idempotency key OR same open session create ZERO duplicate tickets!
    for (let i = 0; i < 10; i++) {
      const dup = await store.submitPatientRequest({
        patientToken: p1.rawToken,
        tabHandle: p1Tab,
        locationTag: b3Tag,
        category: "COMMUNICATION",
        idempotencyKey: i < 5 ? "idem-b3-comm-1" : `idem-b3-rapid-${i}`,
        nowMs: 11_010 + i * 5,
      });
      assert.equal(dup.ok, true);
      assert.equal(dup.data!.receipt.id, b3Id);
      assert.equal(dup.data!.deduplicated, true);
    }

    // Separate patient 2 at the SAME chair B3 gets blank state, cannot read Patient 1's receipt, CAN create distinct ticket!
    const p2 = await store.ensurePatientSession(null, 11_500);
    const p2Tab = "tab-b3-patient-2";
    const snoop = await store.getPatientRequest({
      patientToken: p2.rawToken,
      tabHandle: p2Tab,
      requestId: b3Id,
      nowMs: 11_500,
    });
    assert.equal(snoop.ok, false);
    assert.equal(snoop.status, 404);

    // Frontdesk acknowledges B3 (needVersion 1)
    const ack1 = await store.applyStaffAction({
      staff: fdAuth.staff,
      requestId: b3Id,
      action: "acknowledge",
      expectedVersion: 1,
      nowMs: 15_000,
    });
    assert.equal(ack1.ok, true);
    assert.equal(ack1.data!.request.status, "ACKNOWLEDGED");
    assert.equal(ack1.data!.request.acknowledgedNeedVersion, 1);

    // Patient 1 escalates B3 to URGENT_HELP -> SAME request ID, original createdAtMs intact, needVersion becomes 2!
    const esc = await store.updatePatientRequest({
      patientToken: p1.rawToken,
      tabHandle: p1Tab,
      requestId: b3Id,
      action: "escalate_urgent",
      idempotencyKey: "idem-b3-esc-1",
      nowMs: 20_000,
    });
    assert.equal(esc.ok, true);
    assert.equal(esc.data!.receipt.id, b3Id);
    assert.equal(esc.data!.receipt.createdAtMs, 11_000);
    assert.equal(esc.data!.receipt.urgent, true);
    assert.equal(esc.data!.receipt.needVersion, 2);
    assert.equal(esc.data!.receipt.acknowledgedNeedVersion, 1); // Old ack CANNOT cover urgent update!

    // Stale close MUST be rejected (version mismatch AND unacknowledged urgent update!)
    const staleClose = await store.applyStaffAction({
      staff: fdAuth.staff,
      requestId: b3Id,
      action: "close",
      expectedVersion: 2, // stale version (current is 3)
      closeReason: "ASSISTANCE_PROVIDED",
      nowMs: 21_000,
    });
    assert.equal(staleClose.ok, false);
    assert.equal(staleClose.status, 409);

    const unackedClose = await store.applyStaffAction({
      staff: fdAuth.staff,
      requestId: b3Id,
      action: "close",
      expectedVersion: 3, // current version, but needVersion 2 is still unacknowledged!
      closeReason: "ASSISTANCE_PROVIDED",
      nowMs: 21_100,
    });
    assert.equal(unackedClose.ok, false);
    assert.equal(unackedClose.code, "UNACKNOWLEDGED_UPDATE");

    // Nurse takes B3 (atomically claims + acknowledges needVersion 2) while Frontdesk races to claim same version
    const [nurseTake, fdRaceTake] = await Promise.all([
      store.applyStaffAction({
        staff: nurseAuth.staff,
        requestId: b3Id,
        action: "take",
        expectedVersion: 3,
        nowMs: 25_000,
      }),
      store.applyStaffAction({
        staff: fdAuth.staff,
        requestId: b3Id,
        action: "take",
        expectedVersion: 3,
        nowMs: 25_001,
      }),
    ]);
    assert.equal(nurseTake.ok, true);
    assert.equal(fdRaceTake.ok, false);
    assert.equal(fdRaceTake.status, 409);
    assert.equal(nurseTake.data!.request.ownerStaffId, nurseAuth.staff.staffId);
    assert.equal(nurseTake.data!.request.acknowledgedNeedVersion, 2);

    // Nurse starts responding
    const resp = await store.applyStaffAction({
      staff: nurseAuth.staff,
      requestId: b3Id,
      action: "start_responding",
      expectedVersion: nurseTake.data!.request.version,
      nowMs: 27_000,
    });
    assert.equal(resp.ok, true);
    assert.equal(resp.data!.request.status, "RESPONDING");

    // Patient sends "Sent by mistake" during response -> flags correction WITHOUT deleting or unassigning owner!
    const corr = await store.updatePatientRequest({
      patientToken: p1.rawToken,
      tabHandle: p1Tab,
      requestId: b3Id,
      action: "sent_by_mistake",
      idempotencyKey: "idem-b3-corr-1",
      nowMs: 28_000,
    });
    assert.equal(corr.ok, true);
    assert.equal(corr.data!.receipt.patientCorrectionFlag, true);
    assert.equal(corr.data!.receipt.status, "RESPONDING");

    // Second patient at A2 sends MOBILITY while B3 is open
    const pA2 = await store.ensurePatientSession(null, 29_000);
    const rA2 = await store.submitPatientRequest({
      patientToken: pA2.rawToken,
      tabHandle: "tab-a2-patient-1",
      locationTag: a2Tag,
      category: "MOBILITY",
      idempotencyKey: "idem-a2-mob-1",
      nowMs: 29_500,
    });
    assert.equal(rA2.ok, true);

    // Nurse closes B3 as ASSISTANCE_PROVIDED -> A2 persists untouched!
    const closedB3 = await store.applyStaffAction({
      staff: nurseAuth.staff,
      requestId: b3Id,
      action: "close",
      expectedVersion: corr.data!.receipt.version,
      closeReason: "ASSISTANCE_PROVIDED",
      nowMs: 35_000,
    });
    assert.equal(closedB3.ok, true);
    assert.equal(closedB3.data!.request.status, "CLOSED");

    const finalQueue = await store.getStaffQueue(nurseAuth.staff, 36_000);
    assert.equal(finalQueue.summary.openCount, 1);
    assert.equal(finalQueue.requests[0].seatId, "A2");
    assert.equal(finalQueue.summary.closedCount, 1);

    // After closure, Patient 1 at B3 can submit a genuinely NEW request with a NEW ID!
    const rNew = await store.submitPatientRequest({
      patientToken: p1.rawToken,
      tabHandle: p1Tab,
      locationTag: b3Tag,
      category: "NURSE",
      idempotencyKey: "idem-b3-new-after-close",
      nowMs: 40_000,
    });
    assert.equal(rNew.ok, true);
    assert.notEqual(rNew.data!.receipt.id, b3Id);
    assert.equal(SOS_CATEGORIES.includes("FEELING_WORSE"), true);
  } finally {
    cleanup();
  }
});

// ---------------------------------------------------------------------------
// 4. Restart Persistence & Reconciliation After Lost Response
// ---------------------------------------------------------------------------
test("persisted local store survives reload and reconciles lost POST response via idempotency key", async () => {
  const { store, filePath, cleanup } = createTempStore();
  try {
    const locs = await store.listLocations(1000);
    const a1Tag = locs.find((l) => l.seatId === "A1")!.tag;
    const sess = await store.ensurePatientSession(null, 1000);
    const tab = "tab-a1-lost-post";
    const key = "idem-a1-lost-1";

    const committed = await store.submitPatientRequest({
      patientToken: sess.rawToken,
      tabHandle: tab,
      locationTag: a1Tag,
      category: "FEELING_WORSE",
      idempotencyKey: key,
      nowMs: 1200,
    });
    assert.equal(committed.ok, true);

    // Simulate server restart by instantiating a brand new store pointing at the same file
    const restartedStore = new LocalSosServerStore(filePath);
    const reconciled = await restartedStore.reconcileOwnActiveRequest({
      patientToken: sess.rawToken,
      tabHandle: tab,
      locationTag: a1Tag,
      idempotencyKey: key,
      nowMs: 2500,
    });
    assert.equal(reconciled.ok, true);
    assert.equal(reconciled.data!.receipt?.id, committed.data!.receipt.id);
    assert.equal(reconciled.data!.receipt?.category, "FEELING_WORSE");
  } finally {
    cleanup();
  }
});
