// Order status groups for the Orders list: the summary cards and the Filters sheet use the same ids
// (`?tab=`), so links such as /admin/orders?tab=new from the dashboard and the alerts bell keep working.
export const ORDER_TABS = [
  { id: "all", label: "All", statuses: null },
  { id: "new", label: "To prepare", statuses: ["pending"] },
  { id: "progress", label: "In Progress", statuses: ["confirmed", "paid", "processing", "packed", "dispatched", "delivered"] },
  { id: "completed", label: "Completed", statuses: ["completed"] },
  { id: "cancelled", label: "Cancelled", statuses: ["cancelled", "refunded"] },
] as const;
