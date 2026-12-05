"use client";

import { useEffect } from "react";
import { loadAccount } from "@/lib/costing/cloud";

/** On page load: if signed in with a real account, load its data and keep it in sync. */
export default function AccountSync() {
  useEffect(() => {
    void loadAccount().catch(() => {
      // Offline or Supabase unreachable: keep working from the local copy.
    });
  }, []);
  return null;
}
