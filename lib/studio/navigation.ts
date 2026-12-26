export const galleryPageSize = 12;
export type Selection = { category: string; page: number; query: string; total: number };
export type Search = Record<string, string | string[] | undefined>;

export function single(value: Search[string], limit = 100) {
  return typeof value === "string" && !value.includes("\0") ? value.trim().slice(0, limit) : "";
}

export function pageNumber(value: Search[string]) {
  return typeof value === "string" && /^[1-9]\d*$/.test(value) && Number.isSafeInteger(+value) ? +value : 1;
}

export function galleryURL(category = "", page = 1, query = "", anchor = "collection") {
  const params = new URLSearchParams();
  if (category) params.set("category", category);
  if (query) params.set("q", query);
  if (page > 1) params.set("page", String(page));
  return "/" + (params.size ? "?" + params : "") + "#" + encodeURIComponent(anchor);
}

export function returnURL(id: string, stored: string | null) {
  if (stored) {
    try {
      const url = new URL(stored, "https://studio.invalid");
      if (url.origin === "https://studio.invalid" && url.pathname === "/" &&
          url.hash === "#work-" + encodeURIComponent(id)) {
        const params = url.searchParams;
        return galleryURL(single(params.get("category") ?? "", 60), pageNumber(params.get("page") ?? ""),
          single(params.get("q") ?? ""), "work-" + id);
      }
    } catch { /* Ignore invalid browser state. */ }
  }
  return "/#collection";
}
