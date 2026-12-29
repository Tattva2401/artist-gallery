import type { Publication, SaleStatus } from "@prisma/client";

export const saleLabels = {
  DISPLAY: "On display", SOLD: "Sold out", AVAILABLE: "Available", NOT_FOR_SALE: "Not for sale",
} satisfies Record<SaleStatus, string>;

export const visibilityLabels = {
  DRAFT: "Private draft", PUBLISHED: "In gallery", ARCHIVED: "Archived",
} satisfies Record<Publication, string>;

export const inquiryLabels = {
  PENDING: "Pending", ACCEPTED: "Accepted", DECLINED: "Declined",
};

export type InquiryStatus = keyof typeof inquiryLabels;
// Keep the browser and Server Action on the same build-time transport limit.
// The conservative profile was measured with multipart uploads on staging.
const compactUploads = process.env.NEXT_PUBLIC_STUDIO_UPLOAD_PROFILE === "compact";
export const maxUploadBytes = compactUploads ? 4_000_000 : 12 * 1024 * 1024;
export const uploadLimitLabel = compactUploads ? "4 MB" : "12 MiB";

export function uploadSizeError(size: number) {
  if (!size) return "Choose a non-empty image.";
  if (size > maxUploadBytes) return `Keep the original and choose a smaller copy up to ${uploadLimitLabel}.`;
  return "";
}

// Empty file controls can become named, zero-byte files in multipart transport.
// Use the picker selection so a genuine empty file still reaches validation.
export function setSelectedImage(form: FormData, file?: File) {
  if (file) form.set("image", file);
  else form.delete("image");
}

export function hasKey<T extends object>(values: T, key: unknown): key is keyof T {
  return typeof key === "string" && Object.hasOwn(values, key);
}

export function canAdmin(user: {
  email?: string;
  email_confirmed_at?: string;
  app_metadata?: Record<string, unknown>;
} | null, adminEmail?: string) {
  if (!user) return false;
  const email = adminEmail?.trim().toLowerCase();
  return user.app_metadata?.role === "admin" ||
    Boolean(email && user.email_confirmed_at && user.email?.toLowerCase() === email);
}

export class ValidationError extends Error {}

function field(form: FormData, name: string, max: number, required = false) {
  const raw = form.get(name) ?? "";
  if (typeof raw !== "string" || raw.includes(String.fromCharCode(0)) || raw.trim().length > max) {
    throw new ValidationError(`Check the ${name} field (maximum ${max} characters).`);
  }
  if (required && !raw.trim()) throw new ValidationError(`Please enter ${name}.`);
  return raw.trim();
}

export function artworkInput(form: FormData) {
  const saleStatus = form.get("saleStatus");
  const publication = form.get("publication");
  if (!hasKey(saleLabels, saleStatus) || !hasKey(visibilityLabels, publication)) {
    throw new ValidationError("Select a valid availability and visibility.");
  }
  const year = field(form, "year", 4);
  if (year && (!/^\d{4}$/.test(year) || +year < 1000 || +year > new Date().getFullYear())) {
    throw new ValidationError("Enter the four-digit year the painting was completed.");
  }
  return {
    title: field(form, "title", 140, true),
    description: field(form, "description", 4000),
    dimensions: field(form, "dimensions", 80) || null,
    category: field(form, "category", 60) || null,
    medium: field(form, "medium", 100) || null,
    altText: field(form, "altText", 300) || null,
    year: year ? +year : null,
    saleStatus, publication, isAvailable: saleStatus === "AVAILABLE",
  };
}

export function inquiryInput(form: FormData) {
  const email = field(form, "email", 254, true).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new ValidationError("Enter a valid email address.");
  }
  return {
    name: field(form, "name", 100, true),
    email,
    requestedSize: field(form, "requestedSize", 100) || null,
    details: field(form, "details", 3000, true),
  };
}

export function whatsappLink(phone: string, title?: string, url?: string) {
  const message = title
    ? `Hello Kavita, I saw “${title}” at Tattva Art Studio and would like to discuss a custom painting inspired by it.${url ? " " + url : ""}`
    : "Hello Kavita, I came across Tattva Art Studio and would like to enquire about a custom painting.";
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}
