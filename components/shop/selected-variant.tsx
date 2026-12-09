"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

type SelectedVariant = { variantId: string; setVariantId: (id: string) => void };

const Context = createContext<SelectedVariant | null>(null);

/**
 * The option (size, colour, length…) chosen on a product page, shared by the photo gallery and
 * Add to Cart, so picking 400 ml also shows the 400 ml bottle.
 */
export function SelectedVariantProvider({ initial, children }: { initial: string; children: ReactNode }) {
  const [variantId, setVariantId] = useState(initial);
  return <Context.Provider value={{ variantId, setVariantId }}>{children}</Context.Provider>;
}

export function useSelectedVariant() {
  const value = useContext(Context);
  if (!value) throw new Error("useSelectedVariant must be used inside SelectedVariantProvider");
  return value;
}
