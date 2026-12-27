"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { Perms } from "@/lib/permissions";

const PermsContext = createContext<Perms>({});

/** Gives the admin pages the signed-in person's permissions (loaded once, by the layout). */
export function PermsProvider({ perms, children }: { perms: Perms; children: ReactNode }) {
  return <PermsContext.Provider value={perms}>{children}</PermsContext.Provider>;
}

/** `can("pos.discount")`: whether to show an action. The database refuses it again either way. */
export function useCan() {
  const perms = useContext(PermsContext);
  return (key: string) => !!perms[key];
}
