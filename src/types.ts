import { GitHub } from "@actions/github/lib/utils";

export type ItemMode = "opt-in" | "opt-out";

export interface ControlPanelItem {
  /** Label name applied to the PR (e.g. "no-review") */
  label: string;
  /** Human-readable title shown in the checkbox */
  title: string;
  /** Tooltip text shown on hover */
  tooltip: string;
  /** Hex color for the GitHub label (without #) */
  color: string;
  /** Description for the GitHub label */
  description: string;
  /**
   * opt-out (default): label presence means disabled; checkbox starts checked.
   * opt-in: label presence means enabled; checkbox starts unchecked.
   */
  mode: ItemMode;
}

export interface PanelConfig {
  isForkPr: boolean;
  primaryItems: ControlPanelItem[];
  advancedItems: ControlPanelItem[];
  managedItems: ControlPanelItem[];
  forcedDisabledLabels: string[];
}

/** Map of label name → enabled (true = automation on) */
export type ControlPanelState = Record<string, boolean>;

/** Parsed YAML configuration for the control panel */
export interface ControlPanelConfig {
  items: ControlPanelItem[];
  forkItems: ControlPanelItem[];
  advancedItems: ControlPanelItem[];
  forkForcedDisabledLabels: string[];
}

export interface ActionInputs {
  githubToken: string;
  config: ControlPanelConfig;
  location: "comment" | "body";
  marker: string;
  panelHeader: string;
}

export interface SyncResult {
  labelsAdded: string[];
  labelsRemoved: string[];
  commentId?: number;
}

export type OctokitClient = InstanceType<typeof GitHub>;
