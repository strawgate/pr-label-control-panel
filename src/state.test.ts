import { buildPanelConfig, stateFromLabels, defaultState } from "./state";
import { ControlPanelConfig, ControlPanelItem } from "./types";

const optOut = (label: string): ControlPanelItem => ({
  label,
  title: label,
  tooltip: "tip",
  color: "aaa",
  description: "desc",
  mode: "opt-out",
});

const optIn = (label: string): ControlPanelItem => ({
  label,
  title: label,
  tooltip: "tip",
  color: "bbb",
  description: "desc",
  mode: "opt-in",
});

describe("stateFromLabels", () => {
  it("opt-out: label absent → enabled", () => {
    const state = stateFromLabels([optOut("no-review")], new Set());
    expect(state["no-review"]).toBe(true);
  });

  it("opt-out: label present → disabled", () => {
    const state = stateFromLabels([optOut("no-review")], new Set(["no-review"]));
    expect(state["no-review"]).toBe(false);
  });

  it("opt-in: label absent → disabled", () => {
    const state = stateFromLabels([optIn("enable-preview")], new Set());
    expect(state["enable-preview"]).toBe(false);
  });

  it("opt-in: label present → enabled", () => {
    const state = stateFromLabels([optIn("enable-preview")], new Set(["enable-preview"]));
    expect(state["enable-preview"]).toBe(true);
  });

  it("handles mixed modes correctly", () => {
    const items = [optOut("no-review"), optIn("enable-preview")];
    const labels = new Set(["no-review", "enable-preview"]);
    const state = stateFromLabels(items, labels);
    expect(state["no-review"]).toBe(false);
    expect(state["enable-preview"]).toBe(true);
  });

  it("handles empty label set", () => {
    const items = [optOut("no-review"), optIn("enable-preview")];
    const state = stateFromLabels(items, new Set());
    expect(state["no-review"]).toBe(true);
    expect(state["enable-preview"]).toBe(false);
  });

  it("ignores labels not in managed items", () => {
    const state = stateFromLabels([optOut("no-review")], new Set(["unrelated-label"]));
    expect(state["no-review"]).toBe(true);
    expect(state["unrelated-label"]).toBeUndefined();
  });
});

describe("defaultState", () => {
  it("opt-out items default to enabled", () => {
    const state = defaultState([optOut("no-review")]);
    expect(state["no-review"]).toBe(true);
  });

  it("opt-in items default to disabled", () => {
    const state = defaultState([optIn("enable-preview")]);
    expect(state["enable-preview"]).toBe(false);
  });

  it("handles mixed modes", () => {
    const state = defaultState([optOut("no-review"), optIn("enable-preview")]);
    expect(state["no-review"]).toBe(true);
    expect(state["enable-preview"]).toBe(false);
  });
});

describe("buildPanelConfig", () => {
  const config: ControlPanelConfig = {
    items: [optOut("no-review"), optOut("no-lint")],
    forkItems: [optOut("no-review")],
    advancedItems: [optIn("enable-preview")],
    forkForcedDisabledLabels: ["no-lint"],
  };

  it("non-fork: uses items, no forced labels", () => {
    const result = buildPanelConfig(config, false);
    expect(result.isForkPr).toBe(false);
    expect(result.primaryItems).toEqual(config.items);
    expect(result.advancedItems).toEqual(config.advancedItems);
    expect(result.managedItems).toHaveLength(3);
    expect(result.forcedDisabledLabels).toEqual([]);
  });

  it("fork: uses forkItems, applies forced labels", () => {
    const result = buildPanelConfig(config, true);
    expect(result.isForkPr).toBe(true);
    expect(result.primaryItems).toEqual(config.forkItems);
    expect(result.advancedItems).toEqual(config.advancedItems);
    expect(result.managedItems).toHaveLength(2);
    expect(result.forcedDisabledLabels).toEqual(["no-lint"]);
  });

  it("managedItems is primaryItems + advancedItems", () => {
    const result = buildPanelConfig(config, false);
    expect(result.managedItems).toEqual([...config.items, ...config.advancedItems]);
  });

  it("fork managedItems is forkItems + advancedItems", () => {
    const result = buildPanelConfig(config, true);
    expect(result.managedItems).toEqual([...config.forkItems, ...config.advancedItems]);
  });

  it("works with empty advancedItems", () => {
    const simple: ControlPanelConfig = {
      items: [optOut("no-review")],
      forkItems: [optOut("no-review")],
      advancedItems: [],
      forkForcedDisabledLabels: [],
    };
    const result = buildPanelConfig(simple, false);
    expect(result.managedItems).toHaveLength(1);
    expect(result.advancedItems).toEqual([]);
  });
});
