import { createClient } from "@supabase/supabase-js";
const env = process.env;
const admin = createClient(
  env.NEXT_PUBLIC_SUPABASE_URL,
  env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } },
).auth.admin;
const db = createClient(
  env.NEXT_PUBLIC_SUPABASE_URL,
  env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } },
);
for (const prefix of ["CREATOR", "SECOND", "REVIEWER"]) {
  const email = env[prefix + "_EMAIL"]?.trim().toLowerCase(),
    password = env[prefix + "_PASSWORD"],
    role = prefix === "REVIEWER" ? "reviewer" : "creator";
  if (!email || !password || password.length < 16)
    throw Error("Check " + prefix + " credentials (16+ characters)");
  const { data, error } = await admin.listUsers({ perPage: 1000 });
  if (error) throw Error("Cannot list users");
  let user = data.users.find((u) => u.email === email);
  if (!user) {
    const result = await admin.createUser({
      email,
      password,
      email_confirm: true,
      app_metadata: { requestflow_seed: prefix },
    });
    if (result.error) throw Error("Cannot provision " + prefix);
    user = result.data.user;
  }
  if (user.app_metadata.requestflow_seed !== prefix)
    throw Error("Refusing to reuse unrelated account");
  const result = await db
    .from("profiles")
    .upsert({ id: user.id, role }, { ignoreDuplicates: true });
  if (result.error) throw Error("Cannot provision profile");
  console.log(prefix + " provisioned");
}
