import { buildControlPanelBody } from "./panel";
import { readCheckboxByKey, isResetRequested } from "./checkbox";
import { ControlPanelItem } from "./types";

/**
 * Roundtrip tests: build a control panel body, then parse it back with the
 * checkbox reader to ensure panel.ts and checkbox.ts stay in sync.
 */

const MARKER = "<!-- pr-control-panel -->";

const optOut = (label: string, title: string): ControlPanelItem => ({
  label,
  title,
  tooltip: `Tooltip for ${title}`,
  color: "0e8a16",
  description: `Disable ${title}`,
  mode: "opt-out",
});

const optIn = (label: string, title: string): ControlPanelItem => ({
  label,
  title,
  tooltip: `Tooltip for ${title}`,
  color: "0366d6",
  description: `Enable ${title}`,
  mode: "opt-in",
});

describe("roundtrip: build panel → parse checkboxes", () => {
  it("all opt-out items enabled", () => {
    const items = [optOut("no-review", "Code Review"), optOut("no-lint", "Linter")];
    const state = { "no-review": true, "no-lint": true };
    const body = buildControlPanelBody(items, [], state, MARKER, "Header", false);

    expect(readCheckboxByKey(body, "no-review")).toBe(true);
    expect(readCheckboxByKey(body, "no-lint")).toBe(true);
  });

  it("all opt-out items disabled", () => {
    const items = [optOut("no-review", "Code Review"), optOut("no-lint", "Linter")];
    const state = { "no-review": false, "no-lint": false };
    const body = buildControlPanelBody(items, [], state, MARKER, "Header", false);

    expect(readCheckboxByKey(body, "no-review")).toBe(false);
    expect(readCheckboxByKey(body, "no-lint")).toBe(false);
  });

  it("mixed opt-out enabled/disabled", () => {
    const items = [optOut("no-review", "Code Review"), optOut("no-lint", "Linter")];
    const state = { "no-review": true, "no-lint": false };
    const body = buildControlPanelBody(items, [], state, MARKER, "Header", false);

    expect(readCheckboxByKey(body, "no-review")).toBe(true);
    expect(readCheckboxByKey(body, "no-lint")).toBe(false);
  });

  it("opt-in items enabled and disabled", () => {
    const items = [optIn("enable-preview", "Preview"), optIn("enable-deploy", "Deploy")];
    const state = { "enable-preview": true, "enable-deploy": false };
    const body = buildControlPanelBody(items, [], state, MARKER, "Header", false);

    expect(readCheckboxByKey(body, "enable-preview")).toBe(true);
    expect(readCheckboxByKey(body, "enable-deploy")).toBe(false);
  });

  it("mixed opt-in and opt-out items", () => {
    const primary = [optOut("no-review", "Code Review")];
    const advanced = [optIn("enable-preview", "Preview")];
    const state = { "no-review": true, "enable-preview": false };
    const body = buildControlPanelBody(primary, advanced, state, MARKER, "Header", false);

    expect(readCheckboxByKey(body, "no-review")).toBe(true);
    expect(readCheckboxByKey(body, "enable-preview")).toBe(false);
  });

  it("reset checkbox starts unchecked", () => {
    const items = [optOut("no-review", "Code Review")];
    const state = { "no-review": true };
    const body = buildControlPanelBody(items, [], state, MARKER, "Header", false);

    expect(isResetRequested(body)).toBe(false);
  });

  it("unknown keys return null (not in panel)", () => {
    const items = [optOut("no-review", "Code Review")];
    const state = { "no-review": true };
    const body = buildControlPanelBody(items, [], state, MARKER, "Header", false);

    expect(readCheckboxByKey(body, "no-nonexistent")).toBeNull();
  });

  it("items with special characters roundtrip correctly", () => {
    const items = [optOut("no-pr-review.v2", "PR Review v2")];
    const state = { "no-pr-review.v2": true };
    const body = buildControlPanelBody(items, [], state, MARKER, "Header", false);

    expect(readCheckboxByKey(body, "no-pr-review.v2")).toBe(true);
  });

  it("HTML in titles does not break checkbox parsing", () => {
    const items = [optOut("no-xss", '<img src="x">')];
    const state = { "no-xss": false };
    const body = buildControlPanelBody(items, [], state, MARKER, "Header", false);

    expect(readCheckboxByKey(body, "no-xss")).toBe(false);
  });
});
