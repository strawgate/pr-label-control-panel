#!/usr/bin/env bash
set -euo pipefail

# Smoke test for pr-label-control-panel.
#
# Creates a real PR, runs the action via Docker, and verifies:
#   - control panel comment is created with correct checkbox states
#   - labels are synced correctly for opt-out and opt-in items
#   - label changes update the control panel
#
# Required env:
#   GITHUB_TOKEN / GH_TOKEN  - token with contents:write + pull-requests:write
#   GITHUB_REPOSITORY        - owner/repo (set automatically in Actions)
#   GITHUB_RUN_ID            - unique run identifier (set automatically in Actions)

REPO="${GITHUB_REPOSITORY}"
OWNER="${REPO%%/*}"
REPO_NAME="${REPO##*/}"
BRANCH="smoke-test-${GITHUB_RUN_ID:-local-$(date +%s)}"
PR_NUMBER=""
MARKER="<!-- pr-control-panel -->"

CONFIG_YAML='items:
  - label: no-review
    title: Code Review
    tooltip: Runs automated code review
    color: "0e8a16"
    description: Disable code review
  - label: no-lint
    title: Linter
    tooltip: Runs the linter
    color: "2f855a"
    description: Disable linter
  - label: enable-preview
    title: PR Preview
    tooltip: Deploy a preview environment
    color: "0366d6"
    description: Enable PR preview
    mode: opt-in'

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
cleanup() {
  echo ""
  echo "=== Cleanup ==="
  if [ -n "$PR_NUMBER" ]; then
    gh pr close "$PR_NUMBER" --repo "$REPO" --delete-branch 2>/dev/null || true
  fi
  git push origin --delete "$BRANCH" 2>/dev/null || true
  echo "Done."
}
trap cleanup EXIT

fail() {
  echo "FAIL: $1"
  exit 1
}

pass() {
  echo "  PASS: $1"
}

get_pr_labels_json() {
  gh pr view "$PR_NUMBER" --repo "$REPO" --json labels -q '.labels'
}

get_pr_labels_names() {
  gh pr view "$PR_NUMBER" --repo "$REPO" --json labels -q '.labels[].name'
}

get_control_panel_comment() {
  gh api "repos/$REPO/issues/$PR_NUMBER/comments" --paginate \
    -q ".[] | select(.body | contains(\"$MARKER\")) | .body"
}

build_event_json() {
  local action="$1"
  local labels_json
  labels_json=$(get_pr_labels_json)

  local event_file
  event_file=$(mktemp)
  cat > "$event_file" << EOF
{
  "action": "$action",
  "pull_request": {
    "number": $PR_NUMBER,
    "labels": $labels_json,
    "body": "",
    "head": {
      "repo": {
        "full_name": "$REPO"
      }
    }
  }
}
EOF
  echo "$event_file"
}

run_action() {
  local action="$1"
  local event_file
  event_file=$(build_event_json "$action")

  echo "  Running action with event action=$action ..."
  docker run --rm \
    -e "INPUT_GITHUB-TOKEN=$GITHUB_TOKEN" \
    -e "INPUT_CONFIG=$CONFIG_YAML" \
    -e "INPUT_CONFIG-PATH=" \
    -e "INPUT_LOCATION=comment" \
    -e "INPUT_MARKER=$MARKER" \
    -e "INPUT_PANEL-HEADER=Smoke Test Panel" \
    -e "GITHUB_REPOSITORY=$REPO" \
    -e "GITHUB_EVENT_NAME=pull_request" \
    -e "GITHUB_EVENT_PATH=/github/event.json" \
    -v "$event_file:/github/event.json:ro" \
    pr-label-control-panel

  rm -f "$event_file"
}

# ---------------------------------------------------------------------------
# 1. Create a test branch and PR
# ---------------------------------------------------------------------------
echo "=== Setup: Creating test PR ==="

git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git checkout -b "$BRANCH"

cat > smoke-test-file.txt << 'CONTENT'
This file exists only for the smoke test.
It will be cleaned up automatically.
CONTENT

git add smoke-test-file.txt
git commit -m "smoke test: add test file"
git push origin "$BRANCH"

PR_URL=$(gh pr create \
  --repo "$REPO" \
  --title "[CI] Smoke Test $BRANCH" \
  --body "Automated smoke test -- will be cleaned up automatically." \
  --base main \
  --head "$BRANCH")

PR_NUMBER=$(gh pr view "$PR_URL" --repo "$REPO" --json number -q .number)
echo "Created PR #$PR_NUMBER"

# ---------------------------------------------------------------------------
# 2. Run 1: pull_request opened — fresh panel creation
# ---------------------------------------------------------------------------
echo ""
echo "=== Run 1: pull_request opened ==="
run_action "opened"

echo ""
echo "=== Verify 1: Initial control panel ==="

COMMENT_BODY=$(get_control_panel_comment)
[ -n "$COMMENT_BODY" ] || fail "Control panel comment not found"
pass "Control panel comment exists"

echo "$COMMENT_BODY" | grep -q '\- \[x\].*<!-- label:no-review -->' \
  || fail "no-review should be checked (opt-out default)"
pass "no-review checkbox is checked"

echo "$COMMENT_BODY" | grep -q '\- \[x\].*<!-- label:no-lint -->' \
  || fail "no-lint should be checked (opt-out default)"
pass "no-lint checkbox is checked"

echo "$COMMENT_BODY" | grep -q '\- \[ \].*<!-- label:enable-preview -->' \
  || fail "enable-preview should be unchecked (opt-in default)"
pass "enable-preview checkbox is unchecked"

echo "$COMMENT_BODY" | grep -q "2 Enabled Automations" \
  || fail "Expected '2 Enabled Automations' in summary"
pass "Summary shows 2 enabled"

echo "$COMMENT_BODY" | grep -q "1 Disabled Automations" \
  || fail "Expected '1 Disabled Automations' in summary"
pass "Summary shows 1 disabled"

LABELS=$(get_pr_labels_names)
if echo "$LABELS" | grep -q "^no-review$"; then
  fail "no-review label should NOT be present (opt-out enabled)"
fi
pass "no-review label is absent"

if echo "$LABELS" | grep -q "^no-lint$"; then
  fail "no-lint label should NOT be present (opt-out enabled)"
fi
pass "no-lint label is absent"

if echo "$LABELS" | grep -q "^enable-preview$"; then
  fail "enable-preview label should NOT be present (opt-in disabled)"
fi
pass "enable-preview label is absent"

REPO_LABELS=$(gh label list --repo "$REPO" --json name -q '.[].name')
echo "$REPO_LABELS" | grep -q "no-review" \
  || fail "no-review label should have been created in repo"
echo "$REPO_LABELS" | grep -q "no-lint" \
  || fail "no-lint label should have been created in repo"
echo "$REPO_LABELS" | grep -q "enable-preview" \
  || fail "enable-preview label should have been created in repo"
pass "All labels created in repo"

# ---------------------------------------------------------------------------
# 3. Run 2: Add label → pull_request labeled
# ---------------------------------------------------------------------------
echo ""
echo "=== Mutate: Adding no-review label ==="
gh pr edit "$PR_NUMBER" --repo "$REPO" --add-label "no-review"
sleep 2

echo ""
echo "=== Run 2: pull_request labeled ==="
run_action "labeled"

echo ""
echo "=== Verify 2: After disabling no-review ==="

COMMENT_BODY=$(get_control_panel_comment)

echo "$COMMENT_BODY" | grep -q '\- \[ \].*<!-- label:no-review -->' \
  || fail "no-review should be unchecked after adding label"
pass "no-review checkbox is now unchecked"

echo "$COMMENT_BODY" | grep -q '\- \[x\].*<!-- label:no-lint -->' \
  || fail "no-lint should still be checked"
pass "no-lint checkbox is still checked"

echo "$COMMENT_BODY" | grep -q '\- \[ \].*<!-- label:enable-preview -->' \
  || fail "enable-preview should still be unchecked"
pass "enable-preview checkbox is still unchecked"

echo "$COMMENT_BODY" | grep -q "1 Enabled Automations" \
  || fail "Expected '1 Enabled Automations' after disabling no-review"
pass "Summary updated to 1 enabled"

echo "$COMMENT_BODY" | grep -q "2 Disabled Automations" \
  || fail "Expected '2 Disabled Automations' after disabling no-review"
pass "Summary updated to 2 disabled"

# ---------------------------------------------------------------------------
# 4. Run 3: Remove label → pull_request unlabeled
# ---------------------------------------------------------------------------
echo ""
echo "=== Mutate: Removing no-review label ==="
gh pr edit "$PR_NUMBER" --repo "$REPO" --remove-label "no-review"
sleep 2

echo ""
echo "=== Run 3: pull_request unlabeled ==="
run_action "unlabeled"

echo ""
echo "=== Verify 3: After re-enabling no-review ==="

COMMENT_BODY=$(get_control_panel_comment)

echo "$COMMENT_BODY" | grep -q '\- \[x\].*<!-- label:no-review -->' \
  || fail "no-review should be checked again after removing label"
pass "no-review checkbox is checked again"

echo "$COMMENT_BODY" | grep -q '\- \[x\].*<!-- label:no-lint -->' \
  || fail "no-lint should still be checked"
pass "no-lint checkbox is still checked"

FINAL_LABELS=$(get_pr_labels_names)
if echo "$FINAL_LABELS" | grep -q "no-review"; then
  fail "no-review label should be absent after re-enabling"
fi
pass "no-review label is absent after re-enabling"

echo ""
echo "=== ALL SMOKE TESTS PASSED ==="
