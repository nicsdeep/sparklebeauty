import { UserPlus } from "lucide-react";
import { BackLink } from "@/components/admin/back-link";
import { PageHeader } from "@/components/ui";
import { CustomerForm } from "./customer-form";

export const metadata = { title: "New Customer" };

export default function NewCustomerPage() {
  return (
    <div>
      <PageHeader icon={UserPlus} back={<BackLink fallback="/admin/customers" label="Customers" />} title="New Customer" subtitle="Add a walk-in, phone or salon customer so their orders are tracked." />
      <CustomerForm />
    </div>
  );
}
