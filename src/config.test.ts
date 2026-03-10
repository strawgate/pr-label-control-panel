import { parseConfig } from "./config";

describe("parseConfig", () => {
  it("parses a minimal valid config", () => {
    const yaml = `
items:
  - label: no-review
    title: Code Review
    tooltip: Runs automated code review
    color: "0e8a16"
    description: Disable code review
`;
    const config = parseConfig(yaml);
    expect(config.items).toEqual([
      {
        label: "no-review",
        title: "Code Review",
        tooltip: "Runs automated code review",
        color: "0e8a16",
        description: "Disable code review",
        mode: "opt-out",
      },
    ]);
    expect(config.forkItems).toEqual(config.items);
    expect(config.advancedItems).toEqual([]);
    expect(config.forkForcedDisabledLabels).toEqual([]);
  });

  it("defaults mode to opt-out when omitted", () => {
    const yaml = `
items:
  - label: no-review
    title: Code Review
    tooltip: tooltip
    color: "aaa"
    description: desc
`;
    const config = parseConfig(yaml);
    expect(config.items[0].mode).toBe("opt-out");
  });

  it("parses explicit opt-in mode", () => {
    const yaml = `
items:
  - label: enable-preview
    title: Preview
    tooltip: Deploy preview
    color: "0366d6"
    description: Enable preview
    mode: opt-in
`;
    const config = parseConfig(yaml);
    expect(config.items[0].mode).toBe("opt-in");
    expect(config.items[0].label).toBe("enable-preview");
  });

  it("parses multiple items with mixed modes", () => {
    const yaml = `
items:
  - label: no-review
    title: Code Review
    tooltip: Review tooltip
    color: "0e8a16"
    description: Disable code review
  - label: enable-preview
    title: Preview
    tooltip: Preview tooltip
    color: "0366d6"
    description: Enable preview
    mode: opt-in
`;
    const config = parseConfig(yaml);
    expect(config.items).toHaveLength(2);
    expect(config.items[0].mode).toBe("opt-out");
    expect(config.items[1].mode).toBe("opt-in");
  });

  it("parses fork-items separately from items", () => {
    const yaml = `
items:
  - label: no-review
    title: Code Review
    tooltip: tooltip
    color: "0e8a16"
    description: desc
  - label: no-fix
    title: Fix
    tooltip: tooltip
    color: "d73a4a"
    description: desc
fork-items:
  - label: no-review
    title: Code Review
    tooltip: tooltip
    color: "0e8a16"
    description: desc
`;
    const config = parseConfig(yaml);
    expect(config.items).toHaveLength(2);
    expect(config.forkItems).toHaveLength(1);
    expect(config.forkItems[0].label).toBe("no-review");
  });

  it("falls back fork-items to items when not provided", () => {
    const yaml = `
items:
  - label: no-review
    title: Code Review
    tooltip: tooltip
    color: "aaa"
    description: desc
`;
    const config = parseConfig(yaml);
    expect(config.forkItems).toEqual(config.items);
  });

  it("parses advanced-items", () => {
    const yaml = `
items:
  - label: no-review
    title: Code Review
    tooltip: tooltip
    color: "aaa"
    description: desc
advanced-items:
  - label: enable-preview
    title: Preview
    tooltip: tooltip
    color: "bbb"
    description: desc
    mode: opt-in
`;
    const config = parseConfig(yaml);
    expect(config.advancedItems).toHaveLength(1);
    expect(config.advancedItems[0].label).toBe("enable-preview");
    expect(config.advancedItems[0].mode).toBe("opt-in");
  });

  it("parses fork-forced-disabled-labels", () => {
    const yaml = `
items:
  - label: no-review
    title: Code Review
    tooltip: tooltip
    color: "aaa"
    description: desc
fork-forced-disabled-labels:
  - no-fix-feedback
  - no-fix-conflicts
`;
    const config = parseConfig(yaml);
    expect(config.forkForcedDisabledLabels).toEqual([
      "no-fix-feedback",
      "no-fix-conflicts",
    ]);
  });

  it("handles color as a number (YAML auto-parsing)", () => {
    const yaml = `
items:
  - label: no-review
    title: Code Review
    tooltip: tooltip
    color: 0e8a16
    description: desc
`;
    const config = parseConfig(yaml);
    expect(config.items[0].color).toBeTruthy();
  });

  it("throws when items is empty", () => {
    const yaml = `items: []`;
    expect(() => parseConfig(yaml)).toThrow("at least one item");
  });

  it("throws when items is missing", () => {
    const yaml = `fork-items: []`;
    expect(() => parseConfig(yaml)).toThrow("at least one item");
  });

  it("throws on invalid YAML", () => {
    expect(() => parseConfig(":::")).toThrow();
  });

  it("throws when config is not an object", () => {
    expect(() => parseConfig("just a string")).toThrow("YAML mapping");
  });

  it("throws when item is missing required fields", () => {
    const yaml = `
items:
  - label: no-review
    title: Code Review
`;
    expect(() => parseConfig(yaml)).toThrow("tooltip");
  });

  it("throws on invalid mode value", () => {
    const yaml = `
items:
  - label: no-review
    title: Code Review
    tooltip: tooltip
    color: "aaa"
    description: desc
    mode: bogus
`;
    expect(() => parseConfig(yaml)).toThrow('"mode" must be "opt-in" or "opt-out"');
  });

  it("throws when item is not an object", () => {
    const yaml = `
items:
  - just a string
`;
    expect(() => parseConfig(yaml)).toThrow("each item must be an object");
  });

  it("throws when fork-forced-disabled-labels contains non-string", () => {
    const yaml = `
items:
  - label: x
    title: x
    tooltip: x
    color: "x"
    description: x
fork-forced-disabled-labels:
  - 123
`;
    expect(() => parseConfig(yaml)).toThrow("non-empty string");
  });

  it("parses a full config with all sections", () => {
    const yaml = `
items:
  - label: no-review
    title: Code Review
    tooltip: Automated code review
    color: "0e8a16"
    description: Disable code review
  - label: no-lint
    title: Auto-fix Lint
    tooltip: Fixes lint issues
    color: "2f855a"
    description: Disable lint
fork-items:
  - label: no-review
    title: Code Review
    tooltip: Automated code review
    color: "0e8a16"
    description: Disable code review
advanced-items:
  - label: enable-preview
    title: PR Preview
    tooltip: Deploy preview environment
    color: "0366d6"
    description: Enable preview
    mode: opt-in
fork-forced-disabled-labels:
  - no-lint
`;
    const config = parseConfig(yaml);
    expect(config.items).toHaveLength(2);
    expect(config.forkItems).toHaveLength(1);
    expect(config.advancedItems).toHaveLength(1);
    expect(config.advancedItems[0].mode).toBe("opt-in");
    expect(config.forkForcedDisabledLabels).toEqual(["no-lint"]);
  });
});
