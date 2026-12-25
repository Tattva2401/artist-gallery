import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { canAdmin } from "@/lib/studio/rules";

export default async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === "/admin/login") return NextResponse.next();
  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(values) {
          values.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          values.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !canAdmin(user, process.env.ADMIN_EMAIL)) {
    const denied = NextResponse.redirect(new URL("/admin/login", request.url), 303);
    response.cookies.getAll().forEach(cookie => denied.cookies.set(cookie));
    return denied;
  }
  return response;
}

export const config = { matcher: ["/admin/:path*"] };
