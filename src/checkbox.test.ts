import { readCheckboxByKey, isResetRequested } from "./checkbox";

describe("readCheckboxByKey", () => {
  const makeBody = (items: Array<[boolean, string]>) =>
    items
      .map(([checked, key]) =>
        `- [${checked ? "x" : " "}] Some text <!-- label:${key} -->`
      )
      .join("\n");

  it("returns true for a checked checkbox", () => {
    const body = makeBody([[true, "no-review"]]);
    expect(readCheckboxByKey(body, "no-review")).toBe(true);
  });

  it("returns false for an unchecked checkbox", () => {
    const body = makeBody([[false, "no-review"]]);
    expect(readCheckboxByKey(body, "no-review")).toBe(false);
  });

  it("returns null when key is not found", () => {
    const body = makeBody([[true, "no-lint"]]);
    expect(readCheckboxByKey(body, "no-review")).toBeNull();
  });

  it("handles uppercase X", () => {
    const body = "- [X] Some text <!-- label:no-review -->";
    expect(readCheckboxByKey(body, "no-review")).toBe(true);
  });

  it("handles multiple items independently", () => {
    const body = makeBody([
      [true, "no-review"],
      [false, "no-lint"],
    ]);
    expect(readCheckboxByKey(body, "no-review")).toBe(true);
    expect(readCheckboxByKey(body, "no-lint")).toBe(false);
  });

  it("handles special characters in key names", () => {
    const body = "- [x] Text <!-- label:no-pr-review.v2 -->";
    expect(readCheckboxByKey(body, "no-pr-review.v2")).toBe(true);
  });
});

describe("isResetRequested", () => {
  it("returns true when reset checkbox is checked", () => {
    const body = "- [x] Re-sync control panel from labels <!-- action:reset -->";
    expect(isResetRequested(body)).toBe(true);
  });

  it("returns false when reset checkbox is unchecked", () => {
    const body = "- [ ] Re-sync control panel from labels <!-- action:reset -->";
    expect(isResetRequested(body)).toBe(false);
  });

  it("returns false when no reset checkbox exists", () => {
    expect(isResetRequested("some random body")).toBe(false);
  });
});
