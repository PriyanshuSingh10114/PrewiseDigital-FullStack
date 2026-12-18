"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import {
  ArrowRight,
  Eye,
  EyeOff,
  FilePenLine,
  ShieldCheck,
  LockKeyhole,
  Layers,
  MailCheck,
  LoaderCircle,
} from "lucide-react";

function PasswordField({
  confirm = false,
  registering = false,
}: {
  confirm?: boolean;
  registering?: boolean;
}) {
  const [visible, show] = useState(false);
  const name = confirm ? "confirmPassword" : "password";
  return (
    <>
      <label htmlFor={name}>{confirm ? "Confirm password" : "Password"}</label>
      <div className="password-field">
        <input
          id={name}
          name={name}
          required
          minLength={registering ? 16 : 1}
          maxLength={registering ? 128 : 512}
          type={visible ? "text" : "password"}
          autoComplete={registering ? "new-password" : "current-password"}
          aria-describedby={
            registering && !confirm ? "password-help" : undefined
          }
        />
        <button
          type="button"
          aria-label={
            (visible ? "Hide" : "Show") +
            (confirm ? " confirmation" : "") +
            " password"
          }
          aria-controls={name}
          onClick={() => show(!visible)}
        >
          {visible ? <EyeOff /> : <Eye />}
        </button>
      </div>
      {registering && !confirm && (
        <small id="password-help">Use 16 to 128 characters.</small>
      )}
    </>
  );
}
const roles = [
  {
    name: "Creator",
    Icon: FilePenLine,
    text: "Create and edit drafts, submit them for review and cancel eligible requests.",
  },
  {
    name: "Reviewer",
    Icon: ShieldCheck,
    text: "Review submissions, approve or reject requests and inspect their history.",
  },
  {
    name: "Second Creator",
    Icon: LockKeyhole,
    text: "Check that one Creator cannot see or change another Creator’s requests.",
  },
];
export default function Access({
  registering = false,
}: {
  registering?: boolean;
}) {
  const router = useRouter();
  const lock = useRef(false);
  const [error, fail] = useState("");
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (lock.current) return;
    const fields = Object.fromEntries(new FormData(e.currentTarget));
    if (registering && fields.password !== fields.confirmPassword) {
      fail("Passwords must match.");
      e.currentTarget
        .querySelector<HTMLInputElement>("#confirmPassword")
        ?.focus();
      return;
    }
    lock.current = true;
    setBusy(true);
    fail("");
    try {
      const res = await fetch(registering ? "/api/register" : "/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(fields),
      });
      const result = await res.json();
      if (!res.ok) {
        fail(result.error?.message || "Please check your details.");
        return;
      }
      if (result.data.state === "pending") {
        setPending(true);
        return;
      }
      if (typeof BroadcastChannel !== "undefined") {
        const channel = new BroadcastChannel("requestflow-auth");
        channel.postMessage("changed");
        channel.close();
      }
      router.replace("/");
    } catch {
      fail("Unable to connect. Check your connection and try again.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <main className="login">
      <div className="access panel">
        <section>
          <Link href="/" className="home" prefetch={false}>
            <strong className="brand">
              <span>
                <Layers />
              </span>
              RequestFlow
            </strong>
          </Link>
          {pending ? (
            <div role="status">
              <MailCheck />
              <h1>Check your inbox</h1>
              <p>
                If this address is eligible, use the confirmation link in your
                email, then sign in. Already registered? Use your existing
                password.
              </p>
            </div>
          ) : (
            <>
              <h1>{registering ? "Create a Creator account" : "Sign in"}</h1>
              <p>
                {registering
                  ? "New accounts can create requests. Reviewer access is assigned by an administrator."
                  : "Access your request workspace."}
              </p>
              <form onSubmit={submit} aria-busy={busy}>
                <label htmlFor="email">Email</label>
                <input
                  id="email"
                  type="email"
                  name="email"
                  autoComplete="email"
                  required
                  maxLength={254}
                />
                <PasswordField registering={registering} />
                {registering && <PasswordField registering confirm />}
                {error && (
                  <div className="notice failure" role="alert">
                    {error}
                  </div>
                )}
                <button className="primary" disabled={busy}>
                  {busy ? (
                    <>
                      <LoaderCircle className="spin" />
                      {registering ? "Creating account…" : "Signing in…"}
                    </>
                  ) : (
                    <>
                      {registering ? "Create account" : "Sign in"}
                      <ArrowRight />
                    </>
                  )}
                </button>
              </form>
            </>
          )}
          <p className="switch">
            {registering ? "Already have an account?" : "New to RequestFlow?"}{" "}
            <Link href={registering ? "/login" : "/register"}>
              {registering ? "Sign in" : "Create account"}
            </Link>
          </p>
        </section>
        <aside>
          <h2>Evaluation access</h2>
          <p>
            Sign-in credentials are shared privately with the assessment team.
          </p>
          {roles.map(({ Icon, name, text }) => (
            <div className="capability" key={name}>
              <span className="tile">
                <Icon />
              </span>
              <div>
                <h3>{name}</h3>
                <p>{text}</p>
              </div>
            </div>
          ))}
        </aside>
      </div>
    </main>
  );
}
