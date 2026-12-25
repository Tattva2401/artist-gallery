import prisma from "@/lib/db";
import { currentAdmin } from "@/lib/auth";
import { storage, isManagedKey, legacySource } from "@/lib/studio/images";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const art = await prisma.artwork.findUnique({
    where: { id }, select: { imageUrl: true, publication: true },
  });
  const missing = () => new Response(null, { status: 404 });
  if (!art || (art.publication !== "PUBLISHED" && !(await currentAdmin()))) return missing();
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  try {
    if (isManagedKey(art.imageUrl)) {
      const file = new URL(request.url).searchParams.has("thumb") ? "thumb.webp" : "view.webp";
      const { data, error } = await storage().download(art.imageUrl + "/" + file);
      if (error || !data) return missing();
      return new Response(data, { headers: { ...headers, "Content-Type": "image/webp" } });
    }
    const url = legacySource(art.imageUrl);
    if (!url) return missing();
    const original = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(12000) });
    const type = original.headers.get("content-type") ?? "";
    if (!original.ok || !/^image\/(jpeg|png|webp)$/.test(type)) return missing();
    return new Response(original.body, { headers: { ...headers, "Content-Type": type } });
  } catch {
    return new Response(null, { status: 503 });
  }
}
