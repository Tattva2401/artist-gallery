"use server";

import { revalidatePath } from "next/cache";
import prisma from "@/lib/db";
import { inquiryInput, ValidationError } from "@/lib/studio/rules";
import { findPublished } from "@/app/actions/gallery";

export async function submitCommission(form: FormData) {
  try {
    if (form.get("website")) return { error: "Please leave the website field empty." };
    const data = inquiryInput(form);
    const ref = form.get("artwork");
    if (ref) {
      const art = typeof ref === "string" && ref.length < 128 && await findPublished(ref);
      if (!art) return { error: "This reference is unavailable. Start a new enquiry or use WhatsApp." };
      data.details = "Reference: " + art.title + " (" + art.id + ")\n\n" + data.details;
    }
    const result = await prisma.$transaction(async tx => {
      const recent = await tx.commission.findMany({
        where: { email: data.email, createdAt: { gte: new Date(Date.now() - 15 * 60_000) } },
        take: 3, orderBy: { createdAt: "desc" }, select: { details: true, requestedSize: true },
      });
      if (recent.some(row => row.details === data.details && row.requestedSize === data.requestedSize)) return "duplicate";
      if (recent.length >= 3) return "limited";
      await tx.commission.create({ data });
      return "created";
    }, { isolationLevel: "Serializable" });
    if (result === "limited") return { error: "Please wait 15 minutes before sending more enquiries." };
    revalidatePath("/admin/commissions");
    revalidatePath("/admin");
    return { success: true };
  } catch (error) {
    return { error: error instanceof ValidationError ? error.message : "We couldn’t save your enquiry. Please retry or use WhatsApp." };
  }
}
