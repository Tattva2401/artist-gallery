import { pageNumber, single, type Search } from "./navigation";
import { hasKey, saleLabels, visibilityLabels } from "./rules";

export function pageBounds(total: number, input: Search[string]) {
  const take = 12;
  const pages = Math.max(1, Math.ceil(total / take));
  const page = Math.min(pages, pageNumber(input));
  return { page, pages, take, skip: (page - 1) * take };
}

export function catalogueQuery(params: Search) {
  const query = new URLSearchParams();
  const q = single(params.q);
  if (q) query.set("q", q);
  if (hasKey(visibilityLabels, params.state)) query.set("state", params.state);
  if (hasKey(saleLabels, params.sale)) query.set("sale", params.sale);
  const page = pageNumber(params.page);
  if (page > 1) query.set("page", String(page));
  return query.size ? "?" + query : "";
}
