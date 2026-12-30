import { Sparkles } from "lucide-react";
import { BackLink } from "@/components/admin/back-link";
import { Pagination } from "@/components/admin/list-controls";
import { ViewTabs } from "@/components/admin/rows";
import { EmptyState, PageHeader } from "@/components/ui";
import { PER_PAGE, loadWords } from "./data";
import { Drafts } from "./drafts";

export const metadata = { title: "Card descriptions" };

/**
 * Card descriptions: the few words under a product's name on its card in the shop. AI drafts a
 * line from the product's own record; a person reads it, changes it if they wish, and ticks it.
 * Only ticked lines are published, and nothing changes in the shop before that. Health and
 * wellness products are not listed: their wording is typed from the label.
 */
export default async function CardDescriptionsPage({ searchParams }: { searchParams: Promise<{ view?: string; q?: string; page?: string }> }) {
  const sp = await searchParams;
  const view = sp.view === "done" ? "done" : "todo";
  const q = (sp.q ?? "").trim().slice(0, 80);
  const page = Math.max(1, Number(sp.page) || 1);
  const { rows, total, todo, done } = await loadWords(view, q, page);
  const href = (v: string) => `/admin/products/descriptions${v === "done" ? "?view=done" : ""}`;
  return (
    <div className="space-y-4">
      <PageHeader icon={Sparkles} title="Card descriptions" back={<BackLink fallback="/admin/products" label="Products" />}
        subtitle={`${done} of ${todo + done} products checked. AI drafts the line; nothing shows in the shop until you tick it and publish.`} />
      <ViewTabs label="Card descriptions" current={view} tabs={[
        { key: "todo", label: `To check (${todo})`, href: href("todo") },
        { key: "done", label: `Checked (${done})`, href: href("done") },
      ]} />
      <form className="flex gap-2" role="search">
        {view === "done" && <input type="hidden" name="view" value="done" />}
        <input type="search" name="q" defaultValue={q} placeholder="Find a product by name" aria-label="Find a product by name"
          className="h-11 w-full max-w-md rounded-xl border border-line bg-white px-3.5 text-[15px] outline-none focus:border-brand-500" />
        <button className="h-11 rounded-xl border border-line bg-white px-4 text-sm font-semibold hover:border-brand-200">Find</button>
      </form>
      {rows.length ? <Drafts key={`${view}-${q}-${page}-${rows.map((r) => r.id).join()}`} rows={rows} checked={view === "done"} />
        : <EmptyState title={q ? "No product matches that name." : view === "todo" ? "Every product has been checked." : "Nothing checked yet."} />}
      {total > PER_PAGE && <Pagination page={page} size={PER_PAGE} total={total} noun="products" />}
    </div>
  );
}
