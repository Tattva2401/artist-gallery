"use server";
import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/db";
import { currentAdmin, readAdmin, verifyAdmin } from "@/lib/auth";
import { artworkInput, ValidationError, hasKey, visibilityLabels } from "@/lib/studio/rules";
import { parseOffers } from "@/lib/studio/offers";
import { prepareImage, uploadImage, isManagedKey, legacySource } from "@/lib/studio/images";
import { categoryNames } from "@/app/actions/gallery";
import manifest from "@/lib/studio/intake.json";

function refreshStudioLists() {
  revalidatePath("/admin");
  revalidatePath("/admin/artworks");
}

function refresh(id: string) {
  refreshStudioLists();
  for (const path of ["/", "/about", "/commissions", "/sitemap.xml", "/artwork/" + id, "/admin/artworks/" + id]) {
    revalidatePath(path);
  }
}

function conflict() {
  return new ValidationError("This painting changed in another window. Reload before saving again.");
}

type SaveResult =
  | { id: string; error?: never; duplicate?: never; recover?: never }
  | { id?: never; error: string; duplicate?: string; recover?: boolean };

export async function saveArtwork(form: FormData, batch = false): Promise<SaveResult> {
  const expired = { recover: true, error: "We couldn’t verify studio access. Sign in again before saving." };
  const admin = await currentAdmin().catch(() => null);
  if (!admin) return expired;
  const id = batch ? "" : String(form.get("id") || "");
  try {
    const previous = id ? await prisma.artwork.findUnique({ where: { id } }) : null;
    if (id && (!previous || previous.updatedAt.toISOString() !== form.get("version"))) throw conflict();

    const file = form.get("image");
    if (file instanceof File && file.name && !file.size) throw new ValidationError("This image is empty.");
    const image = file instanceof File && file.size > 0 ? await prepareImage(file) : null;
    if (!previous && !image) throw new ValidationError("Choose an image first.");
    if (batch && image) {
      const row = manifest[image.fields.imageHash as keyof typeof manifest];
      form.set("title", row?.title || "Untitled");
      form.set("publication", "DRAFT");
      form.set("saleStatus", row?.saleStatus || "DISPLAY");
      form.set("category", row?.category || "");
      form.set("altText", row?.altText || "");
    }
    const fields = { ...artworkInput(form), ...(!batch && form.has("offers") ? { offers: parseOffers(form.get("offers")) } : {}) };
    if (fields.category) {
      const name = fields.category.replace(/\s+/g, " ");
      const existing = (await categoryNames()).find(value => value.trim().replace(/\s+/g, " ").toLowerCase() === name.toLowerCase());
      fields.category = existing ?? name;
    }
    if (image) {
      const existing = await prisma.artwork.findUnique({ where: { imageHash: image.fields.imageHash }, select: { id: true, title: true } });
      if (existing && existing.id !== id) {
        // A different tab may have just saved this photo. Back should show
        // the same catalogue and draft count as the duplicate result.
        refreshStudioLists();
        return { duplicate: existing.id, error: "Already in the catalogue as “" + existing.title + "”." };
      }
    }
    const replacement = image && image.fields.imageHash !== previous?.imageHash ? image : null;
    if (!replacement && previous && fields.publication === "PUBLISHED" &&
        !isManagedKey(previous.imageUrl) && !legacySource(previous.imageUrl)) {
      throw new ValidationError("Replace this sample or unsupported image before publishing.");
    }

    const rollback = replacement ? await uploadImage(replacement) : null;
    if (rollback) {
      // Uploading may outlast the session. Recheck without the request cache
      // before assigning the new media pair to a catalogue record.
      const fresh = await readAdmin().catch(() => null);
      if (!fresh || fresh.id !== admin.id) {
        await rollback();
        return expired;
      }
    }
    let saved;
    try {
      if (previous) {
        saved = await prisma.artwork.update({
          where: { id, updatedAt: previous.updatedAt },
          data: { ...fields, ...replacement?.fields },
        });
      } else if (replacement) {
        saved = await prisma.artwork.create({ data: { ...fields, ...replacement.fields } });
      } else {
        throw new ValidationError("Choose an image first.");
      }
    } catch (error) {
      // A lost response may follow a successful commit. Only remove a new pair
      // after a fresh read proves it has no owner. Never erase the previous pair.
      if (rollback && replacement) {
        try {
          const key = replacement.fields.imageUrl;
          const owner = await prisma.artwork.findFirst({ where: { imageUrl: key }, select: { id: true } });
          if (!owner) await rollback();
        } catch {
          console.error("Check unconfirmed private upload against the catalogue.");
        }
      }
      throw error;
    }
    refresh(saved.id);
    return { id: saved.id };
  } catch (error) {
    if (error instanceof ValidationError) return { error: error.message };
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2025") return { error: conflict().message };
      if (error.code === "P2002") return { error: "This image already exists in the catalogue." };
    }
    return { recover: true, error: "Couldn’t confirm the save. Check your catalogue before retrying." };
  }
}

export async function changeVisibility(form: FormData) {
  await verifyAdmin();
  const id = String(form.get("id") || "");
  const publication = form.get("publication");
  const updatedAt = new Date(String(form.get("version")));
  if (!id || !hasKey(visibilityLabels, publication) || publication === "PUBLISHED" || isNaN(+updatedAt)) {
    return "Invalid change. Please refresh.";
  }
  try {
    const { count } = await prisma.artwork.updateMany({ where: { id, updatedAt }, data: { publication } });
    if (!count) return conflict().message;
    refresh(id);
    return "";
  } catch {
    return "Couldn’t update visibility. Refresh and retry.";
  }
}
