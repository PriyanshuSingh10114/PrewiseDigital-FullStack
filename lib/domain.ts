import { z } from "zod";
export const states = [
  "draft",
  "submitted",
  "approved",
  "rejected",
  "cancelled",
] as const;
export type Status = (typeof states)[number];
export type Role = "creator" | "reviewer";
export type User = { id: string; role: Role };
export type Item = {
  id: string;
  title: string;
  description: string;
  status: Status;
  created_by: string;
  created_at: string;
  updated_at: string;
  submitted_at: string | null;
  version: number;
};
export type EventRow = {
  id: string;
  request_id: string;
  actor_id: string;
  action: string;
  from_status: Status | null;
  to_status: Status;
  created_at: string;
};
const policy: Record<Role, Partial<Record<Status, Status[]>>> = {
  creator: { draft: ["submitted", "cancelled"], submitted: ["cancelled"] },
  reviewer: { submitted: ["approved", "rejected"] },
};
export function actions(role: Role, current: Status, owner: boolean): Status[] {
  return role === "creator" && !owner ? [] : (policy[role]?.[current] ?? []);
}
const field = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((s) => !s.includes("\0"));
export const draft = z.strictObject({
  title: field(120),
  description: field(5000),
});
const expectedVersion = z.number().int().positive().max(2147483647);
export const edit = draft.extend({ expectedVersion });
export const move = z.strictObject({
  targetStatus: z.enum(states),
  expectedVersion,
});
export const extract = z.strictObject({ text: field(6000) });
const num = (max: number) =>
  z
    .string()
    .regex(/^[1-9]\d*$/)
    .transform(Number)
    .pipe(z.number().int().max(max));
export const filters = z.strictObject({
  status: z.enum(states).optional(),
  q: field(100).optional(),
  page: num(100000).default(1),
  limit: num(50).default(20),
});
export class Fault extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
export function check(user: User, row: Item, version: number, target?: Status) {
  if (user.role === "reviewer" ? !row.submitted_at : row.created_by !== user.id)
    throw new Fault(404, "NOT_FOUND", "Request unavailable");
  if (
    user.role === "creator"
      ? target === "approved" || target === "rejected"
      : !target || target === "cancelled" || target === "submitted"
  )
    throw new Fault(403, "FORBIDDEN", "Action unavailable for this role");
  if (version !== row.version)
    throw new Fault(
      409,
      "CONFLICT",
      "Request changed. Review the latest version.",
    );
  if (
    target
      ? !actions(user.role, row.status, row.created_by === user.id).includes(
          target,
        )
      : row.status !== "draft"
  )
    throw new Fault(
      409,
      "INVALID_TRANSITION",
      "Action unavailable in this state.",
    );
}
