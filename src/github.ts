import * as core from "@actions/core";
import { OctokitClient } from "./types";

/**
 * Fetch a file's contents from the repository via the GitHub API.
 * Reads from the default branch (no checkout required — safe for pull_request_target).
 */
export async function fetchFileFromRepo(
  octokit: OctokitClient,
  owner: string,
  repo: string,
  path: string,
  ref?: string
): Promise<string> {
  const response = await octokit.rest.repos.getContent({
    owner,
    repo,
    path,
    ...(ref ? { ref } : {}),
  });

  const data = response.data;
  if (Array.isArray(data) || data.type !== "file" || !("content" in data)) {
    throw new Error(`"${path}" is not a file or has no content`);
  }

  return Buffer.from(data.content, "base64").toString("utf-8");
}

export async function getPullRequest(
  octokit: OctokitClient,
  owner: string,
  repo: string,
  prNumber: number
): Promise<{
  number: number;
  labels: Array<{ name?: string }>;
  body: string | null;
  head: { repo: { full_name: string } | null };
}> {
  const response = await octokit.rest.pulls.get({
    owner,
    repo,
    pull_number: prNumber,
  });
  return response.data;
}

export async function listComments(
  octokit: OctokitClient,
  owner: string,
  repo: string,
  issueNumber: number
): Promise<Array<{ id: number; body?: string }>> {
  return octokit.paginate(octokit.rest.issues.listComments, {
    owner,
    repo,
    issue_number: issueNumber,
    per_page: 100,
  });
}

export async function findControlPanelComment(
  octokit: OctokitClient,
  owner: string,
  repo: string,
  issueNumber: number,
  marker: string
): Promise<{ id: number; body?: string } | null> {
  const comments = await listComments(octokit, owner, repo, issueNumber);
  return comments.find((comment) => comment.body?.includes(marker)) ?? null;
}

export async function upsertControlPanelComment(
  octokit: OctokitClient,
  owner: string,
  repo: string,
  issueNumber: number,
  body: string,
  marker: string
): Promise<number> {
  const existing = await findControlPanelComment(
    octokit,
    owner,
    repo,
    issueNumber,
    marker
  );

  if (existing) {
    if ((existing.body ?? "") === body) {
      core.info(
        `Control panel comment ${existing.id} already up to date; skipping.`
      );
      return existing.id;
    }
    await octokit.rest.issues.updateComment({
      owner,
      repo,
      comment_id: existing.id,
      body,
    });
    core.info(`Updated control panel comment ${existing.id}`);
    return existing.id;
  }

  const created = await octokit.rest.issues.createComment({
    owner,
    repo,
    issue_number: issueNumber,
    body,
  });
  core.info(`Created control panel comment ${created.data.id}`);
  return created.data.id;
}

export async function updatePullRequestBody(
  octokit: OctokitClient,
  owner: string,
  repo: string,
  prNumber: number,
  body: string
): Promise<void> {
  await octokit.rest.pulls.update({
    owner,
    repo,
    pull_number: prNumber,
    body,
  });
  core.info(`Updated PR #${prNumber} body`);
}

export function isForkPullRequest(
  pr: { head: { repo: { full_name: string } | null } },
  owner: string,
  repo: string
): boolean {
  const baseRepoFullName = `${owner}/${repo}`;
  return pr.head.repo?.full_name !== baseRepoFullName;
}
