"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { Perms } from "@/lib/permissions";

const PermsContext = createContext<Perms>({});
const PosOnlyContext = createContext(false);

/** Gives the admin pages the signed-in person's permissions (loaded once, by the layout). */
export function PermsProvider({ perms, posOnly = false, children }: { perms: Perms; posOnly?: boolean; children: ReactNode }) {
  return <PermsContext.Provider value={perms}><PosOnlyContext.Provider value={posOnly}>{children}</PosOnlyContext.Provider></PermsContext.Provider>;
}

/** True for someone who only sells: their menu already holds My Sales and Close Shift, so pages don't repeat those links. */
export function usePosOnly() {
  return useContext(PosOnlyContext);
}

/** `can("pos.discount")`: whether to show an action. The database refuses it again either way. */
export function useCan() {
  const perms = useContext(PermsContext);
  return (key: string) => !!perms[key];
}
