import Link from "next/link";
import { ChevronRight, Lightbulb, ListChecks } from "lucide-react";
import { SuggestionCard, PageHeader } from "@/components/ui";
import { RestockButton } from "@/components/admin/restock-button";
import { loadSales, loadStock } from "@/lib/sales-data";
import { customerInsights, promotionSuggestions, salesInsights, stockInsights, stockSentence } from "@/lib/insights";

export const metadata = { title: "Suggestions" };

export default async function InsightsPage() {
  const [sales, stock] = await Promise.all([loadSales(30), loadStock()]);
  const stockItems = stockInsights(sales, stock).slice(0, 6);
  const customers = customerInsights(sales).slice(0, 4);
  const trends = salesInsights(sales);
  const promos = promotionSuggestions(sales, stock);

  return (
    <div className="space-y-5 lg:space-y-6">
      <PageHeader icon={Lightbulb} title="Suggestions" subtitle="Worked out by fixed rules from your live sales and stock data. Nothing changes until you choose an action." />
      <div className="flex items-start gap-3 rounded-2xl border border-line bg-info-bg/40 p-3 text-sm sm:p-4">
        <ListChecks className="mt-0.5 size-5 shrink-0 text-info-fg" aria-hidden />
        <p>These come from simple rules (no AI) applied to the last 30 days of online and in-store sales and current stock: for example, days of stock left at the recent selling rate. Nothing here changes prices, stock, orders or customer messages by itself.</p>
      </div>

      <section>
        <h2 className="mb-2.5 text-base font-semibold">Stock predictions &amp; restocking</h2>
        <div className="grid gap-3 md:grid-cols-2">
          {stockItems.map((i) => (
            <SuggestionCard key={i.variantId} title={i.daysLeft !== null && i.available > 0 ? "Stock prediction" : "Stock alert"}
              footer={i.restock > 0 && (
                <div className="space-y-2">
                  <p className="text-[15px]"><strong>Recommendation:</strong> consider restocking {i.restock} units of {i.name}.</p>
                  <RestockButton variantId={i.variantId} suggested={i.restock} label={`Record delivery of ${i.restock} units`} tone="info" />
                </div>
              )}>
              {stockSentence(i)}
            </SuggestionCard>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-2.5 text-base font-semibold">Sales insights</h2>
        <div className="grid gap-3 md:grid-cols-3">
          {trends.map((t) => <SuggestionCard key={t.title} title={t.title}>{t.sentence}</SuggestionCard>)}
        </div>
      </section>

      <section>
        <h2 className="mb-2.5 text-base font-semibold">Customer insights</h2>
        <div className="grid gap-3 md:grid-cols-2">
          {customers.map((c) => (
            <SuggestionCard key={c.customerId} title="Customer" footer={<Link href={`/admin/customers/${c.customerId}`} className="text-sm font-semibold text-info-fg">Open {c.name.split(" ")[0]}&apos;s profile <ChevronRight className="inline size-4" aria-hidden /></Link>}>
              {c.sentence} Recommend new arrivals in {c.groups.join(" and ")}.
            </SuggestionCard>
          ))}
        </div>
      </section>

      {promos.length > 0 && (
        <section>
          <h2 className="mb-2.5 text-base font-semibold">Promotion ideas</h2>
          <div className="grid gap-3 md:grid-cols-3">
            {promos.map((p) => <SuggestionCard key={p} title="Promotion">{p}</SuggestionCard>)}
          </div>
        </section>
      )}
    </div>
  );
}
