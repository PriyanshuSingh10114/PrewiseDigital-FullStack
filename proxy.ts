import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
export async function proxy(req: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const login = NextResponse.redirect(new URL("/login", req.url));
  login.headers.set("Cache-Control", "private, no-store");
  if (!url || !key) return login;
  const next = NextResponse.next();
  next.headers.set("Cache-Control", "private, no-store");
  const db = createServerClient(url, key, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll(values) {
        for (const { name, value, options } of values)
          for (const response of [login, next])
            response.cookies.set(name, value, {
              ...options,
              httpOnly: true,
              sameSite: "lax",
              secure: process.env.APP_URL?.startsWith("https://"),
            });
      },
    },
  });
  const {
    data: { user },
  } = await db.auth.getUser();
  return user ? next : login;
}
export const config = { matcher: ["/"] };
