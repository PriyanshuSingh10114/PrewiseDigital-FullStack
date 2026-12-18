import { expect, test } from "vitest";
import {
  actions,
  states,
  draft,
  extract,
  edit,
  move,
  filters,
} from "../../lib/domain";
test("exhaustive policy including ownership", () => {
  for (const role of ["creator", "reviewer"] as const)
    for (const own of [true, false]) {
      const edges = states.flatMap((a) =>
        states
          .filter((b) => actions(role, a, own).includes(b))
          .map((b) => a + " " + b),
      );
      expect(edges).toEqual(
        role === "reviewer"
          ? ["submitted approved", "submitted rejected"]
          : own
            ? ["draft submitted", "draft cancelled", "submitted cancelled"]
            : [],
      );
    }
});
const valid = { title: " test ", description: "stuff" };
test("trim and reject malformed, privileged and oversized fields", () => {
  expect(draft.parse(valid).title).toBe("test");
  for (const input of [
    {},
    { title: " " },
    { description: "\n" },
    { title: "x".repeat(121) },
    { description: "x".repeat(5001) },
    { role: "creator" },
    { createdBy: "a" },
    { status: "approved" },
  ])
    expect(
      draft.safeParse(
        Object.keys(input).length ? { ...valid, ...input } : input,
      ).success,
    ).toBe(false);
  expect(extract.safeParse({ text: "a".repeat(6001) }).success).toBe(false);
  expect(edit.safeParse({ ...valid, expectedVersion: 0 }).success).toBe(false);
  expect(
    move.safeParse({ targetStatus: "invalid", expectedVersion: 1 }).success,
  ).toBe(false);
  for (const f of [
    { page: "0" },
    { page: "1.1" },
    { status: "x" },
    { limit: "51" },
    { other: "x" },
  ])
    expect(filters.safeParse(f).success).toBe(false);
});
