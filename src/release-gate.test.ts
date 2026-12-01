import { expect, it } from "vitest";

// Plan 36.5: a commit on `main` that fails, to see the release job leave `production` where it is.
// Removed by the next commit.
it("fails on purpose", () => {
  expect("red").toBe("green");
});
