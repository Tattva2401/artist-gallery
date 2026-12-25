"use server";
import { revalidatePath } from "next/cache";
import { verifyAdmin } from "@/lib/auth";
import prisma from "@/lib/db";
import { hasKey, inquiryLabels } from "@/lib/studio/rules";

export async function changeInquiry(_prev: string, form: FormData) {
  await verifyAdmin();
  const id = String(form.get("id") ?? "");
  const status = form.get("status");
  const updatedAt = new Date(String(form.get("version")));
  if (!id || !hasKey(inquiryLabels, status) || isNaN(+updatedAt)) return "Invalid enquiry status.";
  try {
    const { count } = await prisma.commission.updateMany({ where: { id, updatedAt }, data: { status } });
    if (!count) return "This request has changed. Please reload.";
  } catch {
    return "Couldn’t save. Please retry.";
  }
  revalidatePath("/admin");
  revalidatePath("/admin/commissions");
  return "Saved";
}
