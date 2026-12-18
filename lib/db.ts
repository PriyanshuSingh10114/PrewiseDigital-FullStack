import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { Fault, type Item, type User, type EventRow } from "./domain";
type Table<T> = { Row: T; Insert: never; Update: never; Relationships: [] };
type Database = {
  public: {
    Tables: {
      profiles: Table<User & { created_at: string }>;
      requests: Table<Item>;
      request_history: Omit<Table<EventRow>, "Relationships"> & {
        Relationships: [
          {
            foreignKeyName: "request_history_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "requests";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: Record<never, never>;
    Functions: {
      registration_ready: { Args: Record<never, never>; Returns: boolean };
      write_request: {
        Args: {
          op: string;
          rid?: string;
          expected?: number;
          heading?: string;
          body?: string;
          target?: string;
        };
        Returns: Item;
      };
      take_credit: { Args: Record<never, never>; Returns: boolean };
    };
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
};
export async function connect() {
  const jar = await cookies(),
    url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key)
    throw new Fault(503, "CONFIG", "Supabase is not configured.");
  return createServerClient<Database>(url, key, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll(values) {
        for (const { name, value, options } of values)
          jar.set(name, value, {
            ...options,
            httpOnly: true,
            sameSite: "lax",
            secure: process.env.APP_URL?.startsWith("https://"),
          });
      },
    },
  });
}
export type DB = Awaited<ReturnType<typeof connect>>;
export function unwrap<T>({
  data,
  error,
}: {
  data: T | null;
  error: { code?: string } | null;
}): T {
  if (error) {
    switch (error.code) {
      case "PT403":
        throw new Fault(403, "FORBIDDEN", "Permission denied");
      case "PT404":
        throw new Fault(404, "NOT_FOUND", "Request unavailable");
      case "PT409":
        throw new Fault(
          409,
          "CONFLICT",
          "Request changed. Review the latest version.",
        );
      case "PT422":
      case "23514":
        throw new Fault(422, "INVALID", "Check the supplied values");
      default:
        throw Error("Database operation failed");
    }
  }
  if (data === null) throw new Fault(404, "NOT_FOUND", "Request unavailable");
  return data;
}
export async function identity(db: DB): Promise<User> {
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) throw new Fault(401, "UNAUTHORIZED", "Sign in to continue");
  return readProfile(db, user.id);
}
export async function readProfile(db: DB, verifiedId: string): Promise<User> {
  const profile = await db
    .from("profiles")
    .select("id,role")
    .eq("id", verifiedId)
    .maybeSingle();
  if (profile.error) throw Error();
  if (!profile.data)
    throw new Fault(403, "FORBIDDEN", "Account has no assigned role");
  return profile.data;
}
