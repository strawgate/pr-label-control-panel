import {
  ControlPanelConfig,
  ControlPanelItem,
  ControlPanelState,
  PanelConfig,
} from "./types";

export function buildPanelConfig(
  config: ControlPanelConfig,
  isForkPr: boolean
): PanelConfig {
  if (isForkPr) {
    return {
      isForkPr,
      primaryItems: config.forkItems,
      advancedItems: config.advancedItems,
      managedItems: [...config.forkItems, ...config.advancedItems],
      forcedDisabledLabels: config.forkForcedDisabledLabels,
    };
  }
  return {
    isForkPr,
    primaryItems: config.items,
    advancedItems: config.advancedItems,
    managedItems: [...config.items, ...config.advancedItems],
    forcedDisabledLabels: [],
  };
}

/**
 * Derive the enabled/disabled state of each item from the labels currently on the PR.
 * opt-out: label absent = enabled.  opt-in: label present = enabled.
 */
export function stateFromLabels(
  managedItems: ControlPanelItem[],
  currentLabels: Set<string>
): ControlPanelState {
  return Object.fromEntries(
    managedItems.map((item) => {
      const hasLabel = currentLabels.has(item.label);
      const enabled = item.mode === "opt-in" ? hasLabel : !hasLabel;
      return [item.label, enabled];
    })
  );
}

/**
 * The initial state for a brand-new control panel (no prior labels or panel).
 * opt-out items default to enabled; opt-in items default to disabled.
 */
export function defaultState(
  managedItems: ControlPanelItem[]
): ControlPanelState {
  return Object.fromEntries(
    managedItems.map((item) => {
      return [item.label, item.mode === "opt-out"];
    })
  );
}
