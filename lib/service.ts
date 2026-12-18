import { z } from "zod";
import {
  check,
  draft,
  edit,
  move,
  filters,
  Fault,
  states,
  type User,
  type Item,
} from "./domain";
import { unwrap, type DB } from "./db";
export async function requests(
  db: DB,
  user: User,
  method: string,
  path: string[],
  params: URLSearchParams,
  input: unknown,
) {
  const [id, extra] = path;
  const get = method === "GET";
  if (!id && get) {
    const { status, q, page, limit } = filters.parse(
      Object.fromEntries(params),
    );
    let query = db.from("requests").select("*", { count: "exact" });
    if (status) query = query.eq("status", status);
    if (q)
      query = query.ilike("title", "%" + q.replace(/[\\%_*]/g, "\\$&") + "%");
    const result = await query
      .order("updated_at", { ascending: false })
      .order("id")
      .range((page - 1) * limit, page * limit - 1);
    return {
      data: unwrap(result),
      pagination: { page, limit, total: result.count },
    };
  }
  if (!id && method === "POST") {
    if (user.role !== "creator")
      throw new Fault(403, "FORBIDDEN", "Only creators can draft requests");
    const { title, description } = draft.parse(input);
    return {
      data: unwrap(
        await db.rpc("write_request", {
          op: "create",
          heading: title,
          body: description,
        }),
      ),
    };
  }
  if (id) {
    z.uuid().parse(id);
    const row = unwrap<Item>(
      await db.from("requests").select("*").eq("id", id).maybeSingle(),
    );
    if (get && !extra) return { data: row };
    if (get && extra === "history")
      return {
        data: unwrap(
          await db
            .from("request_history")
            .select("*")
            .eq("request_id", id)
            .order("created_at", { ascending: false })
            .order("id")
            .limit(100),
        ).reverse(),
      };
    if (method === "PATCH" && !extra) {
      const { title, description, expectedVersion } = edit.parse(input);
      check(user, row, expectedVersion);
      return {
        data: unwrap(
          await db.rpc("write_request", {
            op: "edit",
            rid: id,
            expected: expectedVersion,
            heading: title,
            body: description,
          }),
        ),
      };
    }
    if (method === "POST" && extra === "transition") {
      const { targetStatus, expectedVersion } = move.parse(input);
      check(user, row, expectedVersion, targetStatus);
      return {
        data: unwrap(
          await db.rpc("write_request", {
            op: "transition",
            rid: id,
            expected: expectedVersion,
            target: targetStatus,
          }),
        ),
      };
    }
  }
  throw new Fault(405, "METHOD", "Unsupported method");
}
export async function stats(db: DB) {
  return Object.fromEntries(
    await Promise.all(
      states.map(async (status) => {
        const result = await db
          .from("requests")
          .select("id", { count: "exact", head: true })
          .eq("status", status);
        if (result.error) throw Error();
        return [status, result.count];
      }),
    ),
  );
}
