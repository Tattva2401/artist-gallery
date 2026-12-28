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
  const allowed = await supabase.auth.getUser()
    .then(({ data, error }) => !error && canAdmin(data.user, process.env.ADMIN_EMAIL))
    .catch(() => false);
  if (!allowed) {
    // Reject the mutation without navigating away from the in-memory form.
    const editing = request.method === "POST" && request.headers.has("next-action") &&
      request.nextUrl.pathname.startsWith("/admin/artworks/");
    const denied = editing
      ? new NextResponse(null, { status: 401, headers: { "Cache-Control": "private, no-store" } })
      : NextResponse.redirect(new URL("/admin/login", request.url), 303);
    response.cookies.getAll().forEach(cookie => denied.cookies.set(cookie));
    return denied;
  }
  return response;
}

export const config = { matcher: ["/admin/:path*"] };
