"use client";
import { useEffect, useState, useRef } from "react";
import {
  Layers,
  ArrowLeft,
  FilePenLine,
  FileText,
  ChevronDown,
  Save,
  LoaderCircle,
  X,
  CircleCheck,
  CircleX,
  Ban,
  Send,
  UserRound,
  ShieldCheck,
  AlertCircle,
  Pencil,
  History,
  Inbox,
  SearchX,
  ClipboardCheck,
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
const icons = {
  draft: FilePenLine,
  submitted: Send,
  approved: CircleCheck,
  rejected: CircleX,
  cancelled: Ban,
};
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
function Badge({ status }: { status: Status }) {
  const Icon = icons[status];
  return (
    <span className={"badge " + status}>
      <Icon />
      {capitalize(status)}
    </span>
  );
}
const brand = (
  <strong className="brand">
    <span>
      <Layers />
    </span>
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
  const [success, setSuccess] = useState("");
  const creator = user?.role === "creator";
  const inFlight = useRef(false);
  async function run(work: () => Promise<void>) {
    if (inFlight.current) return;
    inFlight.current = true;
    setSuccess("");
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please retry");
    } finally {
      inFlight.current = false;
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
    const [item, history] = await Promise.all([
      api(path),
      api(path + "/history"),
    ]);
    setRow(item.data);
    setEditing(false);
    setEvents(history.data);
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
        setPage(1);
        setSuccess(
          targetStatus ? "Request " + targetStatus + "." : "Draft saved.",
        );
        try {
          setEvents((await api("requests/" + data.id + "/history")).data);
        } catch {
          throw new Error(
            "Saved successfully. Reopen this request to refresh its history.",
          );
        }
      } catch (e) {
        if (e instanceof Error && "status" in e && e.status === 409 && row) {
          await detail(row.id);
        }
        throw e;
      }
    });
  }
  const [pending, setPending] = useState<Status>();
  const [search, setSearch] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (pending) dialog.current?.showModal();
  }, [pending]);
  useEffect(() => {
    if (!login) heading.current?.focus();
  }, [editing, row?.id, login]);
  const warning = error && (
    <div className="notice failure" role="alert">
      <AlertCircle />
      {error}
      <button
        type="button"
        onClick={() => setError("")}
        aria-label="Dismiss error"
      >
        <X />
      </button>
    </div>
  );
  if (login)
    return (
      <main className="login">
        <form
          className="panel"
          onSubmit={(e) => {
            e.preventDefault();
            const data = Object.fromEntries(new FormData(e.currentTarget));
            run(async () => {
              await api("login", data);
              location.replace("/");
            });
          }}
        >
          {brand}
          <h1>Sign in</h1>
          <p>Use your assigned workspace credentials.</p>
          <label>
            Email
            <input type="email" name="email" required autoComplete="email" />
          </label>
          <label>
            Password
            <input
              type="password"
              name="password"
              required
              autoComplete="current-password"
            />
          </label>
          {warning}
          <button disabled={busy} className="primary">
            {busy ? "Signing in…" : "Sign in"}
            <ArrowRight />
          </button>
        </form>
      </main>
    );
  const all = Object.values(counts).reduce((sum, n) => sum + n, 0);
  const filtered = !!q || !!status;
  const reset = () => {
    setSearch("");
    run(() => load("", 1, ""));
  };
  const create = (caption = "New request") => (
    <button
      className="primary"
      onClick={() => {
        form();
        setSuccess("");
      }}
    >
      <Plus />
      {caption}
    </button>
  );
  const back = () => {
    setRow(undefined);
    setEditing(false);
    setSearch(q);
    run(() => load());
  };
  const reviewQueue = !creator && status === "submitted";
  return (
    <>
      <header>
        <nav>
          {brand}
          <div className="account">
            {user && (
              <span className="role">
                {creator ? <UserRound /> : <ShieldCheck />}
                {user.role}
              </span>
            )}
            <button
              disabled={busy}
              aria-label="Sign out"
              title="Sign out"
              onClick={() =>
                run(async () => {
                  await api("logout", {});
                  location.replace("/login");
                })
              }
            >
              <LogOut />
              <span>Sign out</span>
            </button>
          </div>
        </nav>
      </header>
      <main className="shell">
        {busy && (
          <div className="progress" role="status">
            <LoaderCircle className="spin" />{" "}
            {ai && editing ? "Working…" : "Updating workspace…"}
          </div>
        )}
        {warning}
        {success && !error && (
          <div className="notice done" role="status">
            <CircleCheck />
            {success}
            <button
              aria-label="Dismiss confirmation"
              onClick={() => setSuccess("")}
            >
              <X />
            </button>
          </div>
        )}
        {!user && error && (
          <button onClick={() => location.reload()}>Retry</button>
        )}
        {user && (
          <fieldset disabled={busy} aria-busy={busy}>
            {row || editing ? (
              <>
                <button
                  className="back"
                  aria-label="← Dashboard"
                  onClick={back}
                >
                  <ArrowLeft />
                  Dashboard
                </button>
                {editing ? (
                  <form
                    className="panel editor"
                    onSubmit={(e) => {
                      e.preventDefault();
                      save();
                    }}
                  >
                    <div className="intro">
                      <span className="tile">
                        <FilePenLine />
                      </span>
                      <div>
                        <h1 ref={heading} tabIndex={-1}>
                          {row ? "Edit draft" : "New request"}
                        </h1>
                        <p>Save a private draft, then submit it when ready.</p>
                      </div>
                    </div>
                    <div className="assistant">
                      <button
                        type="button"
                        aria-expanded={ai}
                        onClick={() => setAi(!ai)}
                      >
                        <Sparkles />
                        Extract from text
                        <ChevronDown className={ai ? "flip" : ""} />
                      </button>
                      {ai && (
                        <div className="notes">
                          <label>
                            Request notes
                            <textarea
                              maxLength={6000}
                              rows={4}
                              value={text}
                              placeholder="Paste your notes here…"
                              onChange={(e) => setText(e.target.value)}
                            />
                          </label>
                          <p>
                            These notes go to OpenAI. Extraction replaces the
                            fields below. Review both before saving.
                          </p>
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
                                setSuccess(
                                  "Fields filled. Review before saving.",
                                );
                              })
                            }
                          >
                            <Sparkles />
                            {busy
                              ? "Extracting…"
                              : "Extract and replace fields"}
                          </button>
                        </div>
                      )}
                    </div>
                    <label htmlFor="title">Title</label>
                    <input
                      id="title"
                      placeholder="What do you need?"
                      required
                      maxLength={120}
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                    />
                    <label htmlFor="description">Description</label>
                    <textarea
                      id="description"
                      placeholder="Explain the request, why it matters and any timing constraints."
                      required
                      rows={7}
                      maxLength={5000}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                    />
                    <small className="limit">
                      {description.length} / 5,000
                    </small>
                    <footer>
                      <button
                        type="button"
                        onClick={() => (row ? setEditing(false) : back())}
                      >
                        Cancel
                      </button>
                      <button
                        className="primary"
                        disabled={!title.trim() || !description.trim()}
                      >
                        <Save />
                        Save draft
                      </button>
                    </footer>
                  </form>
                ) : (
                  row && (
                    <div className="split">
                      <article className="panel detail">
                        <Badge status={row.status} />
                        <h1 tabIndex={-1} ref={heading}>
                          {row.title}
                        </h1>
                        <p>
                          Created {date(row.created_at)} · Version {row.version}
                        </p>
                        <h2>Description</h2>
                        <div className="bodycopy">{row.description}</div>
                        {(row.status === "draft" ||
                          row.status === "submitted") && (
                          <footer>
                            {creator && row.status === "draft" && (
                              <button
                                onClick={() => {
                                  form(row);
                                  setSuccess("");
                                }}
                              >
                                <Pencil />
                                Edit
                              </button>
                            )}
                            {actions(
                              user.role,
                              row.status,
                              row.created_by === user.id,
                            ).map((s) => (
                              <button
                                key={s}
                                className={
                                  s === "approved" || s === "submitted"
                                    ? "primary"
                                    : "danger"
                                }
                                onClick={() => setPending(s)}
                              >
                                {labels[s]}
                              </button>
                            ))}
                          </footer>
                        )}
                      </article>
                      <aside className="panel history">
                        <h2>
                          <History />
                          Activity history
                        </h2>
                        {busy && !events.length && (
                          <p role="status">Loading activity…</p>
                        )}
                        <ol>
                          {events.map((e) => {
                            const Icon = icons[e.to_status];
                            return (
                              <li key={e.id} className={e.to_status}>
                                <span className="tile">
                                  <Icon />
                                </span>
                                <div>
                                  <strong>
                                    {e.action === "edit"
                                      ? "Draft edited"
                                      : e.action === "create"
                                        ? "Draft created"
                                        : capitalize(e.to_status)}
                                  </strong>
                                  <p>
                                    {e.actor_id === user.id
                                      ? "You"
                                      : e.actor_id === row.created_by
                                        ? "Creator"
                                        : "Reviewer"}
                                  </p>
                                  <time dateTime={e.created_at}>
                                    {date(e.created_at)}
                                  </time>
                                </div>
                              </li>
                            );
                          })}
                        </ol>
                        {events.length === 100 && (
                          <p>Showing the latest 100 events.</p>
                        )}
                      </aside>
                    </div>
                  )
                )}
              </>
            ) : (
              <>
                <section className="hero">
                  <div>
                    <h1 tabIndex={-1} ref={heading}>
                      {creator ? "My requests" : "Review queue"}
                    </h1>
                    <p>
                      {creator
                        ? "Create requests and track their progress."
                        : "Review submitted requests and revisit past decisions."}
                    </p>
                  </div>
                  {creator && create()}
                </section>
                <section
                  className={"metrics " + (creator ? "" : "review")}
                  aria-label="Filter by status"
                >
                  {(
                    ["", ...states.filter((s) => creator || s !== "draft")] as (
                      Status | ""
                    )[]
                  ).map((s) => {
                    const Icon = s ? icons[s] : Layers;
                    return (
                      <button
                        key={s}
                        aria-pressed={status === s}
                        className={"metric " + (s || "overall")}
                        onClick={() => run(() => load(s, 1))}
                      >
                        <span className="tile">
                          <Icon />
                        </span>
                        <span>{s ? capitalize(s) : "Total"}</span>
                        <strong>
                          {Object.keys(counts).length
                            ? s
                              ? counts[s]
                              : all
                            : "–"}
                        </strong>
                      </button>
                    );
                  })}
                </section>
                <section className="panel records">
                  <div className="toolbar">
                    <h2>
                      {reviewQueue
                        ? "Awaiting review"
                        : status
                          ? capitalize(status) + " requests"
                          : creator
                            ? "All requests"
                            : "All submissions"}
                    </h2>
                    <form
                      role="search"
                      onSubmit={(e) => {
                        e.preventDefault();
                        run(() => load(status, 1, search.trim()));
                      }}
                    >
                      <div className="query">
                        <Search />
                        <input
                          type="search"
                          aria-label="Search titles"
                          placeholder="Search by title"
                          maxLength={100}
                          value={search}
                          onChange={(e) => setSearch(e.target.value)}
                        />
                      </div>
                      <button>Search</button>
                    </form>
                  </div>
                  {q && (
                    <button
                      className="chip"
                      onClick={() => {
                        setSearch("");
                        run(() => load(status, 1, ""));
                      }}
                    >
                      Clear “{q}”<X />
                    </button>
                  )}
                  {rows.length ? (
                    <table>
                      <thead>
                        <tr>
                          <th>Request</th>
                          <th>Status</th>
                          <th>Last updated</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((r) => (
                          <tr key={r.id}>
                            <td>
                              <button
                                className="rowlink"
                                onClick={() => run(() => detail(r.id))}
                              >
                                <FileText />
                                {r.title}
                              </button>
                            </td>
                            <td>
                              <Badge status={r.status} />
                            </td>
                            <td>
                              <time dateTime={r.updated_at}>
                                {date(r.updated_at)}
                              </time>
                            </td>
                            <td>
                              {!creator && r.status === "submitted"
                                ? "Review"
                                : creator && r.status === "draft"
                                  ? "Open draft"
                                  : "View"}
                              <ChevronRight />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    !busy &&
                    !error && (
                      <div className="empty">
                        <span className="emptyicon">
                          {q ? (
                            <SearchX />
                          ) : reviewQueue ? (
                            <ClipboardCheck />
                          ) : (
                            <Inbox />
                          )}
                        </span>
                        <h3>
                          {q
                            ? "No matching requests"
                            : reviewQueue
                              ? "No requests awaiting review"
                              : status
                                ? "No " + status + " requests"
                                : creator
                                  ? "No requests yet"
                                  : "No submissions yet"}
                        </h3>
                        <p>
                          {q
                            ? "Try a different title or clear the filters."
                            : reviewQueue
                              ? "New submissions will appear here for your decision."
                              : status
                                ? "Choose another status to see more requests."
                                : creator
                                  ? "Create your first draft to start tracking a request."
                                  : "Requests will appear here once creators submit them."}
                        </p>
                        {filtered && (all > 0 || q) ? (
                          <button onClick={reset}>Clear filters</button>
                        ) : (
                          creator && create("Create request")
                        )}
                      </div>
                    )
                  )}
                  {total > 10 && (
                    <footer>
                      <p>
                        {(page - 1) * 10 + 1}–{Math.min(page * 10, total)} of{" "}
                        {total}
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
                    </footer>
                  )}
                </section>
              </>
            )}
          </fieldset>
        )}
        <dialog
          ref={dialog}
          aria-labelledby="confirm-title"
          aria-describedby="confirm-message"
          onClose={() => setPending(undefined)}
        >
          {pending && (
            <>
              <h2 id="confirm-title">
                {labels[pending]}
                {pending === "cancelled" ? "" : " request"}?
              </h2>
              <p id="confirm-message">
                “{row?.title}”{" "}
                {pending === "submitted"
                  ? "will become visible to reviewers. You won’t be able to edit it."
                  : "will be marked " + pending + ". This decision is final."}
              </p>
              <footer>
                <button autoFocus onClick={() => dialog.current?.close()}>
                  Go back
                </button>
                <button
                  className={
                    pending === "cancelled" || pending === "rejected"
                      ? "destructive"
                      : "primary"
                  }
                  onClick={() => {
                    dialog.current?.close();
                    save(pending);
                  }}
                >
                  Confirm {labels[pending].toLowerCase()}
                </button>
              </footer>
            </>
          )}
        </dialog>
      </main>
    </>
  );
}
