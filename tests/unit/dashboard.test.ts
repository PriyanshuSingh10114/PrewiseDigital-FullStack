import { expect, test, vi } from "vitest";
import { dashboard, stats, tally } from "../../lib/service";
import type { DB } from "../../lib/db";
import { states } from "../../lib/domain";

test("empty and terminal counts include every state", () => {
  expect(tally([])).toEqual({
    draft: 0,
    submitted: 0,
    approved: 0,
    rejected: 0,
    cancelled: 0,
  });
  expect(tally([{ status: "approved" }, { status: "approved" }]).approved).toBe(
    2,
  );
});

test("small dashboard reuses the complete RLS result without separate counts", async () => {
  const rows = [{ status: "submitted" }, { status: "cancelled" }];
  const query = {
    select: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    limit: vi.fn().mockResolvedValue({ data: rows, count: 2, error: null }),
  };
  const from = vi.fn(() => query);
  const result = await dashboard({ from } as unknown as DB, {
    role: "reviewer",
    id: "r",
  });
  expect(result.complete).toBe(true);
  expect(result.counts).toMatchObject({ submitted: 1, cancelled: 1, draft: 0 });
  expect(from).toHaveBeenCalledTimes(1);
});

test("capped PostgREST responses never produce partial statistics", async () => {
  const eq = vi
    .fn()
    .mockImplementation(async (_key, status) => ({
      count: status === "draft" ? 501 : 0,
      error: null,
    }));
  const query = {
    select: vi.fn().mockReturnThis(),
    eq,
    limit: vi
      .fn()
      .mockResolvedValue({
        data: [{ status: "draft" }],
        count: 501,
        error: null,
      }),
  };
  const counts = await stats({ from: () => query } as unknown as DB);
  expect(counts.draft).toBe(501);
  expect(eq).toHaveBeenCalledTimes(states.length);
});
