"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/** False when the env vars are missing: the app then keeps the local-only demo sign-in. */
export const supabaseConfigured = !!url && !!key;

let client: SupabaseClient | null = null;

/** Browser client (one per tab). Only the public anon/publishable key is used here. */
export function supabaseBrowser(): SupabaseClient {
  if (!supabaseConfigured) throw new Error("Supabase is not configured.");
  client ??= createBrowserClient(url as string, key as string);
  return client;
}
