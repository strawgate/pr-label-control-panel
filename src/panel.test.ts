import { buildControlPanelBody, spliceControlPanelIntoBody } from "./panel";
import { ControlPanelItem } from "./types";

const MARKER = "<!-- pr-control-panel -->";

const item = (label: string, title: string, mode: "opt-in" | "opt-out" = "opt-out"): ControlPanelItem => ({
  label,
  title,
  tooltip: `Tooltip for ${title}`,
  color: "0e8a16",
  description: mode === "opt-out" ? `Disable ${title}` : `Enable ${title}`,
  mode,
});

describe("buildControlPanelBody", () => {
  const items: ControlPanelItem[] = [
    item("no-review", "Code Review"),
    item("no-lint", "Linter"),
  ];
  const advancedItems: ControlPanelItem[] = [
    item("no-preview", "Preview"),
  ];

  it("shows all items as enabled by default", () => {
    const state = { "no-review": true, "no-lint": true, "no-preview": true };
    const body = buildControlPanelBody(items, advancedItems, state, MARKER, "Header", false);
    expect(body).toContain(MARKER);
    expect(body).toContain("3 Enabled Automations");
    expect(body).toContain("0 Disabled Automations");
    expect(body).toContain("[x]");
    const checkboxLines = body.split("\n").filter((l) => l.startsWith("- ["));
    const itemCheckboxes = checkboxLines.filter((l) => l.includes("<!-- label:"));
    expect(itemCheckboxes.every((l) => l.includes("[x]"))).toBe(true);
  });

  it("separates enabled and disabled items", () => {
    const state = { "no-review": true, "no-lint": false, "no-preview": false };
    const body = buildControlPanelBody(items, advancedItems, state, MARKER, "Header", false);
    expect(body).toContain("1 Enabled Automations");
    expect(body).toContain("2 Disabled Automations");
    expect(body).toContain("**Enabled automations**");
    expect(body).toContain("**Disabled automations**");
  });

  it("includes fork note when isForkPr is true", () => {
    const state = { "no-review": true, "no-lint": true, "no-preview": true };
    const body = buildControlPanelBody(items, advancedItems, state, MARKER, "Header", true);
    expect(body).toContain("Fork PR detected");
  });

  it("does not include fork note when isForkPr is false", () => {
    const state = { "no-review": true, "no-lint": true, "no-preview": true };
    const body = buildControlPanelBody(items, advancedItems, state, MARKER, "Header", false);
    expect(body).not.toContain("Fork PR detected");
  });

  it("includes the panel header", () => {
    const state = { "no-review": true, "no-lint": true, "no-preview": true };
    const body = buildControlPanelBody(items, advancedItems, state, MARKER, "My Custom Header", false);
    expect(body).toContain("My Custom Header");
  });

  it("includes reset checkbox in troubleshooting", () => {
    const state = { "no-review": true, "no-lint": true, "no-preview": true };
    const body = buildControlPanelBody(items, advancedItems, state, MARKER, "Header", false);
    expect(body).toContain("<!-- action:reset -->");
  });

  it("escapes HTML in titles and tooltips", () => {
    const xssItem = item("no-xss", "<script>alert(1)</script>");
    const state = { "no-xss": true };
    const body = buildControlPanelBody([xssItem], [], state, MARKER, "Header", false);
    expect(body).not.toContain("<script>");
    expect(body).toContain("&lt;script&gt;");
  });

  it("embeds label keys in HTML comments for checkbox parsing", () => {
    const state = { "no-review": true, "no-lint": false };
    const body = buildControlPanelBody(items, [], state, MARKER, "Header", false);
    expect(body).toContain("<!-- label:no-review -->");
    expect(body).toContain("<!-- label:no-lint -->");
  });

  it("renders opt-in items correctly when disabled (unchecked)", () => {
    const optInItem = item("enable-preview", "Preview", "opt-in");
    const state = { "enable-preview": false };
    const body = buildControlPanelBody([optInItem], [], state, MARKER, "Header", false);
    expect(body).toContain("0 Enabled Automations");
    expect(body).toContain("1 Disabled Automations");
    expect(body).toContain("[ ]");
    expect(body).toContain("<!-- label:enable-preview -->");
  });

  it("renders mixed opt-in and opt-out items", () => {
    const optOutItem = item("no-review", "Code Review");
    const optInItem = item("enable-preview", "Preview", "opt-in");
    const state = { "no-review": true, "enable-preview": true };
    const body = buildControlPanelBody([optOutItem, optInItem], [], state, MARKER, "Header", false);
    expect(body).toContain("2 Enabled Automations");
    expect(body).toContain("0 Disabled Automations");
  });
});

describe("spliceControlPanelIntoBody", () => {
  it("appends panel to empty body", () => {
    const panel = `${MARKER}\nPanel content\n</details>`;
    const result = spliceControlPanelIntoBody("", panel, MARKER);
    expect(result).toBe(panel);
  });

  it("appends panel to non-empty body with separator", () => {
    const panel = `${MARKER}\nPanel content\n</details>`;
    const result = spliceControlPanelIntoBody("Existing body text", panel, MARKER);
    expect(result).toContain("Existing body text");
    expect(result).toContain("\n\n---\n\n");
    expect(result).toContain(panel);
  });

  it("replaces existing panel section", () => {
    const oldPanel = `${MARKER}\nOld content\n</details>`;
    const newPanel = `${MARKER}\nNew content\n</details>`;
    const body = `Before\n\n${oldPanel}\n\nAfter`;
    const result = spliceControlPanelIntoBody(body, newPanel, MARKER);
    expect(result).toContain("Before");
    expect(result).toContain("New content");
    expect(result).not.toContain("Old content");
    expect(result).toContain("After");
  });
});
