import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase";
import { canAdmin } from "@/lib/studio/rules";

export async function readAdmin() {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  return !error && canAdmin(user, process.env.ADMIN_EMAIL) ? user : null;
}

export const currentAdmin = cache(readAdmin);

export async function verifyAdmin() {
  const user = await currentAdmin();
  if (!user) redirect("/admin/login");
  return user;
}
