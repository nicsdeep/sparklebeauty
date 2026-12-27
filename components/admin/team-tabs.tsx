import { ViewTabs } from "@/components/admin/rows";

/** The three parts of the Team module, shown under the header of each. */
export function TeamTabs({ current }: { current: "users" | "roles" | "activity" }) {
  return (
    <ViewTabs label="Team sections" current={current} tabs={[
      { key: "users", label: "Users", href: "/admin/team" },
      { key: "roles", label: "Roles and Permissions", href: "/admin/team/roles" },
      { key: "activity", label: "Activity and Audit Logs", href: "/admin/team/activity" },
    ]} />
  );
}
