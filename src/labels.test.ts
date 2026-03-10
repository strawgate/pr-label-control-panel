import { syncLabelsFromState, ensureLabel, ensureControlLabels } from "./labels";
import { ControlPanelItem, OctokitClient, PanelConfig } from "./types";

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

function mockOctokit() {
  return {
    rest: {
      issues: {
        addLabels: jest.fn(async () => undefined),
        removeLabel: jest.fn(async () => undefined),
        getLabel: jest.fn(async () => {
          throw { status: 404 };
        }),
        createLabel: jest.fn(async () => undefined),
      },
    },
  } as unknown as OctokitClient & {
    rest: {
      issues: {
        addLabels: jest.Mock;
        removeLabel: jest.Mock;
        getLabel: jest.Mock;
        createLabel: jest.Mock;
      };
    };
  };
}

describe("syncLabelsFromState", () => {
  const owner = "test-owner";
  const repo = "test-repo";
  const issueNumber = 42;

  it("opt-out enabled: removes label if present", async () => {
    const octokit = mockOctokit();
    const panelConfig: PanelConfig = {
      isForkPr: false,
      primaryItems: [optOut("no-review")],
      advancedItems: [],
      managedItems: [optOut("no-review")],
      forcedDisabledLabels: [],
    };
    const currentLabels = new Set(["no-review"]);
    const state = { "no-review": true };

    const result = await syncLabelsFromState(
      octokit,
      owner,
      repo,
      issueNumber,
      currentLabels,
      state,
      panelConfig
    );

    expect(result.labelsRemoved).toEqual(["no-review"]);
    expect(result.labelsAdded).toEqual([]);
    expect(currentLabels.has("no-review")).toBe(false);
  });

  it("opt-out disabled: adds label if absent", async () => {
    const octokit = mockOctokit();
    const panelConfig: PanelConfig = {
      isForkPr: false,
      primaryItems: [optOut("no-review")],
      advancedItems: [],
      managedItems: [optOut("no-review")],
      forcedDisabledLabels: [],
    };
    const currentLabels = new Set<string>();
    const state = { "no-review": false };

    const result = await syncLabelsFromState(
      octokit,
      owner,
      repo,
      issueNumber,
      currentLabels,
      state,
      panelConfig
    );

    expect(result.labelsAdded).toEqual(["no-review"]);
    expect(result.labelsRemoved).toEqual([]);
    expect(currentLabels.has("no-review")).toBe(true);
  });

  it("opt-out enabled: no-op if label already absent", async () => {
    const octokit = mockOctokit();
    const panelConfig: PanelConfig = {
      isForkPr: false,
      primaryItems: [optOut("no-review")],
      advancedItems: [],
      managedItems: [optOut("no-review")],
      forcedDisabledLabels: [],
    };
    const currentLabels = new Set<string>();
    const state = { "no-review": true };

    const result = await syncLabelsFromState(
      octokit,
      owner,
      repo,
      issueNumber,
      currentLabels,
      state,
      panelConfig
    );

    expect(result.labelsAdded).toEqual([]);
    expect(result.labelsRemoved).toEqual([]);
    expect(octokit.rest.issues.removeLabel).not.toHaveBeenCalled();
    expect(octokit.rest.issues.addLabels).not.toHaveBeenCalled();
  });

  it("opt-in enabled: adds label if absent", async () => {
    const octokit = mockOctokit();
    const panelConfig: PanelConfig = {
      isForkPr: false,
      primaryItems: [optIn("enable-preview")],
      advancedItems: [],
      managedItems: [optIn("enable-preview")],
      forcedDisabledLabels: [],
    };
    const currentLabels = new Set<string>();
    const state = { "enable-preview": true };

    const result = await syncLabelsFromState(
      octokit,
      owner,
      repo,
      issueNumber,
      currentLabels,
      state,
      panelConfig
    );

    expect(result.labelsAdded).toEqual(["enable-preview"]);
    expect(result.labelsRemoved).toEqual([]);
  });

  it("opt-in disabled: removes label if present", async () => {
    const octokit = mockOctokit();
    const panelConfig: PanelConfig = {
      isForkPr: false,
      primaryItems: [optIn("enable-preview")],
      advancedItems: [],
      managedItems: [optIn("enable-preview")],
      forcedDisabledLabels: [],
    };
    const currentLabels = new Set(["enable-preview"]);
    const state = { "enable-preview": false };

    const result = await syncLabelsFromState(
      octokit,
      owner,
      repo,
      issueNumber,
      currentLabels,
      state,
      panelConfig
    );

    expect(result.labelsRemoved).toEqual(["enable-preview"]);
    expect(result.labelsAdded).toEqual([]);
  });

  it("opt-in enabled: no-op if label already present", async () => {
    const octokit = mockOctokit();
    const panelConfig: PanelConfig = {
      isForkPr: false,
      primaryItems: [optIn("enable-preview")],
      advancedItems: [],
      managedItems: [optIn("enable-preview")],
      forcedDisabledLabels: [],
    };
    const currentLabels = new Set(["enable-preview"]);
    const state = { "enable-preview": true };

    const result = await syncLabelsFromState(
      octokit,
      owner,
      repo,
      issueNumber,
      currentLabels,
      state,
      panelConfig
    );

    expect(result.labelsAdded).toEqual([]);
    expect(result.labelsRemoved).toEqual([]);
  });

  it("handles mixed opt-in and opt-out items", async () => {
    const octokit = mockOctokit();
    const panelConfig: PanelConfig = {
      isForkPr: false,
      primaryItems: [optOut("no-review"), optIn("enable-preview")],
      advancedItems: [],
      managedItems: [optOut("no-review"), optIn("enable-preview")],
      forcedDisabledLabels: [],
    };
    const currentLabels = new Set<string>();
    const state = { "no-review": true, "enable-preview": true };

    const result = await syncLabelsFromState(
      octokit,
      owner,
      repo,
      issueNumber,
      currentLabels,
      state,
      panelConfig
    );

    expect(result.labelsAdded).toEqual(["enable-preview"]);
    expect(result.labelsRemoved).toEqual([]);
  });

  it("applies forced disabled labels", async () => {
    const octokit = mockOctokit();
    const panelConfig: PanelConfig = {
      isForkPr: true,
      primaryItems: [optOut("no-review")],
      advancedItems: [],
      managedItems: [optOut("no-review")],
      forcedDisabledLabels: ["no-fix-feedback"],
    };
    const currentLabels = new Set<string>();
    const state = { "no-review": true };

    const result = await syncLabelsFromState(
      octokit,
      owner,
      repo,
      issueNumber,
      currentLabels,
      state,
      panelConfig
    );

    expect(result.labelsAdded).toContain("no-fix-feedback");
  });

  it("forced label is no-op if already present", async () => {
    const octokit = mockOctokit();
    const panelConfig: PanelConfig = {
      isForkPr: true,
      primaryItems: [],
      advancedItems: [],
      managedItems: [],
      forcedDisabledLabels: ["no-fix-feedback"],
    };
    const currentLabels = new Set(["no-fix-feedback"]);

    const result = await syncLabelsFromState(
      octokit,
      owner,
      repo,
      issueNumber,
      currentLabels,
      {},
      panelConfig
    );

    expect(result.labelsAdded).toEqual([]);
    expect(octokit.rest.issues.addLabels).not.toHaveBeenCalled();
  });
});

describe("ensureLabel", () => {
  it("creates label when it does not exist (404)", async () => {
    const octokit = mockOctokit();
    await ensureLabel(octokit, "owner", "repo", "my-label", "ff0000", "My label");
    expect(octokit.rest.issues.createLabel).toHaveBeenCalledWith({
      owner: "owner",
      repo: "repo",
      name: "my-label",
      color: "ff0000",
      description: "My label",
    });
  });

  it("does not create label when it already exists", async () => {
    const octokit = mockOctokit();
    (octokit.rest.issues.getLabel as jest.Mock).mockResolvedValue({ data: {} });
    await ensureLabel(octokit, "owner", "repo", "my-label", "ff0000", "My label");
    expect(octokit.rest.issues.createLabel).not.toHaveBeenCalled();
  });

  it("rethrows non-404 errors", async () => {
    const octokit = mockOctokit();
    (octokit.rest.issues.getLabel as jest.Mock).mockRejectedValue({
      status: 500,
      message: "Server error",
    });
    await expect(
      ensureLabel(octokit, "owner", "repo", "my-label", "ff0000", "My label")
    ).rejects.toEqual({ status: 500, message: "Server error" });
  });
});

describe("ensureControlLabels", () => {
  it("creates all unique labels from primary + advanced items", async () => {
    const octokit = mockOctokit();
    const panelConfig: PanelConfig = {
      isForkPr: false,
      primaryItems: [optOut("no-review"), optOut("no-lint")],
      advancedItems: [optIn("enable-preview")],
      managedItems: [optOut("no-review"), optOut("no-lint"), optIn("enable-preview")],
      forcedDisabledLabels: [],
    };
    await ensureControlLabels(octokit, "owner", "repo", panelConfig);
    expect(octokit.rest.issues.createLabel).toHaveBeenCalledTimes(3);
  });

  it("deduplicates labels appearing in both primary and advanced", async () => {
    const octokit = mockOctokit();
    const shared = optOut("no-review");
    const panelConfig: PanelConfig = {
      isForkPr: false,
      primaryItems: [shared],
      advancedItems: [shared],
      managedItems: [shared, shared],
      forcedDisabledLabels: [],
    };
    await ensureControlLabels(octokit, "owner", "repo", panelConfig);
    expect(octokit.rest.issues.createLabel).toHaveBeenCalledTimes(1);
  });
});
