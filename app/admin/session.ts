"use server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase";
import { canAdmin } from "@/lib/studio/rules";

export async function login(_previous: string, form: FormData) {
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  if (!email || !password) return "Please enter your email and password.";
  try {
    const auth = (await createClient()).auth;
    const { data, error } = await auth.signInWithPassword({ email, password });
    if (error || !canAdmin(data.user, process.env.ADMIN_EMAIL)) {
      if (data.session) await auth.signOut({ scope: "local" });
      return "Studio access denied. Check your credentials and administrator access.";
    }
  } catch {
    return "Couldn’t connect to the studio. Please try again.";
  }
  redirect("/admin");
}

export async function logout() {
  const { error } = await (await createClient()).auth.signOut({ scope: "local" });
  if (error) throw new Error("Could not sign out. Please retry.");
  redirect("/admin/login");
}
