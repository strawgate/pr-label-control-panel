import * as core from "@actions/core";
import * as github from "@actions/github";
import { parseConfig } from "./config";
import { readCheckboxByKey, isResetRequested } from "./checkbox";
import { buildControlPanelBody, spliceControlPanelIntoBody } from "./panel";
import { ensureControlLabels, syncLabelsFromState } from "./labels";
import {
  getPullRequest,
  findControlPanelComment,
  upsertControlPanelComment,
  updatePullRequestBody,
  isForkPullRequest,
  fetchFileFromRepo,
} from "./github";
import { buildPanelConfig, stateFromLabels, defaultState } from "./state";
import {
  ActionInputs,
  ControlPanelState,
  PanelConfig,
} from "./types";

async function loadActionInputs(
  octokit: ReturnType<typeof github.getOctokit>,
  owner: string,
  repo: string
): Promise<ActionInputs> {
  const githubToken = core.getInput("github-token", { required: true });
  const configInline = core.getInput("config");
  const configPath = core.getInput("config-path");
  const location = core.getInput("location") as "comment" | "body";
  const marker = core.getInput("marker");
  const panelHeader = core.getInput("panel-header");

  if (!configInline && !configPath) {
    throw new Error('Either "config" or "config-path" must be provided');
  }

  if (location !== "comment" && location !== "body") {
    throw new Error(`Invalid location "${location}": must be "comment" or "body"`);
  }

  let configYaml: string;
  if (configInline) {
    configYaml = configInline;
  } else {
    core.info(`Fetching config from ${configPath}`);
    configYaml = await fetchFileFromRepo(octokit, owner, repo, configPath);
  }

  const config = parseConfig(configYaml);

  return { githubToken, config, location, marker, panelHeader };
}

async function renderAndPersist(
  octokit: ReturnType<typeof github.getOctokit>,
  owner: string,
  repo: string,
  prNumber: number,
  panelConfig: PanelConfig,
  state: ControlPanelState,
  location: "comment" | "body",
  marker: string,
  panelHeader: string
): Promise<number | undefined> {
  const body = buildControlPanelBody(
    panelConfig.primaryItems,
    panelConfig.advancedItems,
    state,
    marker,
    panelHeader,
    panelConfig.isForkPr
  );

  if (location === "comment") {
    return upsertControlPanelComment(octokit, owner, repo, prNumber, body, marker);
  }

  const pr = await getPullRequest(octokit, owner, repo, prNumber);
  const newBody = spliceControlPanelIntoBody(pr.body ?? "", body, marker);
  await updatePullRequestBody(octokit, owner, repo, prNumber, newBody);
  return undefined;
}

async function handlePullRequestEvent(
  octokit: ReturnType<typeof github.getOctokit>,
  owner: string,
  repo: string,
  inputs: ActionInputs
): Promise<void> {
  const pr = github.context.payload.pull_request;
  if (!pr) {
    core.setFailed("No pull_request in event payload");
    return;
  }

  const prNumber = pr.number as number;
  const isForkPr = isForkPullRequest(
    pr as unknown as { head: { repo: { full_name: string } | null } },
    owner,
    repo
  );

  const panelConfig = buildPanelConfig(inputs.config, isForkPr);

  await ensureControlLabels(octokit, owner, repo, panelConfig);

  const currentLabels = new Set(
    ((pr.labels || []) as Array<{ name: string }>).map((l) => l.name)
  );

  const relevantLabels = [
    ...panelConfig.managedItems.map((item) => item.label),
    ...panelConfig.forcedDisabledLabels,
  ];
  const hasAnyManagedLabel = relevantLabels.some((label) =>
    currentLabels.has(label)
  );

  let existingPanel: { id: number; body?: string } | null = null;
  if (inputs.location === "comment") {
    existingPanel = await findControlPanelComment(
      octokit,
      owner,
      repo,
      prNumber,
      inputs.marker
    );
  }

  const hasExistingPanel =
    inputs.location === "comment"
      ? existingPanel !== null
      : (pr.body ?? "").includes(inputs.marker);

  const state =
    hasExistingPanel || hasAnyManagedLabel
      ? stateFromLabels(panelConfig.managedItems, currentLabels)
      : defaultState(panelConfig.managedItems);

  const syncResult = await syncLabelsFromState(
    octokit,
    owner,
    repo,
    prNumber,
    currentLabels,
    state,
    panelConfig
  );

  const commentId = await renderAndPersist(
    octokit,
    owner,
    repo,
    prNumber,
    panelConfig,
    state,
    inputs.location,
    inputs.marker,
    inputs.panelHeader
  );

  core.setOutput("labels-added", syncResult.labelsAdded.join(","));
  core.setOutput("labels-removed", syncResult.labelsRemoved.join(","));
  if (commentId !== undefined) {
    core.setOutput("comment-id", commentId.toString());
  }
}

async function handleIssueCommentEvent(
  octokit: ReturnType<typeof github.getOctokit>,
  owner: string,
  repo: string,
  inputs: ActionInputs
): Promise<void> {
  if (inputs.location !== "comment") {
    core.info("location is not 'comment'; issue_comment events only apply to comment mode.");
    return;
  }

  const issue = github.context.payload.issue;
  if (!issue?.pull_request) {
    core.info("Comment is not on a pull request; skipping.");
    return;
  }

  const issueNumber = issue.number as number;
  const commentBody = github.context.payload.comment?.body || "";

  if (!commentBody.includes(inputs.marker)) {
    core.info("Edited comment is not the control panel comment; skipping.");
    return;
  }

  const commentAuthor =
    github.context.payload.comment?.user?.login ?? "";
  if (commentAuthor !== "github-actions[bot]") {
    core.warning(
      `Ignoring control-panel edit from non-bot comment (author: ${commentAuthor})`
    );
    return;
  }

  const pr = await getPullRequest(octokit, owner, repo, issueNumber);
  const isForkPr = isForkPullRequest(pr, owner, repo);
  const panelConfig = buildPanelConfig(inputs.config, isForkPr);

  await ensureControlLabels(octokit, owner, repo, panelConfig);

  const currentLabels = new Set(
    (pr.labels || []).map((l) => l.name).filter((n): n is string => !!n)
  );

  const labelState = stateFromLabels(panelConfig.managedItems, currentLabels);
  const resetRequested = isResetRequested(commentBody);

  const desiredState: ControlPanelState = resetRequested
    ? labelState
    : Object.fromEntries(
        panelConfig.managedItems.map((item) => [
          item.label,
          readCheckboxByKey(commentBody, item.label) ?? labelState[item.label],
        ])
      );

  if (resetRequested) {
    core.info("Reset requested — rebuilding control panel from labels");
  }

  const syncResult = await syncLabelsFromState(
    octokit,
    owner,
    repo,
    issueNumber,
    currentLabels,
    desiredState,
    panelConfig
  );

  const commentId = await renderAndPersist(
    octokit,
    owner,
    repo,
    issueNumber,
    panelConfig,
    desiredState,
    inputs.location,
    inputs.marker,
    inputs.panelHeader
  );

  core.setOutput("labels-added", syncResult.labelsAdded.join(","));
  core.setOutput("labels-removed", syncResult.labelsRemoved.join(","));
  if (commentId !== undefined) {
    core.setOutput("comment-id", commentId.toString());
  }
}

async function handlePullRequestBodyEdit(
  octokit: ReturnType<typeof github.getOctokit>,
  owner: string,
  repo: string,
  inputs: ActionInputs
): Promise<void> {
  if (inputs.location !== "body") {
    core.info("location is not 'body'; body-edit handling only applies to body mode.");
    return;
  }

  const pr = github.context.payload.pull_request;
  if (!pr) {
    core.setFailed("No pull_request in event payload");
    return;
  }

  const prNumber = pr.number as number;
  const prBody = (pr.body as string) ?? "";

  if (!prBody.includes(inputs.marker)) {
    core.info("PR body does not contain control panel marker; skipping body-edit handler.");
    return;
  }

  const isForkPr = isForkPullRequest(
    pr as unknown as { head: { repo: { full_name: string } | null } },
    owner,
    repo
  );
  const panelConfig = buildPanelConfig(inputs.config, isForkPr);

  await ensureControlLabels(octokit, owner, repo, panelConfig);

  const currentLabels = new Set(
    ((pr.labels || []) as Array<{ name: string }>).map((l) => l.name)
  );

  const labelState = stateFromLabels(panelConfig.managedItems, currentLabels);
  const resetRequested = isResetRequested(prBody);

  const desiredState: ControlPanelState = resetRequested
    ? labelState
    : Object.fromEntries(
        panelConfig.managedItems.map((item) => [
          item.label,
          readCheckboxByKey(prBody, item.label) ?? labelState[item.label],
        ])
      );

  if (resetRequested) {
    core.info("Reset requested — rebuilding control panel from labels");
  }

  const syncResult = await syncLabelsFromState(
    octokit,
    owner,
    repo,
    prNumber,
    currentLabels,
    desiredState,
    panelConfig
  );

  await renderAndPersist(
    octokit,
    owner,
    repo,
    prNumber,
    panelConfig,
    desiredState,
    inputs.location,
    inputs.marker,
    inputs.panelHeader
  );

  core.setOutput("labels-added", syncResult.labelsAdded.join(","));
  core.setOutput("labels-removed", syncResult.labelsRemoved.join(","));
}

async function run(): Promise<void> {
  try {
    const githubToken = core.getInput("github-token", { required: true });
    const octokit = github.getOctokit(githubToken);
    const { owner, repo } = github.context.repo;
    const eventName = github.context.eventName;

    const inputs = await loadActionInputs(octokit, owner, repo);

    core.info(`Event: ${eventName}, Location: ${inputs.location}`);

    if (
      eventName === "pull_request_target" ||
      eventName === "pull_request"
    ) {
      const action = github.context.payload.action;
      if (action === "edited" && inputs.location === "body") {
        await handlePullRequestBodyEdit(octokit, owner, repo, inputs);
      } else {
        await handlePullRequestEvent(octokit, owner, repo, inputs);
      }
    } else if (eventName === "issue_comment") {
      await handleIssueCommentEvent(octokit, owner, repo, inputs);
    } else {
      core.warning(
        `Unsupported event "${eventName}". ` +
          "This action supports pull_request, pull_request_target, and issue_comment events."
      );
    }
  } catch (error) {
    if (error instanceof Error) {
      core.setFailed(error.message);
    } else {
      core.setFailed(String(error));
    }
  }
}

run();
