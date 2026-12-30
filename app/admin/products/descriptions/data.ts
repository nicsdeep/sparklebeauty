import { cardLine } from "@/components/shop/product-card";
import { listProducts } from "@/lib/catalog";
import { createClient } from "@/lib/supabase/server";

/** Health and wellness wording is typed from the label, never drafted by AI (AGENTS §10 rule 20). */
const WELLNESS = "health-wellness";

export const PER_PAGE = 20;

export type WordsRow = { id: string; name: string; brand: string | null; category: string; image: string | null; current: string; slug: string };

/** The category ids AI may draft for: every category outside Health and Wellness. */
export async function draftableCategories() {
  const supabase = await createClient();
  const { data } = await supabase.from("categories").select("id, slug, parent:parent_id(slug)");
  return (data ?? []).filter((c) => c.slug !== WELLNESS && (c.parent as unknown as { slug: string } | null)?.slug !== WELLNESS).map((c) => c.id as string);
}

/** One page of products whose card description is still to check (or already checked), by name. */
export async function loadWords(view: "todo" | "done", q: string, page: number) {
  const supabase = await createClient();
  const categories = await draftableCategories();
  const base = () => supabase.from("products").select("id", { count: "exact", head: true }).eq("is_active", true).in("category_id", categories);
  let list = supabase.from("products").select("id", { count: "exact" }).eq("is_active", true).in("category_id", categories);
  list = view === "todo" ? list.is("words_checked_at", null) : list.not("words_checked_at", "is", null);
  if (q) list = list.ilike("name", `%${q.replace(/[%_]/g, " ")}%`);
  const [{ data, count }, todo, done] = await Promise.all([
    list.order("name").range((page - 1) * PER_PAGE, page * PER_PAGE - 1),
    base().is("words_checked_at", null),
    base().not("words_checked_at", "is", null),
  ]);
  const ids = (data ?? []).map((r) => r.id as string);
  const products = ids.length ? await listProducts({ ids, includeHidden: true }) : [];
  const byId = new Map(products.map((p) => [p.id, p]));
  const rows: WordsRow[] = ids.flatMap((id) => {
    const p = byId.get(id);
    return p ? [{ id, name: p.name, brand: p.brand, category: p.category.name, image: p.image, current: cardLine(p), slug: p.slug }] : [];
  });
  return { rows, total: count ?? 0, todo: todo.count ?? 0, done: done.count ?? 0 };
}
