// What a product page can say, by kind of product (Nicholas, 2026-12-20). One configuration drives
// both Admin → Add/Edit Product step 3 (which fields show, in which sections) and the shop's product
// page (which sections show, and their labels), so the two never drift. Every field is optional, and
// an empty field never shows in the shop. The app never fills a field in by itself; general starter text was loaded as data on 2026-12-25 (docs/PROJECT_STATE.md, Known issues).
//
// Where each field is stored:
//   description, benefits, how_to_use, ingredients  → products columns of those names
//   hair_texture, hair_type                          → product_variants columns (every option)
//   everything in DETAIL_KEYS                        → products.details (jsonb, keys checked by the database)

/** Keys allowed in products.details (the products_details_shape check lists the same keys). */
export const DETAIL_KEYS = [
  "short_description", "product_type", "skin_type", "fragrance_type", "size", "scent_notes", "suitable_for",
  "label_claims", "warnings", "important_info",
] as const;
export type DetailKey = (typeof DETAIL_KEYS)[number];
export type ProductDetails = Partial<Record<DetailKey, string>>;

export type FieldId = DetailKey | "description" | "how_to_use" | "ingredients" | "hair_texture" | "hair_type";
export type FieldSpec = { label: string; placeholder?: string; long?: boolean; max: number };

/** Every field once: its default label, example and length limit. Families override labels only. */
export const FIELDS: Record<FieldId, FieldSpec> = {
  short_description: { label: "Short description", placeholder: "One line under the name, e.g. Nourishing hand and body lotion with cocoa butter", max: 160 },
  description: { label: "About this product", placeholder: "A few clear sentences about the product", long: true, max: 2000 },
  product_type: { label: "Product type", placeholder: "e.g. Hand and body lotion", max: 80 },
  skin_type: { label: "Skin type", placeholder: "e.g. All skin types, Dry skin", max: 80 },
  hair_texture: { label: "Texture", placeholder: "e.g. Body Wave", max: 80 },
  hair_type: { label: "Hair type", placeholder: "e.g. 100% Human Hair", max: 80 },
  fragrance_type: { label: "Fragrance type", placeholder: "e.g. Eau de Parfum", max: 80 },
  size: { label: "Size", placeholder: "e.g. 100 ml", max: 40 },
  scent_notes: { label: "Scent notes", placeholder: "e.g. Vanilla, amber, musk", max: 200 },
  suitable_for: { label: "Suitable for", placeholder: "e.g. Women, Unisex", max: 80 },
  label_claims: { label: "What the label says", placeholder: "Copy the wording printed on the label", long: true, max: 2000 },
  how_to_use: { label: "How to use", placeholder: "Steps or directions", long: true, max: 2000 },
  ingredients: { label: "Key ingredients", placeholder: "As listed on the pack", long: true, max: 2000 },
  warnings: { label: "Warnings", placeholder: "Cautions printed on the pack", long: true, max: 2000 },
  important_info: { label: "Important information", placeholder: "e.g. Patch test before first use", long: true, max: 2000 },
};

/** Step 3 sections, in order. "benefits" is the three benefit lines (products.benefits). */
export type SectionId = "basic" | "attributes" | "benefits" | "use" | "ingredients" | "label" | "warnings";
type Section = { id: SectionId; title: string; fields: (FieldId | "benefits")[] };

export type Family = "hair" | "beauty" | "perfume" | "wellness" | "general";
type FamilySpec = { sections: Section[]; labels?: Partial<Record<FieldId | "benefits", string>>; note?: string };

const basic: Section = { id: "basic", title: "Basic description", fields: ["short_description", "description"] };
const benefits: Section = { id: "benefits", title: "Benefits", fields: ["benefits"] };
const use: Section = { id: "use", title: "How to use", fields: ["how_to_use"] };
const important: Section = { id: "warnings", title: "Important information", fields: ["important_info"] };

export const FAMILIES: Record<Family, FamilySpec> = {
  hair: {
    sections: [basic, { id: "attributes", title: "Product attributes", fields: ["hair_texture", "hair_type"] }, benefits, use,
      { id: "ingredients", title: "Ingredients", fields: ["ingredients"] }, important],
  },
  beauty: {
    sections: [basic, { id: "attributes", title: "Product attributes", fields: ["product_type", "skin_type", "size"] }, benefits, use,
      { id: "ingredients", title: "Ingredients", fields: ["ingredients"] }, important],
  },
  perfume: {
    sections: [basic, { id: "attributes", title: "Product attributes", fields: ["fragrance_type", "size", "scent_notes", "suitable_for"] }, use, important],
  },
  wellness: {
    sections: [basic, { id: "attributes", title: "Product attributes", fields: ["product_type", "size"] },
      { id: "label", title: "What the label says", fields: ["label_claims"] },
      { id: "benefits", title: "Benefits / intended use", fields: ["benefits"] },
      { id: "ingredients", title: "Ingredients / contents", fields: ["ingredients"] },
      { id: "use", title: "Directions / how to use", fields: ["how_to_use"] },
      { id: "warnings", title: "Warnings / important information", fields: ["warnings", "important_info"] }],
    labels: { size: "Pack size", ingredients: "Ingredients / contents", how_to_use: "Directions / how to use", warnings: "Warnings / precautions", benefits: "Benefits / intended use" },
    note: "Use verified information from the product label. Do not add unsupported medical claims.",
  },
  general: { sections: [basic, benefits, use, important] },
};

/** Top-level shop category → family. A new sub-category follows its parent; an unknown one is "general". */
const FAMILY_BY_TOP: Record<string, Family> = {
  hair: "hair", skincare: "beauty", cosmetics: "beauty", "personal-care": "beauty", perfumes: "perfume", "health-wellness": "wellness",
};
export function familyOf(categorySlug: string, parentSlug: string | null | undefined): Family {
  return FAMILY_BY_TOP[parentSlug ?? ""] ?? FAMILY_BY_TOP[categorySlug] ?? "general";
}

export const fieldLabel = (family: Family, id: FieldId | "benefits") => FAMILIES[family].labels?.[id] ?? (id === "benefits" ? "Benefits" : FIELDS[id].label);
/** The fields a family uses (Step 3 shows these; Save keeps only these details keys). */
export const familyFields = (family: Family) => new Set(FAMILIES[family].sections.flatMap((s) => s.fields));

/** Sections any product can hold, for content saved before its category offered them (kept visible, never dropped). */
export const EXTRA_SECTIONS: { id: SectionId; title: string; fields: ("benefits" | "ingredients")[] }[] = [
  { id: "benefits", title: "Benefits", fields: ["benefits"] },
  { id: "ingredients", title: "Ingredients", fields: ["ingredients"] },
];

/** Only allowed, non-empty, trimmed values: what Save sends and what the shop reads. */
export function cleanDetails(details: ProductDetails | null | undefined, keep?: Set<string>): ProductDetails {
  const out: ProductDetails = {};
  for (const k of DETAIL_KEYS) {
    const v = details?.[k];
    if (typeof v === "string" && v.trim() && (!keep || keep.has(k))) out[k] = v.trim();
  }
  return out;
}

/** What the shop's product page shows, from saved data; used by the page and by Admin's Review preview. */
export type ProductInfo = {
  family: Family;
  /** The line under the name: the short description, or the description when there is none. */
  lead: string | null;
  benefits: string[];
  /** "About this product": the description (unless it is already the lead) and a list of facts. */
  about: { text: string | null; facts: [string, string][] };
  /** The other sections that have content, in order. */
  sections: { id: "use" | "ingredients" | "label" | "important"; label: string; blocks: { heading?: string; text: string }[] }[];
};

export function productInfo(p: {
  category: { slug: string; name: string; parentSlug: string | null }; brand: string | null;
  description: string | null; benefits: string[]; how_to_use: string | null; ingredients: string | null; details: ProductDetails;
  hair_texture?: string | null; hair_type?: string | null; sizes?: string[];
}): ProductInfo {
  const family = familyOf(p.category.slug, p.category.parentSlug);
  const d = cleanDetails(p.details);
  const label = (id: FieldId | "benefits") => fieldLabel(family, id);
  const short = d.short_description ?? null;
  const description = p.description?.trim() || null;
  const size = d.size ?? (p.sizes?.length ? p.sizes.join(", ") : undefined);
  const facts: [string, string][] = [
    ...(p.brand ? [["Brand", p.brand] as [string, string]] : []),
    ["Category", p.category.name],
    ...(["product_type", "skin_type", "fragrance_type", "scent_notes", "suitable_for"] as const).filter((k) => d[k]).map((k) => [label(k), d[k]!] as [string, string]),
    ...(p.hair_texture ? [[label("hair_texture"), p.hair_texture] as [string, string]] : []),
    ...(p.hair_type ? [[label("hair_type"), p.hair_type] as [string, string]] : []),
    ...(size ? [[label("size"), size] as [string, string]] : []),
  ];
  const text = (t: string | null | undefined) => (t?.trim() ? t.trim() : null);
  const important = [
    ...(d.warnings ? [{ heading: label("warnings"), text: d.warnings }] : []),
    ...(d.important_info ? [{ heading: d.warnings ? label("important_info") : undefined, text: d.important_info }] : []),
  ];
  const sections: ProductInfo["sections"] = [
    ...(text(p.how_to_use) ? [{ id: "use" as const, label: label("how_to_use"), blocks: [{ text: text(p.how_to_use)! }] }] : []),
    ...(text(p.ingredients) ? [{ id: "ingredients" as const, label: family === "wellness" ? "Ingredients / Contents" : "Ingredients", blocks: [{ text: text(p.ingredients)! }] }] : []),
    ...(d.label_claims ? [{ id: "label" as const, label: label("label_claims"), blocks: [{ text: d.label_claims }] }] : []),
    ...(important.length ? [{ id: "important" as const, label: family === "wellness" ? "Warnings / Precautions" : "Important information", blocks: important }] : []),
  ];
  return {
    family,
    lead: short ?? description,
    benefits: p.benefits.map((b) => b.trim()).filter(Boolean),
    about: { text: short ? description : null, facts },
    sections,
  };
}
