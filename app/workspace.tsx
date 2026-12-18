"use client";
import { useEffect, useState } from "react";
import {
  Layers,
  Plus,
  LogOut,
  ArrowRight,
  Sparkles,
  Search,
  ChevronRight,
} from "lucide-react";
import {
  actions,
  states,
  type User,
  type Item,
  type Status,
  type EventRow,
} from "../lib/domain";
async function api(path: string, data?: unknown, method = "POST") {
  const res = await fetch(
    "/api/" + path,
    data
      ? {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      : { cache: "no-store" },
  );
  const result = await res.json();
  if (!res.ok) {
    if (res.status === 401 && path !== "login") location.replace("/login");
    throw Object.assign(new Error(result.error?.message || "Please retry"), {
      status: res.status,
    });
  }
  return result;
}
const date = (s: string) =>
  new Date(s).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
const labels = {
  submitted: "Submit",
  approved: "Approve",
  rejected: "Reject",
  cancelled: "Cancel request",
  draft: "Draft",
};
const brand = (
  <strong className="flex gap-2 items-center text-xl tracking-tight">
    <Layers color="#5444dc" />
    RequestFlow
  </strong>
);
export default function Workspace({ login = false }: { login?: boolean }) {
  const [user, setUser] = useState<User>(),
    [rows, setRows] = useState<Item[]>([]),
    [counts, setCounts] = useState<Record<string, number>>({}),
    [total, setTotal] = useState(0);
  const [row, setRow] = useState<Item>(),
    [events, setEvents] = useState<EventRow[]>([]),
    [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [status, setStatus] = useState(""),
    [page, setPage] = useState(1),
    [q, setQ] = useState("");
  const [title, setTitle] = useState(""),
    [description, setDescription] = useState(""),
    [ai, setAi] = useState(false),
    [text, setText] = useState("");
  const creator = user?.role === "creator";
  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please retry");
    } finally {
      setBusy(false);
    }
  }
  async function load(filter = status, n = page, term = q) {
    const params = new URLSearchParams({ page: String(n), limit: "10" });
    if (filter) params.set("status", filter);
    if (term.trim()) params.set("q", term.trim());
    const [list, stats] = await Promise.all([
      api("requests?" + params),
      api("stats"),
    ]);
    setRows(list.data);
    setTotal(list.pagination.total);
    setCounts(stats.data);
    setStatus(filter);
    setPage(n);
    setQ(term);
  }
  useEffect(() => {
    if (login) return;
    const restore = (e: PageTransitionEvent) => {
      if (e.persisted) location.reload();
    };
    window.addEventListener("pageshow", restore);
    void Promise.resolve().then(() =>
      run(async () => {
        const { data } = await api("session");
        setUser(data);
        await load(data.role === "reviewer" ? "submitted" : "", 1, "");
      }),
    );
    return () => window.removeEventListener("pageshow", restore);
    // Initial session determines the queue once per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [login]);
  async function detail(id: string) {
    const path = "requests/" + id;
    const item = await api(path);
    setRow(item.data);
    setEditing(false);
    setEvents([]);
    setEvents((await api(path + "/history")).data);
  }
  function form(item?: Item) {
    setRow(item);
    setTitle(item?.title || "");
    setDescription(item?.description || "");
    setAi(false);
    setText("");
    setEditing(true);
    setError("");
  }
  async function save(targetStatus?: Status) {
    if (
      targetStatus &&
      !confirm(labels[targetStatus] + "? This action cannot be undone.")
    )
      return;
    await run(async () => {
      const path = "requests/" + row?.id;
      try {
        const { data } = targetStatus
          ? await api(path + "/transition", {
              targetStatus,
              expectedVersion: row?.version,
            })
          : row
            ? await api(
                path,
                { title, description, expectedVersion: row.version },
                "PATCH",
              )
            : await api("requests", { title, description });
        setRow(data);
        setEditing(false);
        setEvents([]);
        await detail(data.id);
      } catch (e) {
        if (e instanceof Error && "status" in e && e.status === 409 && row) {
          await detail(row.id);
          await load();
        }
        throw e;
      }
      await load(status, 1);
    });
  }
  const warning = error && (
    <div role="alert" className="my-4 text-red-800">
      {error} <button onClick={() => location.reload()}>Reload</button>
    </div>
  );
  if (login)
    return (
      <main className="grid place-items-center min-h-screen p-5">
        <form
          className="panel w-full max-w-md"
          onSubmit={(e) => {
            e.preventDefault();
            const values = Object.fromEntries(new FormData(e.currentTarget));
            run(async () => {
              await api("login", values);
              location.replace("/");
            });
          }}
        >
          {brand}
          <h1 className="mt-8">Sign in</h1>
          <p>Use the evaluation credentials shared privately.</p>
          <label>
            Email
            <input type="email" name="email" required autoComplete="email" />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              required
              autoComplete="current-password"
            />
          </label>
          {warning}
          <button disabled={busy} className="primary w-full mt-6">
            {busy ? "Signing in…" : "Sign in"}
            <ArrowRight size={17} />
          </button>
        </form>
      </main>
    );
  return (
    <>
      <header>
        <nav>
          {brand}
          <span className="grow" />
          <b className="capitalize">{user?.role}</b>
          <button
            disabled={busy}
            onClick={() =>
              run(async () => {
                await api("logout", {});
                location.replace("/login");
              })
            }
          >
            <LogOut size={16} />
            Sign out
          </button>
        </nav>
      </header>
      <main className="max-w-6xl mx-auto px-4 py-9">
        {warning}
        {busy && <p role="status">Working…</p>}
        {user && (
          <fieldset disabled={busy}>
            {row || editing ? (
              <>
                <button
                  onClick={() => {
                    setRow(undefined);
                    setEditing(false);
                    run(() => load());
                  }}
                >
                  ← Dashboard
                </button>
                <section className="panel mt-5 max-w-3xl mx-auto">
                  {editing ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        save();
                      }}
                    >
                      <h1>{row ? "Edit draft" : "New request"}</h1>
                      <button type="button" onClick={() => setAi(!ai)}>
                        <Sparkles size={16} />
                        {ai ? "Manual entry" : "Extract from text"}
                      </button>
                      {ai && (
                        <div className="bg-indigo-50 p-4 mt-4 rounded-xl">
                          <label>
                            Request notes (sent to OpenAI)
                            <textarea
                              maxLength={6000}
                              value={text}
                              onChange={(e) => setText(e.target.value)}
                            />
                          </label>
                          <button
                            type="button"
                            disabled={!text.trim()}
                            onClick={() =>
                              run(async () => {
                                const { data } = await api("ai/extract", {
                                  text,
                                });
                                setTitle(data.title);
                                setDescription(data.description);
                                setAi(false);
                              })
                            }
                          >
                            Extract and replace fields
                          </button>
                        </div>
                      )}
                      <label>
                        Title
                        <input
                          required
                          maxLength={120}
                          value={title}
                          onChange={(e) => setTitle(e.target.value)}
                        />
                      </label>
                      <label>
                        Description
                        <textarea
                          required
                          rows={7}
                          maxLength={5000}
                          value={description}
                          onChange={(e) => setDescription(e.target.value)}
                        />
                      </label>
                      <p>
                        Check both fields before saving. Submission is a
                        separate step.
                      </p>
                      <button
                        className="primary mt-5"
                        disabled={!title.trim() || !description.trim()}
                      >
                        Save draft
                      </button>
                    </form>
                  ) : (
                    row && (
                      <>
                        <span className={row.status}>{row.status}</span>
                        <h1 className="mt-4">{row.title}</h1>
                        <p>
                          Created {date(row.created_at)} · Version {row.version}
                        </p>
                        <p className="my-6 whitespace-pre-wrap text-slate-900">
                          {row.description}
                        </p>
                        <div className="flex gap-3 flex-wrap">
                          {creator && row.status === "draft" && (
                            <button onClick={() => form(row)}>Edit</button>
                          )}
                          {actions(
                            user.role,
                            row.status,
                            row.created_by === user.id,
                          ).map((s) => (
                            <button
                              className={
                                s === "submitted" || s === "approved"
                                  ? "primary"
                                  : ""
                              }
                              key={s}
                              onClick={() => save(s)}
                            >
                              {labels[s]}
                            </button>
                          ))}
                        </div>
                        <h2>Activity · latest 100</h2>
                        {events.map((e) => (
                          <div
                            className="border-t border-slate-100 py-3"
                            key={e.id}
                          >
                            <b className="capitalize">
                              {e.action === "edit" ? "Edited" : e.to_status}
                            </b>{" "}
                            ·{" "}
                            {e.actor_id === user.id
                              ? "You"
                              : e.actor_id === row.created_by
                                ? "Creator"
                                : "Reviewer"}
                            <p>{date(e.created_at)}</p>
                          </div>
                        ))}
                      </>
                    )
                  )}
                </section>
              </>
            ) : (
              <>
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h1>{creator ? "My requests" : "Review queue"}</h1>
                    <p>
                      {creator
                        ? "Track your requests from draft to decision."
                        : "Review submissions and revisit past decisions."}
                    </p>
                  </div>
                  {creator && (
                    <button className="primary" onClick={() => form()}>
                      <Plus size={18} />
                      New request
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-3 sm:grid-flow-col sm:auto-cols-fr sm:grid-cols-none gap-2 my-7">
                  {["", ...states.filter((s) => creator || s !== "draft")].map(
                    (s) => (
                      <button
                        key={s}
                        className="metric"
                        aria-pressed={status === s}
                        onClick={() => run(() => load(s, 1))}
                      >
                        {s || "Total"}
                        <strong>
                          {s
                            ? counts[s]
                            : Object.values(counts).reduce((a, b) => a + b, 0)}
                        </strong>
                      </button>
                    ),
                  )}
                </div>
                <section className="panel">
                  <form
                    className="flex gap-2 mb-5"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const term = String(
                        new FormData(e.currentTarget).get("q"),
                      );
                      run(() => load(status, 1, term));
                    }}
                  >
                    <input
                      name="q"
                      defaultValue={q}
                      aria-label="Search titles"
                      maxLength={100}
                      placeholder="Search titles…"
                    />
                    <button>
                      <Search size={16} />
                      Search
                    </button>
                  </form>
                  {rows.map((r) => (
                    <button
                      className="entry"
                      key={r.id}
                      onClick={() => run(() => detail(r.id))}
                    >
                      <strong>{r.title}</strong>
                      <span className={r.status}>{r.status}</span>
                      <small>{date(r.updated_at)}</small>
                      <ChevronRight size={16} />
                    </button>
                  ))}
                  {!rows.length && !busy && (
                    <p className="text-center py-10">
                      No matching requests. Try another status or search.
                    </p>
                  )}
                  <div className="flex items-center gap-2 mt-4">
                    <p className="grow">
                      {total} results · Page {page}
                    </p>
                    <button
                      disabled={page === 1}
                      onClick={() => run(() => load(status, page - 1))}
                    >
                      Previous
                    </button>
                    <button
                      disabled={page * 10 >= total}
                      onClick={() => run(() => load(status, page + 1))}
                    >
                      Next
                    </button>
                  </div>
                </section>
              </>
            )}
          </fieldset>
        )}
      </main>
    </>
  );
}
