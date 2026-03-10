import * as core from "@actions/core";
import { ControlPanelState, OctokitClient, PanelConfig, SyncResult } from "./types";

export async function ensureLabel(
  octokit: OctokitClient,
  owner: string,
  repo: string,
  name: string,
  color: string,
  description: string
): Promise<void> {
  try {
    await octokit.rest.issues.getLabel({ owner, repo, name });
  } catch (error: unknown) {
    const err = error as { status?: number };
    if (err.status !== 404) throw error;
    await octokit.rest.issues.createLabel({
      owner,
      repo,
      name,
      color,
      description,
    });
    core.info(`Created label: ${name}`);
  }
}

export async function ensureControlLabels(
  octokit: OctokitClient,
  owner: string,
  repo: string,
  panelConfig: PanelConfig
): Promise<void> {
  const allItems = [...panelConfig.primaryItems, ...panelConfig.advancedItems];
  const unique = [
    ...new Map(allItems.map((item) => [item.label, item])).values(),
  ];
  await Promise.all(
    unique.map((item) =>
      ensureLabel(octokit, owner, repo, item.label, item.color, item.description)
    )
  );
}

export async function syncLabelsFromState(
  octokit: OctokitClient,
  owner: string,
  repo: string,
  issueNumber: number,
  currentLabels: Set<string>,
  state: ControlPanelState,
  panelConfig: PanelConfig
): Promise<SyncResult> {
  const labelsAdded: string[] = [];
  const labelsRemoved: string[] = [];

  async function addLabel(name: string): Promise<void> {
    if (currentLabels.has(name)) return;
    await octokit.rest.issues.addLabels({
      owner,
      repo,
      issue_number: issueNumber,
      labels: [name],
    });
    currentLabels.add(name);
    labelsAdded.push(name);
    core.info(`Added label: ${name}`);
  }

  async function removeLabel(name: string): Promise<void> {
    if (!currentLabels.has(name)) return;
    try {
      await octokit.rest.issues.removeLabel({
        owner,
        repo,
        issue_number: issueNumber,
        name,
      });
    } catch (error: unknown) {
      const err = error as { status?: number };
      if (err.status !== 404) throw error;
    }
    currentLabels.delete(name);
    labelsRemoved.push(name);
    core.info(`Removed label: ${name}`);
  }

  for (const item of panelConfig.managedItems) {
    const enabled = state[item.label];
    if (item.mode === "opt-in") {
      // opt-in: label present = enabled
      if (enabled) await addLabel(item.label);
      else await removeLabel(item.label);
    } else {
      // opt-out: label present = disabled
      if (enabled) await removeLabel(item.label);
      else await addLabel(item.label);
    }
  }

  for (const label of panelConfig.forcedDisabledLabels) {
    await addLabel(label);
  }

  return { labelsAdded, labelsRemoved };
}
