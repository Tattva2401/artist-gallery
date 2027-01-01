import { resolve } from "node:path";
import { createJiti } from "jiti";
import { attachTestDatabase, openTestDatabase } from "./local-db.mjs";

export async function studioHarness(restored) {
  const state = restored ? attachTestDatabase(restored) : await openTestDatabase();
  process.env.DATABASE_URL = "postgresql://127.0.0.1:1/unused";
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://storage.example.test";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test-only";
  process.env.ADMIN_EMAIL = "tester@example.test";
  process.env.STUDIO_URL = "";
  process.env.STUDIO_FEATURED_ARTWORK_ID = "";
  globalThis.prismaGlobal = state.prisma;
  globalThis.studioTestUser = null;
  const files = new Map();
  const oldFetch = globalThis.fetch;
  const stub = resolve("tests/next-stubs.mjs");
  const load = createJiti(import.meta.url, {
    jsx: true, fsCache: false, tryNative: false,
    // The Node renderer does not process the admin layout’s CSS import.
    alias: { "./welcome.css": stub, "./studio.css": stub, "@/lib/supabase": stub, "@": resolve("."), "next/cache": stub, "next/navigation": stub },
  });
  globalThis.fetch = async (url, options) => {
    const req = new Request(url, options);
    const address = new URL(req.url);
    if (address.hostname !== "storage.example.test") throw new Error("External calls disabled");
    const path = address.pathname.slice("/storage/v1/object/studio-artworks/".length);
    if (req.method === "POST") {
      if (state.failThumbnail && path.endsWith("thumb.webp")) return Response.json({ message: "Storage full" }, {status: 400});
      files.set(path, Buffer.from(await req.arrayBuffer()));
      return Response.json({Key:path});
    }
    if (req.method === "DELETE") {
      if (state.failCleanup) return Response.json({ message: "Cleanup unavailable" }, {status: 400});
      for (const file of (await req.json()).prefixes) files.delete(file);
      return Response.json([]);
    }
    return files.has(path) ? new Response(files.get(path), {headers: {"Content-Type":"image/webp"}}) : new Response(null,{status:404});
  };
  const user = { email: process.env.ADMIN_EMAIL, email_confirmed_at: "2026-01-01" };
  return {
    state, load, files, user,
    async close() {
      globalThis.fetch = oldFetch;
      delete globalThis.prismaGlobal;
      delete globalThis.studioTestUser;
      await state.close();
    },
  };
}
