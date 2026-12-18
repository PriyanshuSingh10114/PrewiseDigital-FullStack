import { z } from "zod";
import { register } from "../../../lib/registration";
import { connect, identity, readProfile, unwrap } from "../../../lib/db";
import { Fault, extract } from "../../../lib/domain";
import { dashboard, requests, stats } from "../../../lib/service";
import { suggest } from "../../../lib/ai";
const reply = (value: unknown, status = 200) =>
  Response.json(value, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
async function read(req: Request) {
  if (req.headers.get("origin") !== process.env.APP_URL || !process.env.APP_URL)
    throw new Fault(403, "ORIGIN", "Invalid origin");
  if (
    req.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !==
    "application/json"
  )
    throw new Fault(400, "FORMAT", "Send application/json");
  const reader = req.body?.getReader();
  let size = 0,
    body = "";
  const decoder = new TextDecoder();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 40000) {
      await reader.cancel();
      throw new Fault(413, "SIZE", "Payload too large");
    }
    body += decoder.decode(value, { stream: true });
  }
  try {
    return JSON.parse(body + decoder.decode());
  } catch {
    throw new Fault(400, "JSON", "Malformed JSON");
  }
}
async function handle(
  req: Request,
  { params }: { params: Promise<{ path: string[] }> },
) {
  try {
    const { path } = await params,
      key = path.join("/"),
      method = req.method,
      post = method === "POST";
    if (key === "health" && method === "GET")
      return reply({ data: { ok: true } });
    const input = method === "GET" ? undefined : await read(req);
    const db = await connect();
    if (key === "register" && post) {
      const data = await register(db, input, req);
      return reply({ data }, data.state === "pending" ? 202 : 201);
    }
    if (key === "login" && post) {
      const credentials = z
        .strictObject({
          email: z.email(),
          password: z.string().min(1).max(512),
        })
        .parse(input);
      const { error, data } = await db.auth.signInWithPassword(credentials);
      if (error)
        throw new Fault(
          error.status === 429 ? 429 : 401,
          "LOGIN",
          error.status === 429
            ? "Too many sign-in attempts. Try again later."
            : error.code === "email_not_confirmed"
              ? "Confirm your email before signing in."
              : "Email or password is incorrect. Please try again.",
        );
      // This identity came directly from the Auth server in this request.
      return reply({ data: await readProfile(db, data.user.id) });
    }
    if (key === "logout" && post) {
      const { error } = await db.auth.signOut({ scope: "local" });
      if (error) throw Error();
      return reply({ data: true });
    }
    const user = await identity(db);
    if (key === "dashboard" && method === "GET")
      return reply(await dashboard(db, user));
    if (key === "session" && method === "GET") return reply({ data: user });
    if (key === "stats" && method === "GET")
      return reply({ data: await stats(db) });
    if (key === "ai/extract" && post) {
      if (user.role !== "creator")
        throw new Fault(403, "FORBIDDEN", "Only creators can extract");
      return reply({
        data: await suggest(
          extract.parse(input).text,
          async () => unwrap(await db.rpc("take_credit", {})),
          req.signal,
        ),
      });
    }
    if (path[0] === "requests" && path.length <= 3)
      return reply(
        await requests(
          db,
          user,
          method,
          path.slice(1),
          new URL(req.url).searchParams,
          input,
        ),
        post && path.length === 1 ? 201 : 200,
      );
    throw new Fault(404, "NOT_FOUND", "Unknown endpoint");
  } catch (e) {
    if (e instanceof z.ZodError)
      return reply(
        {
          error: {
            code: "VALIDATION",
            message: "Check the supplied fields",
            details: e.issues.map(({ path, message }) => ({ path, message })),
          },
        },
        422,
      );
    const { status, code, message } =
      e instanceof Fault
        ? e
        : new Fault(500, "INTERNAL", "Operation failed. Please retry.");
    return reply({ error: { code, message } }, status);
  }
}
export { handle as GET, handle as POST, handle as PATCH };
