import { ControlPanelItem, ControlPanelState } from "./types";

const KEY_PREFIX = "label";

function escapeHtml(value: string): string {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatDisplayLabel(item: ControlPanelItem): string {
  return `<span title='${escapeHtml(item.tooltip)}'>${escapeHtml(item.title)}</span>`;
}

function renderCheckbox(item: ControlPanelItem, checked: boolean): string {
  const mark = checked ? "x" : " ";
  return `- [${mark}] ${formatDisplayLabel(item)} <!-- ${KEY_PREFIX}:${item.label} -->`;
}

export function buildControlPanelBody(
  primaryItems: ControlPanelItem[],
  advancedItems: ControlPanelItem[],
  state: ControlPanelState,
  marker: string,
  panelHeader: string,
  isForkPr: boolean
): string {
  const allItems = [...primaryItems, ...advancedItems];
  const enabledItems = allItems.filter((item) => state[item.label]);
  const disabledItems = allItems.filter((item) => !state[item.label]);

  const lines: string[] = [
    marker,
    panelHeader,
    "",
    "<details>",
    `<summary>${enabledItems.length} Enabled Automations • ${disabledItems.length} Disabled Automations</summary>`,
    "",
  ];

  if (enabledItems.length > 0) {
    lines.push("**Enabled automations**", "");
    for (const item of enabledItems) {
      lines.push(renderCheckbox(item, state[item.label]));
    }
    lines.push("");
  }

  if (disabledItems.length > 0) {
    lines.push("**Disabled automations**", "");
    for (const item of disabledItems) {
      lines.push(renderCheckbox(item, state[item.label]));
    }
    lines.push("");
  }

  lines.push("</details>", "");

  lines.push("<details>", "<summary>Troubleshooting</summary>", "");

  if (isForkPr) {
    lines.push(
      "Fork PR detected: controls that require pushing commits are intentionally disabled.",
      ""
    );
  }

  lines.push(
    "This control panel only adds or removes labels on the PR.",
    "It does not directly start workflows.",
    "If you toggle an option, related automation may not run until its next normal trigger event.",
    "",
    "- [ ] Re-sync control panel from labels <!-- action:reset -->",
    "</details>"
  );

  return lines.join("\n");
}

/**
 * Insert or replace the control panel section in a PR body.
 * If the marker already exists, replaces that section. Otherwise appends.
 */
export function spliceControlPanelIntoBody(
  existingBody: string,
  panelContent: string,
  marker: string
): string {
  const markerEscaped = marker.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const sectionRegex = new RegExp(
    `${markerEscaped}[\\s\\S]*?</details>(?:\\s*</details>)?`,
    "m"
  );

  if (sectionRegex.test(existingBody)) {
    return existingBody.replace(sectionRegex, panelContent);
  }

  const separator = existingBody.trim().length > 0 ? "\n\n---\n\n" : "";
  return existingBody + separator + panelContent;
}
