"use server";
import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/db";
import { verifyAdmin } from "@/lib/auth";
import { artworkInput, ValidationError, hasKey, visibilityLabels } from "@/lib/studio/rules";
import { prepareImage, uploadImage, isManagedKey, legacySource } from "@/lib/studio/images";
import { categoryNames } from "@/app/actions/gallery";
import manifest from "@/lib/studio/intake.json";

function refresh(id: string) {
  for (const path of ["/", "/about", "/commissions", "/sitemap.xml", "/artwork/" + id, "/admin", "/admin/artworks", "/admin/artworks/" + id]) {
    revalidatePath(path);
  }
}

function conflict() {
  return new ValidationError("This painting changed in another window. Reload before saving again.");
}

export async function saveArtwork(form: FormData, batch = false) {
  await verifyAdmin();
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
    const fields = artworkInput(form);
    if (fields.category) {
      const name = fields.category.replace(/\s+/g, " ");
      const existing = (await categoryNames()).find(value => value.trim().replace(/\s+/g, " ").toLowerCase() === name.toLowerCase());
      fields.category = existing ?? name;
    }
    if (image) {
      const existing = await prisma.artwork.findUnique({ where: { imageHash: image.fields.imageHash }, select: { id: true, title: true } });
      if (existing && existing.id !== id) return { duplicate: existing.id, error: "Already in the catalogue as “" + existing.title + "”." };
    }
    const replacement = image && image.fields.imageHash !== previous?.imageHash ? image : null;
    if (!replacement && previous && fields.publication === "PUBLISHED" &&
        !isManagedKey(previous.imageUrl) && !legacySource(previous.imageUrl)) {
      throw new ValidationError("Replace this sample or unsupported image before publishing.");
    }

    const rollback = replacement ? await uploadImage(replacement) : null;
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
          console.error("Check unconfirmed private upload", replacement.fields.imageUrl);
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
    return { error: "Couldn’t confirm the save. Check your catalogue before retrying." };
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
