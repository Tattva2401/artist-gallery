"use server";

import { gallery } from "./gallery";
import { single } from "@/lib/studio/navigation";

// Cross a page boundary on demand. Never ship an unbounded gallery or a private source.
export async function viewerPage(query: string, category: string, page: number) {
  if (!Number.isSafeInteger(page) || page < 1) return null;
  const filter = single(category, 60);
  const result = await gallery(single(query), filter, page);
  if (result.category !== filter || result.current !== page || !result.works.length) return null;
  return {
    total: result.total,
    works: result.works.map(({ id, title, altText, updatedAt }) => ({ id, title, altText, updatedAt })),
  };
}
