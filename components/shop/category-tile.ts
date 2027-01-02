// A category button on the Shop page: a small tile with its name under it on phones; from tablets
// up one of a row of equal buttons across the page, icon beside name, the open one filled in
// (Nicholas, 2027-01-02). Plain class names, shared by the page and the "More" button.

const TILE = "group flex w-full flex-col items-center gap-1 text-center sm:h-12 sm:flex-row sm:justify-center sm:gap-2 sm:rounded-xl sm:border sm:px-3 sm:transition";
const ICON = "grid size-12 place-items-center rounded-2xl transition sm:size-auto sm:rounded-none sm:bg-transparent";

export const categoryTile = (active = false) =>
  `${TILE} ${active ? "sm:border-brand-600 sm:bg-brand-600" : "sm:border-line sm:bg-white sm:hover:border-brand-200"}`;
export const categoryIcon = (active = false) =>
  `${ICON} ${active ? "bg-brand-600 text-white" : "bg-brand-50 text-brand-600 group-hover:bg-brand-100 sm:group-hover:bg-transparent"}`;
export const categoryName = (active = false) =>
  `text-xs leading-tight sm:text-[15px] sm:font-semibold ${active ? "font-semibold text-brand-700 sm:text-white" : "font-medium"}`;
