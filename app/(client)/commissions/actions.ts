"use server";

import { revalidatePath } from "next/cache";
import prisma from "@/lib/db";
import { inquiryInput, ValidationError } from "@/lib/studio/rules";
import { supportedSource } from "@/app/actions/gallery";

async function record(data: ReturnType<typeof inquiryInput>, ref: string) {
  return prisma.$transaction(async tx => {
    let details = data.details;
    if (ref) {
      const art = await tx.artwork.findFirst({
        where: { id: ref, publication: "PUBLISHED" }, select: { title: true, imageUrl: true },
      });
      if (!art || !supportedSource(art.imageUrl)) return "expired";
      details = "Reference: " + art.title + " (" + ref + ")\n\n" + details;
    }
    const recent = await tx.commission.findMany({
      where: { email: data.email, createdAt: { gte: new Date(Date.now() - 15 * 60_000) } },
      take: 3, orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: { details: true, requestedSize: true },
    });
    // Preserve the saved caption, but compare the stable reference when a
    // visitor retries a lost response after the painting has been renamed.
    if (recent.some(row => {
      if (row.requestedSize !== data.requestedSize) return false;
      if (row.details === details) return true;
      if (!ref || !row.details.startsWith("Reference: ")) return false;
      const split = row.details.indexOf("\n\n");
      return split > 0 && row.details.slice(0, split).endsWith(" (" + ref + ")") &&
        row.details.slice(split + 2) === data.details;
    })) return "duplicate";
    if (recent.length >= 3) return "limited";
    await tx.commission.create({ data: { ...data, details } });
    return "created";
  }, { isolationLevel: "Serializable" });
}

export async function submitCommission(form: FormData): Promise<{ error?: string; success?: true; expired?: boolean }> {
  try {
    if (form.get("website")) return { error: "Please leave the website field empty." };
    const data = inquiryInput(form);
    const ref = form.get("artwork") ?? "";
    const expired = { expired: true, error: "This painting is unavailable. Your enquiry has not been sent." };
    if (typeof ref !== "string" || ref.length > 127 || ref.includes("\0")) return expired;
    for (let attempt = 0; ; attempt++) {
      try {
        const result = await record(data, ref);
        if (result === "expired") return expired;
        if (result === "limited") return { error: "Please wait 15 minutes before sending more enquiries." };
        break;
      } catch (error) {
        // Prisma P2034 guarantees a rolled-back write conflict. Never replay an uncertain commit.
        if (attempt >= 2 || !(error instanceof Error && "code" in error && error.code === "P2034")) throw error;
      }
    }
    revalidatePath("/admin/commissions");
    revalidatePath("/admin");
    return { success: true };
  } catch (error) {
    return { error: error instanceof ValidationError ? error.message : "We couldn’t confirm your enquiry. Please retry with the same details." };
  }
}
