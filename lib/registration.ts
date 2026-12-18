import { z } from "zod";
import { Fault } from "./domain";
import { readProfile, type DB } from "./db";

export const registration = z
  .strictObject({
    email: z.string().trim().max(254).pipe(z.email()),
    password: z.string().min(16, "Use at least 16 characters.").max(128),
    confirmPassword: z.string().max(128),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords must match.",
  });

// Local burst control supplements Supabase Auth limits across deployments.
const attempts = new Map<string, { until: number; count: number }>();
export function limitSignup(key: string, now = Date.now()) {
  const entry = attempts.get(key);
  if (entry && entry.until > now) {
    if (++entry.count > 5)
      throw new Fault(
        429,
        "LIMIT",
        "Too many attempts. Try again in 15 minutes.",
      );
    return;
  }
  if (attempts.size >= 4096) {
    for (const [ip, value] of attempts)
      if (value.until <= now) attempts.delete(ip);
    if (attempts.size >= 4096)
      throw new Fault(429, "LIMIT", "Please try again later.");
  }
  attempts.set(key, { until: now + 900000, count: 1 });
}

export async function register(db: DB, input: unknown, req: Request) {
  const { email, password } = registration.parse(input);
  limitSignup(
    process.env.VERCEL ? req.headers.get("x-real-ip") || "unknown" : "local",
  );
  const ready = await db.rpc("registration_ready", {});
  if (ready.error || ready.data !== true)
    throw new Fault(
      503,
      "SIGNUP_UNAVAILABLE",
      "Registration is temporarily unavailable. Existing accounts can still sign in.",
    );
  const { data, error } = await db.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: process.env.APP_URL + "/login" },
  });
  // Give the same guidance for existing addresses and verification-pending signups.
  if (error) {
    if (error.status === 429)
      throw new Fault(429, "LIMIT", "Email limit reached. Try again later.");
    if (error.code === "user_already_exists" || error.code === "email_exists")
      return { state: "pending" };
    if (error.code === "weak_password")
      throw new Fault(422, "WEAK_PASSWORD", "Choose a stronger password.");
    throw new Fault(
      503,
      "SIGNUP_UNAVAILABLE",
      "Registration could not be completed. Check your email address or try again later.",
    );
  }
  if (!data.session || !data.user) return { state: "pending" };
  await readProfile(db, data.user.id);
  return { state: "authenticated" };
}
