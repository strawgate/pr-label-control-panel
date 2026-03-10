import * as yaml from "js-yaml";
import { ControlPanelItem, ControlPanelConfig, ItemMode } from "./types";

const VALID_MODES: ItemMode[] = ["opt-in", "opt-out"];

interface RawItemConfig {
  label?: unknown;
  title?: unknown;
  tooltip?: unknown;
  color?: unknown;
  description?: unknown;
  mode?: unknown;
}

interface RawConfig {
  items?: unknown;
  "fork-items"?: unknown;
  "advanced-items"?: unknown;
  "fork-forced-disabled-labels"?: unknown;
}

function validateString(
  value: unknown,
  fieldName: string,
  context: string
): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`${context}: "${fieldName}" must be a non-empty string`);
  }
  return value.trim();
}

function validateItem(raw: unknown, index: number, listName: string): ControlPanelItem {
  const context = `${listName}[${index}]`;

  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    throw new Error(`${context}: each item must be an object with label, title, tooltip, color, description`);
  }

  const obj = raw as RawItemConfig;

  const label = validateString(obj.label, "label", context);
  const title = validateString(obj.title, "title", context);
  const tooltip = validateString(obj.tooltip, "tooltip", context);
  const color = validateString(String(obj.color ?? ""), "color", context);
  const description = validateString(obj.description, "description", context);

  let mode: ItemMode = "opt-out";
  if (obj.mode !== undefined && obj.mode !== null) {
    const modeStr = String(obj.mode).trim();
    if (!VALID_MODES.includes(modeStr as ItemMode)) {
      throw new Error(`${context}: "mode" must be "opt-in" or "opt-out", got "${modeStr}"`);
    }
    mode = modeStr as ItemMode;
  }

  return { label, title, tooltip, color, description, mode };
}

function validateItemList(raw: unknown, listName: string): ControlPanelItem[] {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) {
    throw new Error(`"${listName}" must be a list of items`);
  }
  return raw.map((entry, i) => validateItem(entry, i, listName));
}

function validateStringList(raw: unknown, listName: string): string[] {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) {
    throw new Error(`"${listName}" must be a list of strings`);
  }
  return raw.map((entry, i) => {
    if (typeof entry !== "string" || entry.trim().length === 0) {
      throw new Error(`${listName}[${i}]: must be a non-empty string`);
    }
    return entry.trim();
  });
}

export function parseConfig(yamlString: string): ControlPanelConfig {
  const parsed = yaml.load(yamlString);

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error("Config must be a YAML mapping with an 'items' key");
  }

  const raw = parsed as RawConfig;

  const items = validateItemList(raw.items, "items");
  if (items.length === 0) {
    throw new Error("'items' must include at least one item");
  }

  const forkItemsRaw = validateItemList(raw["fork-items"], "fork-items");
  const forkItems = forkItemsRaw.length > 0 ? forkItemsRaw : items;

  const advancedItems = validateItemList(raw["advanced-items"], "advanced-items");
  const forkForcedDisabledLabels = validateStringList(
    raw["fork-forced-disabled-labels"],
    "fork-forced-disabled-labels"
  );

  return { items, forkItems, advancedItems, forkForcedDisabledLabels };
}
