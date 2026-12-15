import Link from "next/link";
import { Card, PageHeader } from "@/components/ui";
import { getCategories } from "@/lib/catalog";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Categories" };

export default async function CategoriesPage() {
  const supabase = await createClient();
  // Only each shop product's category (a product counts when it has an option for sale).
  const [categories, { data: rows }] = await Promise.all([
    getCategories(),
    fetchAll((from, to) => supabase.from("products").select("category_id, product_variants!inner(id)")
      .eq("is_active", true).eq("product_variants.is_active", true).limit(1, { foreignTable: "product_variants" }).order("id").range(from, to)),
  ]);
  const perCategory = new Map<string, number>();
  for (const r of rows ?? []) perCategory.set(r.category_id, (perCategory.get(r.category_id) ?? 0) + 1);
  const count = (slug: string) => categories.filter((c) => c.slug === slug || categories.find((p) => p.id === c.parent_id)?.slug === slug)
    .reduce((n, c) => n + (perCategory.get(c.id) ?? 0), 0);
  const top = categories.filter((c) => !c.parent_id);

  return (
    <div>
      <PageHeader title="Categories" subtitle="How products are grouped in the shop navigation." />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {top.map((c) => {
          const children = categories.filter((x) => x.parent_id === c.id);
          return (
            <Card key={c.id} className="p-5">
              <div className="flex items-start justify-between">
                <div><h2 className="text-lg font-semibold">{c.name}</h2><p className="text-sm text-ink-muted">{c.description}</p></div>
                <span className="rounded-full bg-brand-50 px-3 py-1 text-sm font-semibold text-brand-700">{count(c.slug)} products</span>
              </div>
              {children.length > 0 && (
                <ul className="mt-4 divide-y divide-line border-t border-line">
                  {children.map((x) => (
                    <li key={x.id} className="flex justify-between py-2 text-[15px]">
                      <Link href={`/shop?category=${x.slug}`} className="hover:text-brand-700">{x.name}</Link>
                      <span className="text-ink-muted">{count(x.slug)}</span>
                    </li>
                  ))}
                </ul>
              )}
              <Link href={`/shop?category=${c.slug}`} className="mt-4 inline-block text-sm font-semibold text-brand-700">View in shop</Link>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
