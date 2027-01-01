import type { SaleStatus } from "@prisma/client";
import { ValidationError } from "./rules";

export const formats = ["Original","Print","Commission","Unspecified"] as const;
export const units = ["in","cm","ft"] as const;
export type Offer = {
  type: typeof formats[number]; unit: typeof units[number]; width: string;
  height: string; priceINR: string; hidden: boolean;
};

export function parseOffers(raw: unknown): Offer[] {
  if (typeof raw !== "string" || raw.length > 30000) throw new ValidationError("Check the sizes and prices.");
  let rows: unknown;
  try { rows = JSON.parse(raw); } catch { throw new ValidationError("Check the sizes and prices."); }
  if (!Array.isArray(rows) || rows.length > 100) throw new ValidationError("Use up to 100 sizes.");
  return rows.map((o,i) => {
    if (!o || !formats.includes(o.type) || !units.includes(o.unit) || typeof o.hidden !== "boolean" ||
        ![o.width,o.height,o.priceINR].every(v=>typeof v==="string")) {
      throw new ValidationError("Check the format and units in row " + (i+1) + ".");
    }
    const dimension = (v:string) => /^\d{1,9}(?:\.\d{1,3})?$/.test(v) && +v>0;
    if ((o.width || o.height) && !(dimension(o.width) && dimension(o.height)))
      throw new ValidationError("Enter both width and height in row " + (i+1) + ", or leave both blank.");
    if (o.priceINR && (!/^\d{1,10}(?:\.\d{1,2})?$/.test(o.priceINR) || +o.priceINR<=0 || +o.priceINR>9999999999))
      throw new ValidationError("Enter a positive rupee price without commas in row " + (i+1) + ", or leave it blank.");
    return { type:o.type, unit:o.unit, width:o.width, height:o.height, priceINR:o.priceINR, hidden:o.hidden };
  });
}

export function readOffers(raw: unknown) {
  return parseOffers(JSON.stringify(raw ?? []));
}

export function offerIssue(row: Offer, rows: Offer[], status: SaleStatus) {
  if (row.type === "Unspecified") return "Choose a format to show this price.";
  if (row.type === "Original" && (status === "SOLD" || status === "NOT_FOR_SALE")) return "The original is unavailable. Its price stays private.";
  if (!row.hidden && rows.some(other=>other!==row && !other.hidden && other.type===row.type &&
      (row.type==="Original" || (other.unit===row.unit && +other.width===+row.width && +other.height===+row.height))))
    return "Matching offers need review. Keep only one visible price for this format and size.";
  if (row.hidden) return "Private until you confirm this offer.";
  return "";
}

export function publicOffers(raw: unknown, status: SaleStatus) {
  const rows = readOffers(raw);
  return rows.filter(row=>!offerIssue(row,rows,status));
}

const money = new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",minimumFractionDigits:0,maximumFractionDigits:2});
export function offerPrice(row: Offer) {
  return row.priceINR ? money.format(+row.priceINR) : "Price on request";
}
