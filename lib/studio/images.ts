import sharp from "sharp";
import { createHash, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { uploadSizeError, ValidationError } from "./rules";

export function storage() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new ValidationError("Private image storage has not been configured.");
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    global: {
      fetch(input, init) {
        const timeout = AbortSignal.timeout(20_000);
        const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
        return fetch(input, { ...init, signal });
      },
    },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  }).storage.from("studio-artworks");
}

export function isBatchKey(key: string) {
  return /^january-2027\/B[0-9]{2}$/.test(key);
}

export function isManagedKey(key: string) {
  if (isBatchKey(key)) return true;
  return /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(key);
}

export function legacySource(value: string) {
  try {
    const url = new URL(value);
    const base = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!);
    if (!url.username && !url.password && url.origin === base.origin && url.pathname.startsWith("/storage/v1/object/public/artworks/")) {
      return url.href;
    }
  } catch { /* Unrecognized legacy location. */ }
  return null;
}

export async function prepareImage(file: File) {
  const issue = uploadSizeError(file.size);
  if (issue) throw new ValidationError(issue);
  const bytes = Buffer.from(await file.arrayBuffer());
  const imageHash = createHash("sha256").update(bytes).digest("hex");
  try {
    const image = sharp(bytes, { limitInputPixels: 40_000_000, failOn: "warning" });
    const meta = await image.metadata();
    if (!["jpeg", "png", "webp"].includes(meta.format) || (meta.pages ?? 1) > 1) {
      throw new Error("Unsupported image");
    }
    const { data, info } = await image.rotate().resize(2400, 2400, {
      fit: "inside", withoutEnlargement: true,
    }).webp({ quality: 92 }).toBuffer({ resolveWithObject: true });
    const thumbnail = await sharp(bytes).rotate().resize(800, 800, {
      fit: "inside", withoutEnlargement: true,
    }).webp({ quality: 76, effort: 5 }).toBuffer();
    return {
      fields: { imageUrl: randomUUID(), imageWidth: info.width, imageHeight: info.height, imageHash },
      data, thumbnail,
    };
  } catch {
    throw new ValidationError("Choose a readable, single-frame JPEG, PNG or WebP up to 40 megapixels.");
  }
}

export async function uploadImage(image: Awaited<ReturnType<typeof prepareImage>>) {
  const store = storage();
  const key = image.fields.imageUrl;
  const paths = [key + "/view.webp", key + "/thumb.webp"];
  const uploaded: string[] = [];
  async function undo() {
    if (!uploaded.length) return;
    try {
      const { error } = await store.remove(uploaded);
      if (error) throw error;
    } catch {
      console.error("Review incomplete upload in private storage.");
    }
  }
  try {
    for (const [index, data] of [image.data, image.thumbnail].entries()) {
      const result = await store.upload(paths[index], data, {
        contentType: "image/webp", upsert: false,
      });
      if (result.error) throw result.error;
      uploaded.push(paths[index]);
    }
    return undo;
  } catch {
    await undo();
    throw new ValidationError("Image upload failed. Check studio storage and retry.");
  }
}
