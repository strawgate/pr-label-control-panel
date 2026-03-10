# PR Label Control Panel

A GitHub Action that maintains an interactive control panel in pull requests — rendered as checkboxes in a PR comment or the PR body — that toggles PR labels to enable or disable automations.

## How It Works

1. When a PR is opened, the action creates a control panel (as a comment or in the PR body) listing each configured automation as a checkbox
2. Each item is either **opt-out** or **opt-in**, controlling the relationship between the checkbox and the label:
   - **opt-out** (default): checkbox starts **checked** (enabled). Unchecking adds the label. Label present = automation disabled.
   - **opt-in**: checkbox starts **unchecked** (disabled). Checking adds the label. Label present = automation enabled.
3. When labels are added/removed externally, the control panel updates to reflect the current state
4. When a user edits the control panel checkboxes, labels are synced to match
5. Fork PRs can have a different set of available automations and forced-disabled labels

## Configuration

Configuration is provided as YAML — either inline in the workflow or as a file in the repository.

### Config File (`.github/pr-control-panel.yml`)

```yaml
items:
  - label: no-review
    title: Code Review
    tooltip: Runs automated code review on PRs
    color: "0e8a16"
    description: Disable code review

  - label: no-lint
    title: Auto-fix Lint
    tooltip: Automatically fixes lint issues
    color: "2f855a"
    description: Disable auto-fix lint

  - label: enable-preview
    title: PR Preview
    tooltip: Deploy a preview environment for this PR
    color: "0366d6"
    description: Enable PR preview
    mode: opt-in
```

### Item Fields

| Field       | Required | Description                                              |
| ----------- | -------- | -------------------------------------------------------- |
| `label`     | Yes      | GitHub label name (e.g. `no-review` or `enable-preview`) |
| `title`     | Yes      | Human-readable name shown in the checkbox                |
| `tooltip`   | Yes      | Hover text explaining what the automation does           |
| `color`     | Yes      | Hex color for the GitHub label (without `#`)             |
| `description` | Yes    | Label description shown in GitHub's label management     |
| `mode`      | No       | `opt-out` (default) or `opt-in`                          |

### Opt-Out vs Opt-In

| Mode    | Default State        | Label Present Means       | Typical Label Prefix |
| ------- | -------------------- | ------------------------- | -------------------- |
| opt-out | Enabled (checked)    | Automation **disabled**   | `no-` (e.g. `no-review`) |
| opt-in  | Disabled (unchecked) | Automation **enabled**    | `enable-` (e.g. `enable-preview`) |

### Additional Config Sections

```yaml
items:
  - label: no-review
    title: Code Review
    tooltip: Runs automated code review
    color: "0e8a16"
    description: Disable code review

# Items shown only for fork PRs (falls back to items if omitted)
fork-items:
  - label: no-review
    title: Code Review
    tooltip: Runs automated code review
    color: "0e8a16"
    description: Disable code review

# Extra section for less common controls
advanced-items:
  - label: enable-preview
    title: PR Preview
    tooltip: Deploy a preview environment
    color: "0366d6"
    description: Enable PR preview
    mode: opt-in

# Labels always applied on fork PRs (e.g. for automations that need write access)
fork-forced-disabled-labels:
  - no-fix-feedback
  - no-fix-conflicts
```

## Usage

### With Config File

```yaml
name: PR Control Panel
on:
  pull_request_target:
    types: [opened, reopened, labeled, unlabeled]
  issue_comment:
    types: [edited]

concurrency:
  group: pr-control-panel-${{ github.event.pull_request.number || github.event.issue.number }}
  cancel-in-progress: true

permissions:
  contents: read
  issues: write
  pull-requests: write

jobs:
  sync-control-panel:
    if: >-
      github.event_name == 'pull_request_target' ||
      (github.event_name == 'issue_comment' &&
       github.event.issue.pull_request != null &&
       github.event.sender.login != 'github-actions[bot]' &&
       contains(github.event.comment.body, '<!-- pr-control-panel -->'))
    runs-on: ubuntu-latest
    steps:
      - name: Sync control panel
        uses: strawgate/pr-label-control-panel@v0
        with:
          github-token: ${{ secrets.GITHUB_TOKEN }}
          config-path: .github/pr-control-panel.yml
```

### With Inline Config

```yaml
      - name: Sync control panel
        uses: strawgate/pr-label-control-panel@v0
        with:
          github-token: ${{ secrets.GITHUB_TOKEN }}
          config: |
            items:
              - label: no-review
                title: Code Review
                tooltip: Runs automated code review on PRs
                color: "0e8a16"
                description: Disable code review
              - label: no-lint
                title: Auto-fix Lint
                tooltip: Automatically fixes lint issues
                color: "2f855a"
                description: Disable auto-fix lint
```

### Body Mode

Place the control panel directly in the PR body instead of a comment:

```yaml
      - name: Sync control panel
        uses: strawgate/pr-label-control-panel@v0
        with:
          github-token: ${{ secrets.GITHUB_TOKEN }}
          location: body
          config-path: .github/pr-control-panel.yml
```

When using body mode, add `edited` to the `pull_request_target` types to detect checkbox changes:

```yaml
on:
  pull_request_target:
    types: [opened, reopened, labeled, unlabeled, edited]
```

## Inputs

| Input          | Description                                                              | Required | Default                     |
| -------------- | ------------------------------------------------------------------------ | -------- | --------------------------- |
| `github-token` | GitHub token with PR read/write permissions                              | Yes      | `${{ github.token }}`       |
| `config`       | Inline YAML configuration (see Configuration section)                    | No*      | `''`                        |
| `config-path`  | Path to a YAML config file in the repo (fetched via API, no checkout)    | No*      | `''`                        |
| `location`     | Where to render: `comment` or `body`                                     | No       | `comment`                   |
| `marker`       | HTML comment marker identifying the panel                                | No       | `<!-- pr-control-panel -->` |
| `panel-header` | Header text above the control panel                                      | No       | `🤖 AI Assistant 🤖`       |

\* One of `config` or `config-path` must be provided.

## Outputs

| Output          | Description                                              |
| --------------- | -------------------------------------------------------- |
| `comment-id`    | ID of the control panel comment (only in `comment` mode) |
| `labels-added`  | Comma-separated list of labels added during this run     |
| `labels-removed`| Comma-separated list of labels removed during this run   |

## Permissions

```yaml
permissions:
  contents: read
  issues: write
  pull-requests: write
```

## Security

This action is designed for use with `pull_request_target`. It **only** interacts with the GitHub API (labels and comments) and never checks out or executes PR code. When using `config-path`, the file is read from the repository's default branch via the API. See [SECURITY.md](SECURITY.md) for details.

## License

MIT
