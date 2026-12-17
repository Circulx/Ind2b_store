import type { Product } from "../types";

export type SeoIssue = { productId: string; title: string; handle: string; problems: string[] };

/** Simple on-page checks for the SEO Booster plugin. */
export function auditProducts(products: Product[]): { issues: SeoIssue[]; score: number } {
  const issues: SeoIssue[] = [];
  const titles = new Map<string, number>();
  for (const p of products) titles.set(p.title.trim().toLowerCase(), (titles.get(p.title.trim().toLowerCase()) ?? 0) + 1);
  for (const p of products) {
    const problems: string[] = [];
    if (p.description.trim().length < 50) problems.push("Description is shorter than 50 characters. Google shows it in search results.");
    if (p.description.trim().length > 0 && p.description.trim().length < 120 && p.description.trim().length >= 50) problems.push("Description could be longer (aim for 120+ characters).");
    if (p.images.length === 0) problems.push("No product photo.");
    else if (p.images.some((i) => !i.alt?.trim())) problems.push("A photo has no alt text.");
    if (p.title.trim().length < 10) problems.push("Title is very short. Add the brand, material or size.");
    if ((titles.get(p.title.trim().toLowerCase()) ?? 0) > 1) problems.push("Another product has exactly the same title.");
    if (problems.length) issues.push({ productId: p.id, title: p.title, handle: p.handle, problems });
  }
  const score = products.length ? Math.round(((products.length - issues.length) / products.length) * 100) : 100;
  return { issues, score };
}
