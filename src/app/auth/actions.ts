"use server";

import { redirect } from "next/navigation";
import { userDb } from "@/lib/supabase/server";

export async function signOut() {
  const db = await userDb();
  await db.auth.signOut();
  redirect("/");
}
