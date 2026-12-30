import test from "node:test";
import assert from "node:assert/strict";
import {
  computeSuiteToolsMenuLayout,
  parseFlagState,
  resolveSingleFlag,
  resolveSosServerGate,
  resolveSuiteFlags,
  SUITE_FEATURE_KEYS,
  type SuiteEnvInput,
} from "../featureRegistry";

const ENV_KEY_MAP: Record<(typeof SUITE_FEATURE_KEYS)[number], keyof SuiteEnvInput> = {
  rewind: "NEXT_PUBLIC_WATCHGUARD_REWIND",
  guardian: "NEXT_PUBLIC_WATCHGUARD_GUARDIAN_VISION",
  oracle: "NEXT_PUBLIC_WATCHGUARD_ORACLE",
  emergency: "NEXT_PUBLIC_WATCHGUARD_EMERGENCY_COMMAND",
  sandbox: "NEXT_PUBLIC_WATCHGUARD_HOSPITAL_SANDBOX",
  sos: "NEXT_PUBLIC_WATCHGUARD_SILENT_SOS",
  academy: "NEXT_PUBLIC_WATCHGUARD_ACADEMY",
};

test("V2.1 — All 128 (2^7) feature-switch combinations resolve exact flags, menu groups, and empty-group removal", () => {
  assert.equal(SUITE_FEATURE_KEYS.length, 7);
  let checkedCombos = 0;

  for (let mask = 0; mask < 128; mask++) {
    const env: SuiteEnvInput = {};
    const expected: Record<string, boolean> = {};

    SUITE_FEATURE_KEYS.forEach((key, bit) => {
      const on = Boolean((mask >> bit) & 1);
      env[ENV_KEY_MAP[key]] = on ? "true" : "false";
      expected[key] = on;
    });

    const resolvedDev = resolveSuiteFlags(env, "development");
    const resolvedProd = resolveSuiteFlags(env, "production");

    for (const key of SUITE_FEATURE_KEYS) {
      assert.equal(resolvedDev[key], expected[key], `mask=${mask} dev ${key}`);
      assert.equal(resolvedProd[key], expected[key], `mask=${mask} prod ${key}`);
    }

    // Server SOS gate must NEVER activate in production from public flags alone!
    assert.equal(resolvedProd.sosServerEnabled, false, `mask=${mask} prod sosServer must stay false`);
    assert.equal(
      resolvedDev.sosServerEnabled,
      expected.sos,
      `mask=${mask} dev sosServer tracks public sos flag`,
    );

    // M2 menu composition & empty-group removal
    const layout = computeSuiteToolsMenuLayout(resolvedDev);
    assert.equal(layout.showCommandEntry, expected.emergency);
    assert.equal(layout.showPatientRequestsEntry, expected.sos);

    const expectedReviewCount =
      Number(expected.rewind) + Number(expected.guardian) + Number(expected.oracle);
    const expectedSimCount = Number(expected.sandbox) + Number(expected.academy);
    const expectedUtilCount = Number(expected.sos);

    const reviewGroup = layout.groups.find((g) => g.id === "review_monitoring");
    const simGroup = layout.groups.find((g) => g.id === "simulation_training");
    const utilGroup = layout.groups.find((g) => g.id === "staff_utilities");

    if (expectedReviewCount === 0) assert.equal(reviewGroup, undefined, `mask=${mask} empty review group omitted`);
    else assert.equal(reviewGroup?.items.length, expectedReviewCount);

    if (expectedSimCount === 0) assert.equal(simGroup, undefined, `mask=${mask} empty sim group omitted`);
    else assert.equal(simGroup?.items.length, expectedSimCount);

    if (expectedUtilCount === 0) assert.equal(utilGroup, undefined, `mask=${mask} empty util group omitted`);
    else assert.equal(utilGroup?.items.length, expectedUtilCount);

    // Zero empty groups ever emitted
    for (const g of layout.groups) {
      assert.ok(g.items.length > 0, `mask=${mask} group ${g.id} must never be empty`);
    }

    assert.equal(
      layout.showToolsButton,
      expectedReviewCount + expectedSimCount + expectedUtilCount > 0,
    );

    checkedCombos++;
  }

  assert.equal(checkedCombos, 128);
});

test("V2.2 — Master kill switch NEXT_PUBLIC_WATCHGUARD_SUITE=false overrides all 7 child flags & server gate", () => {
  const allOnWithSuiteOff: SuiteEnvInput = {
    NEXT_PUBLIC_WATCHGUARD_SUITE: "false",
    NEXT_PUBLIC_WATCHGUARD_REWIND: "true",
    NEXT_PUBLIC_WATCHGUARD_GUARDIAN_VISION: "1",
    NEXT_PUBLIC_WATCHGUARD_ORACLE: "on",
    NEXT_PUBLIC_WATCHGUARD_EMERGENCY_COMMAND: "yes",
    NEXT_PUBLIC_WATCHGUARD_HOSPITAL_SANDBOX: "true",
    NEXT_PUBLIC_WATCHGUARD_SILENT_SOS: "true",
    NEXT_PUBLIC_WATCHGUARD_ACADEMY: "true",
    WATCHGUARD_SILENT_SOS_SERVER_ENABLE: "true",
  };

  for (const envMode of ["development", "production"] as const) {
    const res = resolveSuiteFlags(allOnWithSuiteOff, envMode);
    assert.equal(res.suiteDisabled, true);
    for (const key of SUITE_FEATURE_KEYS) {
      assert.equal(res[key], false, `suite off overrides ${key} in ${envMode}`);
    }
    assert.equal(res.sosServerEnabled, false);
    const layout = computeSuiteToolsMenuLayout(res);
    assert.equal(layout.showCommandEntry, false);
    assert.equal(layout.showPatientRequestsEntry, false);
    assert.equal(layout.showToolsButton, false);
    assert.equal(layout.groups.length, 0);
  }
});

test("V2.3 — Defaults (ON in dev, OFF in prod), unsupported values, and independent SOS server gate", () => {
  const devDefault = resolveSuiteFlags({}, "development");
  const prodDefault = resolveSuiteFlags({}, "production");

  for (const key of SUITE_FEATURE_KEYS) {
    assert.equal(devDefault[key], true, `dev default ON for ${key}`);
    assert.equal(prodDefault[key], false, `prod default OFF for ${key}`);
  }
  assert.equal(devDefault.sosServerEnabled, true);
  assert.equal(prodDefault.sosServerEnabled, false);

  // Unsupported string values fall back cleanly to env default (never crash or misparse)
  assert.equal(parseFlagState("maybe"), "unset");
  assert.equal(parseFlagState("   "), "unset");
  assert.equal(resolveSingleFlag("invalid-value", "development"), true);
  assert.equal(resolveSingleFlag("invalid-value", "production"), false);

  // Production SOS server gate requires explicit server-only WATCHGUARD_SILENT_SOS_SERVER_ENABLE
  assert.equal(
    resolveSosServerGate({ NEXT_PUBLIC_WATCHGUARD_SILENT_SOS: "true" }, "production"),
    false,
  );
  assert.equal(
    resolveSosServerGate(
      {
        NEXT_PUBLIC_WATCHGUARD_SILENT_SOS: "true",
        WATCHGUARD_SILENT_SOS_SERVER_ENABLE: "true",
      },
      "production",
    ),
    true,
  );
  // Explicit public OFF still disables server gate even if server flag is set
  assert.equal(
    resolveSosServerGate(
      {
        NEXT_PUBLIC_WATCHGUARD_SILENT_SOS: "false",
        WATCHGUARD_SILENT_SOS_SERVER_ENABLE: "true",
      },
      "production",
    ),
    false,
  );
});
