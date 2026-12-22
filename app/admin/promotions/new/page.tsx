import { Percent } from "lucide-react";
import { BackLink } from "@/components/admin/back-link";
import { PageHeader } from "@/components/ui";
import { PromotionForm } from "./promotion-form";

export const metadata = { title: "New Promotion" };

export default function NewPromotionPage() {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Nairobi" });
  return (
    <div>
      <PageHeader icon={Percent} back={<BackLink fallback="/admin/promotions" label="Promotions" />} title="Create Promotion" subtitle="A promo code customers enter at checkout." />
      <PromotionForm today={today} />
    </div>
  );
}
