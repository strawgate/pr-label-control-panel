import { isForkPullRequest } from "./github";

describe("isForkPullRequest", () => {
  it("returns false for same-repo PR", () => {
    const pr = { head: { repo: { full_name: "owner/repo" } } };
    expect(isForkPullRequest(pr, "owner", "repo")).toBe(false);
  });

  it("returns true for fork PR", () => {
    const pr = { head: { repo: { full_name: "other-user/repo" } } };
    expect(isForkPullRequest(pr, "owner", "repo")).toBe(true);
  });

  it("returns true when head repo is null (deleted fork)", () => {
    const pr = { head: { repo: null } };
    expect(isForkPullRequest(pr, "owner", "repo")).toBe(true);
  });

  it("is case-sensitive on repo name", () => {
    const pr = { head: { repo: { full_name: "Owner/Repo" } } };
    expect(isForkPullRequest(pr, "owner", "repo")).toBe(true);
  });
});
