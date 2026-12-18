import { expect, test, vi } from "vitest";
import { POST, GET } from "../../app/api/[...path]/route";
import { identity, connect } from "../../lib/db";
import { Fault } from "../../lib/domain";
vi.mock("server-only", () => ({}));
vi.mock("../../lib/db", () => ({
  connect: vi.fn(),
  identity: vi.fn(),
  unwrap: ({ data }: { data: unknown }) => data,
}));
const origin = "http://localhost:3000";
const call = (
  body?: string,
  site = origin,
  type = "application/json",
  path = "requests",
) => {
  const headers = { "content-type": type, origin: site };
  return (body === undefined ? GET : POST)(
    new Request(origin + "/api/" + path, {
      method: body === undefined ? "GET" : "POST",
      headers,
      body,
    }),
    { params: Promise.resolve({ path: path.split("/") }) },
  );
};
test("handler rejects malformed input, cross-site mutations and missing identity", async () => {
  vi.stubEnv("APP_URL", origin);
  expect((await call("{")).status).toBe(400);
  expect((await call("{}", origin, "text/plain")).status).toBe(400);
  expect((await call("{}", "https://bad.example")).status).toBe(403);
  expect((await call("a".repeat(40001))).status).toBe(413);
  vi.mocked(identity).mockRejectedValueOnce(
    new Fault(401, "UNAUTHORIZED", "Sign in"),
  );
  expect((await call()).status).toBe(401);
});
test("route permissions, strict allowlist and database arguments", async () => {
  vi.stubEnv("APP_URL", origin);
  const rpc = vi.fn().mockResolvedValue({ data: { status: "draft" } });
  vi.mocked(connect).mockResolvedValue({ rpc } as unknown as Awaited<
    ReturnType<typeof connect>
  >);
  vi.mocked(identity).mockResolvedValue({ id: "a", role: "reviewer" });
  const data = { title: " Test ", description: "Synthetic" };
  expect((await call(JSON.stringify(data))).status).toBe(403);
  expect(
    (await call("{}", origin, "application/json", "ai/extract")).status,
  ).toBe(403);
  vi.mocked(identity).mockResolvedValue({ id: "a", role: "creator" });
  expect(
    (await call(JSON.stringify({ ...data, role: "reviewer" }))).status,
  ).toBe(422);
  expect(rpc).not.toHaveBeenCalled();
  const response = await call(JSON.stringify(data));
  expect(response.status).toBe(201);
  expect(response.headers.get("cache-control")).toContain("no-store");
  expect(rpc).toHaveBeenCalledWith("write_request", {
    op: "create",
    heading: "Test",
    body: "Synthetic",
  });
});
