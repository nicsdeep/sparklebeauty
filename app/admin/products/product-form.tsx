"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { Check, ChevronDown, ChevronLeft, ChevronRight, Eye, EyeOff, Info, Loader2, Plus, Search, Sparkles, Trash2 } from "lucide-react";
import { Badge, Button, Card, Field, cx, inputClass } from "@/components/ui";
import { PhotoManager } from "@/components/admin/photo-manager";
import { useCan } from "@/components/admin/perms";
import { Combobox } from "@/components/combobox";
import { stockText } from "@/components/product-result-row";
import { ProductImage } from "@/components/shop/product-image";
import { formatDateTime, kes } from "@/lib/format";
import { safeAction } from "@/lib/safe-action";
import { EXTRA_SECTIONS, FAMILIES, FIELDS, cleanDetails, familyFields, familyOf, fieldLabel, productInfo, type DetailKey, type FieldId, type SectionId } from "@/lib/product-details";
import { TAX_TYPES, type TaxType } from "@/lib/tax";
import { createProduct, updateProduct, writeDescription, type ProductInput } from "../actions";
import { NameSuggest } from "./name-suggest";

// Add / Edit Product as one guided journey (Nicholas, 2026-12-01; UX doctrine §2, §3, §13, §16, §17,
// §22): 1 Product · 2 Price & stock · 3 Details (optional) · 4 Review, with Back and Next. Each step
// shows only what that step needs; technical fields (VAT, SKU, barcode, reorder level) sit under
// "More settings" with defaults. Steps keep every value; the step is mirrored in ?step= (replaced, so
// browser Back leaves the page rather than walking steps). Next checks the step's own fields; Save
// checks everything and opens the step that needs attention. Editing can jump to any step and save
// from any step. admin_create_product() / admin_update_product() validate everything again.
// Unsaved work is kept in this browser until it is saved or discarded, so a crash, a dropped
// connection or a reload never loses it. Nothing saves to the database by itself: after a reload the
// details come back and one press of Save finishes, which can't create a duplicate.

type Category = { slug: string; name: string; parent: string | null };
export type ProductRow = ProductInput["variants"][number] & { onHand?: number };
export type ProductFormValues = Omit<ProductInput["product"], "option_type"> & { option_type: string };

const emptyRow = (): ProductRow => ({ option: "", option2: "", sku: "", barcode: "", retail: "", wholesale: "", stock: "0", reorder_level: "5", active: true });
// The option types the database functions support. Two-part types (colour + length / size) give each
// variant both values, e.g. "Natural Black · 18\"".
const OPTION_TYPES = [
  { value: "colour", label: "Colour", hint: "e.g. Natural Black" },
  { value: "length", label: "Length", hint: "e.g. 18\"" },
  { value: "shade", label: "Shade", hint: "e.g. 230 Natural Buff" },
  { value: "size", label: "Size / pack size", hint: "e.g. 100ml" },
  { value: "colour_length", label: "Colour + Length", hint: "e.g. Brown · 18\"" },
  { value: "colour_size", label: "Colour + Size", hint: "e.g. Rose · 50ml" },
];
/** The second part of a two-part option type, and where its values come from. */
const SECOND: Record<string, { label: string; values: string }> = { colour_length: { label: "Length", values: "length" }, colour_size: { label: "Size", values: "size" } };
const optionLabel = (kind: string, r: { option: string; option2?: string }) => (SECOND[kind] ? [r.option.trim(), (r.option2 ?? "").trim()].filter(Boolean).join(" · ") : r.option.trim());
export const EMPTY_PRODUCT: ProductFormValues = {
  name: "", category_slug: "", brand: "", description: "", images: [], is_featured: false, is_active: true,
  benefits: [], how_to_use: "", ingredients: "", option_type: "none", hair_texture: "", hair_type: "", tax_type: "B", details: {},
};
/** Option types that already give each option its own size, so the product-level Size field is hidden. */
const SIZED = new Set(["size", "colour_size"]);
/** Fields kept in products columns; the rest of a family's fields go in products.details. */
const COLUMN_FIELDS = new Set<FieldId>(["description", "how_to_use", "ingredients", "hair_texture", "hair_type"]);

const STEPS = [
  { id: "product", label: "Product", title: "What are you adding?", heading: "Product" },
  { id: "price", label: "Price", title: "Price and stock", heading: "Price and stock" },
  { id: "details", label: "Details", title: "Describe it (optional)", heading: "Details" },
  { id: "review", label: "Review", title: "Check and save", heading: "Review" },
] as const;
type StepId = (typeof STEPS)[number]["id"];
type Errors = Partial<Record<string, string>>;
const num = (v: string) => (v.trim() === "" ? NaN : Number(v));

/** Field-level checks; each key starts with the step it belongs to (product.*, price.*). */
function validate(p: ProductFormValues, rows: ProductRow[]): Errors {
  const e: Errors = {};
  if (!p.name.trim()) e["product.name"] = "Enter the product name";
  if (!p.category_slug) e["product.category"] = "Choose a category";
  const seen = new Set<string>();
  rows.forEach((r, i) => {
    if (p.option_type !== "none") {
      const second = SECOND[p.option_type];
      const o = optionLabel(p.option_type, r).toLowerCase();
      if (!r.option.trim()) e[`price.${i}.option`] = `Choose or type the ${second ? "colour" : p.option_type === "size" ? "size" : p.option_type}`;
      else if (second && !(r.option2 ?? "").trim()) e[`price.${i}.option2`] = `Choose the ${second.label.toLowerCase()}`;
      else if (seen.has(o)) e[`price.${i}.option`] = "This option is already listed";
      seen.add(o);
    }
    if (r.barcode && !/^[0-9A-Za-z-]{4,32}$/.test(r.barcode.trim())) e[`price.${i}.barcode`] = "Use 4–32 letters or digits";
    const retail = num(r.retail), wholesale = num(r.wholesale);
    if (!(retail > 0)) e[`price.${i}.retail`] = "Enter the retail price";
    if (!(wholesale > 0)) e[`price.${i}.wholesale`] = "Enter the wholesale price";
    else if (retail > 0 && wholesale > retail) e[`price.${i}.wholesale`] = "Wholesale price cannot exceed retail price";
    if (!r.id && (num(r.stock) < 0 || !Number.isInteger(num(r.stock)))) e[`price.${i}.stock`] = "Stock cannot be negative";
    if (num(r.reorder_level) < 0 || !Number.isInteger(num(r.reorder_level))) e[`price.${i}.reorder`] = "Reorder level cannot be negative";
  });
  return e;
}
const stepOf = (key: string) => key.split(".")[0] as StepId;
/** Wholesale follows retail on every option ("Same as retail"). */
const allSame = (rows: ProductRow[]) => rows.length > 0 && rows.every((r) => r.retail !== "" && r.wholesale === r.retail);

type Draft = { p: ProductFormValues; rows: ProductRow[]; same: boolean; base: string; at: number };

export function ProductForm({ categories, brands, optionValues, initial = EMPTY_PRODUCT, initialRows, edit, created, notice }: {
  categories: Category[];
  brands: string[];
  /** Option values already used in the catalogue, by option type, for the searchable pickers. */
  optionValues: Record<string, string[]>;
  initial?: ProductFormValues;
  initialRows?: ProductRow[];
  edit?: { id: string; slug: string };
  /** Just added: the edit page opened after Add Product saved. */
  created?: boolean;
  /** Shown beside the title, e.g. "Hidden from the shop". */
  notice?: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  // The open step: local state (switches instantly), mirrored into ?step= so a refresh reopens it.
  const [step, setStep] = useState<StepId>(() => (STEPS.find((s) => s.id === params.get("step"))?.id ?? "product") as StepId);
  // Adding moves forward one step at a time; earlier steps (and any step when editing) can be opened directly.
  const [reached, setReached] = useState(() => (edit ? STEPS.length - 1 : STEPS.findIndex((s) => s.id === step)));
  const [p, setP] = useState(initial);
  const [rows, setRows] = useState<ProductRow[]>(initialRows ?? [emptyRow()]);
  const [tried, setTried] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [saved, setSaved] = useState(!!created);
  const [justCreated, setJustCreated] = useState(!!created);
  const [pending, start] = useTransition();
  const [baseline, setBaseline] = useState(() => JSON.stringify([initial, initialRows ?? [emptyRow()]]));
  const [variantQuery, setVariantQuery] = useState("");
  const [previewRow, setPreviewRow] = useState(0);
  // "Same as retail": on when an existing product already has wholesale equal to retail everywhere.
  const initialSame = !!initialRows && allSame(initialRows);
  const [sameWholesale, setSameWholesale] = useState(initialSame);
  const leaving = useRef(false);
  const top = useRef<HTMLFormElement>(null);
  // The browser copy of unsaved work: per product, or one for Add Product.
  const draftKey = `sparkle-product-draft:${edit?.id ?? "new"}`;
  const [draftLoaded, setDraftLoaded] = useState(false);
  const [restoredAt, setRestoredAt] = useState<number | null>(null);
  const dropDraft = () => { try { localStorage.removeItem(draftKey); } catch { /* storage unavailable */ } };

  const parents = categories.filter((c) => !c.parent);
  const categoryOptions = parents.flatMap((c) => {
    const kids = categories.filter((k) => k.parent === c.slug);
    return kids.length ? kids.map((k) => ({ value: k.slug, label: k.name, hint: c.name })) : [{ value: c.slug, label: c.name }];
  });
  const categoryName = categoryOptions.find((c) => c.value === p.category_slug)?.label ?? "";
  // The category decides which details step 3 offers and the shop shows (lib/product-details.ts).
  const family = familyOf(p.category_slug, categories.find((c) => c.slug === p.category_slug)?.parent);
  const isHair = family === "hair";
  const keepFields = useMemo(() => {
    const f = familyFields(family) as Set<string>;
    if (SIZED.has(p.option_type)) f.delete("size");
    return f;
  }, [family, p.option_type]);
  // Sections the person opened or closed themselves. Until then "basic" is open, and in Edit so is
  // every section that already holds something, so nothing the shop shows is hidden in the form.
  const nameBox = useRef<HTMLInputElement>(null);
  const [sectionChoice, setSectionChoice] = useState<Partial<Record<SectionId, boolean>>>({});
  const set = (patch: Partial<ProductFormValues>) => { setP((v) => ({ ...v, ...patch })); setSaved(false); };
  const setRow = (i: number, patch: Partial<ProductRow>) => { setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r))); setSaved(false); };
  const existing = rows.filter((r) => r.id).length;
  const hasOptions = p.option_type !== "none";
  // Ticked stays ticked while every wholesale price follows its retail price (also before any is typed).
  const same = sameWholesale && rows.every((r) => r.wholesale === r.retail);
  const benefits = [0, 1, 2].map((i) => p.benefits[i] ?? "");
  const errors = useMemo(() => validate(p, rows), [p, rows]);
  // Messages show after Next or Save is pressed; wholesale above retail shows as soon as it's typed.
  const err = (key: string) => (tried || /exceed/.test(errors[key] ?? "") ? errors[key] : undefined);
  const stepErrors = (id: StepId) => Object.keys(errors).some((k) => stepOf(k) === id);
  const dirty = JSON.stringify([p, rows]) !== baseline;
  const index = STEPS.findIndex((s) => s.id === step);
  const last = index === STEPS.length - 1;

  // Bring back unsaved work after a reload or crash. An edit is restored only if the saved product
  // hasn't changed since (same starting point); otherwise the copy is out of date and dropped.
  useEffect(() => {
    try {
      const d = JSON.parse(localStorage.getItem(draftKey) ?? "null") as Draft | null;
      if (d && d.base === baseline) {
        setP({ ...EMPTY_PRODUCT, ...d.p, details: d.p.details ?? {} }); setRows(d.rows); setSameWholesale(d.same); setRestoredAt(d.at); setSaved(false); setJustCreated(false);
        setReached(STEPS.length - 1);
      } else if (d) localStorage.removeItem(draftKey);
    } catch { /* storage unavailable or unreadable: start fresh */ }
    setDraftLoaded(true);
    // Once, on opening the form.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!draftLoaded || leaving.current) return;
    try {
      if (dirty) localStorage.setItem(draftKey, JSON.stringify({ p, rows, same: sameWholesale, base: baseline, at: Date.now() } satisfies Draft));
      else localStorage.removeItem(draftKey);
    } catch { /* storage unavailable */ }
  }, [draftLoaded, dirty, p, rows, sameWholesale, baseline, draftKey]);
  // "Product added" belongs to this visit only: drop ?created=1 so a reload doesn't show it again.
  useEffect(() => {
    if (!created) return;
    const next = new URLSearchParams(window.location.search);
    next.delete("created");
    window.history.replaceState(window.history.state, "", `${pathname}${next.size ? `?${next}` : ""}`);
  }, [created, pathname]);

  function goStep(id: StepId) {
    setStep(id);
    setReached((r) => Math.max(r, STEPS.findIndex((s) => s.id === id)));
    const next = new URLSearchParams(window.location.search);
    if (id === "product") next.delete("step"); else next.set("step", id);
    window.history.replaceState(window.history.state, "", `${pathname}${next.size ? `?${next}` : ""}`);
    top.current?.scrollIntoView({ block: "start" });
  }

  /** Next: this step's own fields must be right before moving on. */
  function next() {
    if (stepErrors(step)) { setTried(true); return; }
    setTried(false);
    goStep(STEPS[index + 1].id);
  }

  // Unsaved work: the browser asks before closing or reloading; in-app links ask first (doctrine §13).
  useEffect(() => {
    if (!dirty) return;
    const beforeUnload = (e: BeforeUnloadEvent) => { if (!leaving.current) { e.preventDefault(); e.returnValue = ""; } };
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement).closest("a");
      if (!a || leaving.current || a.target === "_blank" || e.defaultPrevented || e.metaKey || e.ctrlKey) return;
      const href = a.getAttribute("href") ?? "";
      if (!href.startsWith("/") || href.startsWith(`${pathname}?`) || href === pathname) return;
      if (!window.confirm("Leave without saving? Your changes to this product will be lost.")) { e.preventDefault(); e.stopPropagation(); }
      else { leaving.current = true; try { localStorage.removeItem(draftKey); } catch { /* storage unavailable */ } }
    };
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", onClick, true);
    return () => { window.removeEventListener("beforeunload", beforeUnload); document.removeEventListener("click", onClick, true); };
  }, [dirty, pathname, draftKey]);

  function discard() {
    if (dirty && !window.confirm(edit ? "Discard your changes to this product?" : "Cancel adding this product? What you entered will be lost.")) return;
    leaving.current = true;
    dropDraft(); setRestoredAt(null);
    if (edit) { setP(initial); setRows(initialRows ?? [emptyRow()]); setSameWholesale(initialSame); setTried(false); leaving.current = false; }
    else router.push("/admin/products");
  }

  /** Throws away the brought-back details and returns to how the form opened. */
  function startOver() {
    dropDraft(); setRestoredAt(null);
    setP(initial); setRows(initialRows ?? [emptyRow()]); setSameWholesale(initialSame); setTried(false); setServerError(null);
    if (!edit) { setReached(0); goStep("product"); }
  }

  function save() {
    setTried(true); setServerError(null);
    const first = Object.keys(errors)[0];
    if (first) { goStep(stepOf(first)); return; }
    // Only the chosen category's fields are saved; details typed under another category are dropped.
    // Description, benefits, how to use and ingredients are always kept (step 3 shows them whenever they hold anything).
    const product = {
      ...p, benefits: p.benefits.map((b) => b.trim()).filter(Boolean),
      hair_texture: isHair ? p.hair_texture : "", hair_type: isHair ? p.hair_type : "",
      details: cleanDetails(p.details, keepFields),
    };
    const variants = (p.option_type === "none" ? rows.slice(0, Math.max(1, existing)) : rows)
      .map(({ onHand: _onHand, ...r }) => ({ ...r, option: p.option_type === "none" ? "" : r.option }));
    start(async () => {
      // safeAction: a request that never completes shows a message instead of crashing the page.
      if (edit) {
        const res = await safeAction(() => updateProduct(edit.id, { product, variants }, initial.images));
        if (!res.ok) return setServerError(res.error);
        setSaved(true); setTried(false); setJustCreated(false); setRestoredAt(null);
        setBaseline(JSON.stringify([p, rows]));
        router.refresh();
      } else {
        const res = await safeAction(() => createProduct({ product, variants }));
        if (!res.ok) return setServerError(res.error);
        leaving.current = true;
        dropDraft();
        router.push(`/admin/products/${res.data.id}/edit?created=1`);
      }
    });
  }

  /** Switches between one item and options. Saved options stay; unsaved extra rows go when choosing one item. */
  function chooseOptions(kind: string) {
    set({ option_type: kind });
    if (kind === "none") setRows((r) => r.slice(0, Math.max(1, existing)));
  }
  function setRetail(i: number, v: string) { setRow(i, { retail: v, ...(same ? { wholesale: v } : {}) }); }
  function toggleSame(on: boolean) {
    setSameWholesale(on);
    if (on) { setRows((rs) => rs.map((r) => ({ ...r, wholesale: r.retail }))); setSaved(false); }
  }

  const visibleRows = rows.map((r, i) => ({ r, i })).filter(({ r }) => !variantQuery.trim() || `${r.option} ${r.option2 ?? ""} ${r.sku}`.toLowerCase().includes(variantQuery.trim().toLowerCase()));
  const label = (r: ProductRow, i: number) => (hasOptions ? optionLabel(p.option_type, r) || `Option ${i + 1}` : "Single item");
  const pr = rows[Math.min(previewRow, rows.length - 1)] ?? rows[0];
  const previewStock = pr ? (pr.id ? pr.onHand ?? 0 : Math.max(0, num(pr.stock) || 0)) : 0;
  const stock = stockText(previewStock, previewStock > 0 && previewStock <= (num(pr?.reorder_level ?? "0") || 0));
  const prices = rows.map((r) => num(r.retail)).filter((n) => n > 0);
  const priceText = !prices.length ? "–" : Math.min(...prices) === Math.max(...prices) ? kes(prices[0]) : `${kes(Math.min(...prices))} – ${kes(Math.max(...prices))}`;
  const stockTotal = rows.reduce((t, r) => t + (r.id ? r.onHand ?? 0 : Math.max(0, num(r.stock) || 0)), 0);

  /** A number field with its message underneath. */
  // A saved option's price changes only with the price permission (the database refuses it too).
  const can = useCan();
  const priceLocked = (r: ProductRow) => !!r.id && !can("products.price");
  const numberField = (key: string, fieldLabel: string, value: string, onChange: (v: string) => void, opts: { whole?: boolean; disabled?: boolean } = {}) => (
    <div>
      <Field label={fieldLabel}>
        <input type="number" min={0} step={opts.whole ? "1" : "any"} inputMode={opts.whole ? "numeric" : "decimal"} value={value} onChange={(e) => onChange(e.target.value)} disabled={opts.disabled}
          aria-invalid={!!err(key)} className={cx(inputClass, "tabular-nums disabled:bg-surface disabled:text-ink-muted", err(key) && "border-rose-fg")} />
      </Field>
      {err(key) && <p className="mt-1 text-xs text-rose-fg">{err(key)}</p>}
    </div>
  );
  /** Stock for one option: opening stock when new; on hand with a link to Inventory once saved. */
  const stockField = (r: ProductRow, i: number) => (r.id ? (
    <div>
      <p className="mb-1.5 text-sm font-semibold">In stock</p>
      <p className="flex h-11 items-center gap-3 tabular-nums"><strong>{r.onHand ?? 0}</strong>
        <Link href={`/admin/inventory?q=${encodeURIComponent(r.sku)}`} className="text-sm font-semibold text-brand-700">Adjust in Inventory</Link></p>
    </div>
  ) : numberField(`price.${i}.stock`, "Stock you have now", r.stock, (v) => setRow(i, { stock: v }), { whole: true }));
  /** SKU, barcode and reorder level: rarely needed, so folded away unless one needs attention. */
  const rowMore = (r: ProductRow, i: number) => {
    const attention = !!(err(`price.${i}.barcode`) || err(`price.${i}.reorder`));
    return (
      <details className="group rounded-xl border border-line px-3 py-2" open={attention || undefined}>
        <summary className="cursor-pointer text-sm font-semibold text-ink-muted">More settings <span className="font-normal">(code, barcode, low-stock alert)</span></summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <Field label="Product code (SKU)"><input value={r.sku} onChange={(e) => setRow(i, { sku: e.target.value })} placeholder={r.id ? undefined : "Made for you if empty"} className={cx(inputClass, "font-mono text-sm")} /></Field>
          <div>
            <Field label="Barcode"><input value={r.barcode ?? ""} onChange={(e) => setRow(i, { barcode: e.target.value })} placeholder="Optional" inputMode="numeric"
              aria-invalid={!!err(`price.${i}.barcode`)} className={cx(inputClass, "font-mono text-sm", err(`price.${i}.barcode`) && "border-rose-fg")} /></Field>
            {err(`price.${i}.barcode`) && <p className="mt-1 text-xs text-rose-fg">{err(`price.${i}.barcode`)}</p>}
          </div>
          {numberField(`price.${i}.reorder`, "Alert when stock is at", r.reorder_level, (v) => setRow(i, { reorder_level: v }), { whole: true })}
        </div>
      </details>
    );
  };

  // Step 3: the category's sections, plus any section that already holds something from before.
  const valueOf = (f: FieldId | "benefits"): string => {
    if (f === "benefits") return benefits.join("");
    if (COLUMN_FIELDS.has(f)) return p[f as "description"] ?? "";
    return p.details[f as DetailKey] ?? "";
  };
  const hasValue = (f: FieldId | "benefits") => valueOf(f).trim() !== "";
  const sections = [
    ...FAMILIES[family].sections.map((sec) => ({ ...sec, fields: sec.fields.filter((f) => keepFields.has(f)) })).filter((sec) => sec.fields.length),
    ...EXTRA_SECTIONS.filter((x) => !FAMILIES[family].sections.some((sec) => sec.id === x.id) && x.fields.some(hasValue)),
  ];
  // "Write with AI": offers a short description and "About this product" from what is typed so far.
  const [writing, setWriting] = useState(false);
  const [writeNote, setWriteNote] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  async function writeWords() {
    setWriting(true); setWriteNote(null);
    const facts = Object.fromEntries([...keepFields].filter((f) => f !== "benefits").map((f) => [f, valueOf(f as FieldId)]));
    const res = await safeAction(() => writeDescription({ name: p.name, brand: p.brand, category_slug: p.category_slug, facts: { ...facts, benefits: benefits.filter(Boolean).join("; ") } }));
    setWriting(false);
    if (!res.ok) { setWriteNote({ tone: "error", text: res.error }); return; }
    set({ description: res.data.description, details: { ...p.details, short_description: res.data.short_description } });
    setWriteNote({ tone: "ok", text: "Written by AI from what you typed. Read it, correct anything that is not true of this product, then save." });
  }
  const sectionOpen = (sec: { id: SectionId; fields: (FieldId | "benefits")[] }) => sectionChoice[sec.id] ?? (sec.id === "basic" || (!!edit && sec.fields.some(hasValue)));
  const toggleSection = (sec: { id: SectionId; fields: (FieldId | "benefits")[] }) => setSectionChoice((c) => ({ ...c, [sec.id]: !sectionOpen(sec) }));
  const setField = (f: FieldId, v: string) => (COLUMN_FIELDS.has(f) ? set({ [f]: v } as Partial<ProductFormValues>) : set({ details: { ...p.details, [f]: v } }));
  /** One step 3 field, labelled for the category (e.g. "Pack size" for Health & Wellness). */
  const fieldInput = (f: FieldId | "benefits") => {
    if (f === "benefits") return (
      <div>
        <p className="mb-1.5 text-sm font-semibold">{fieldLabel(family, "benefits")} <span className="font-normal text-ink-muted">(up to 3)</span></p>
        <div className="grid gap-2 sm:grid-cols-3">
          {benefits.map((b, i) => (
            <input key={i} value={b} maxLength={80} aria-label={`${fieldLabel(family, "benefits")} ${i + 1}`} onChange={(e) => { const nextB = [...benefits]; nextB[i] = e.target.value; set({ benefits: nextB }); }} className={inputClass}
              placeholder={family === "wellness" ? ["As on the label", "", ""][i] : ["e.g. Deeply moisturises", "e.g. Long-lasting", "e.g. Easy to use"][i]} />
          ))}
        </div>
      </div>
    );
    const spec = FIELDS[f];
    const value = valueOf(f);
    return (
      <Field label={fieldLabel(family, f)}>
        {spec.long
          ? <textarea value={value} maxLength={spec.max} onChange={(e) => setField(f, e.target.value)} rows={f === "description" ? 4 : 3} className={cx(inputClass, "h-auto py-3")} placeholder={spec.placeholder} />
          : <input value={value} maxLength={spec.max} onChange={(e) => setField(f, e.target.value)} className={inputClass} placeholder={spec.placeholder} />}
      </Field>
    );
  };
  // What the shop's product page will show, from the same rules the page uses.
  const sizes = SIZED.has(p.option_type) ? rows.filter((r) => r.active).map((r) => (p.option_type === "size" ? r.option : r.option2 ?? "").trim()).filter(Boolean) : [];
  const info = productInfo({
    category: { slug: p.category_slug, name: categoryName, parentSlug: categories.find((c) => c.slug === p.category_slug)?.parent ?? null },
    brand: p.brand.trim() || null, description: p.description, benefits, how_to_use: p.how_to_use, ingredients: p.ingredients,
    details: cleanDetails(p.details, keepFields), hair_texture: isHair ? p.hair_texture : null, hair_type: isHair ? p.hair_type : null, sizes: [...new Set(sizes)],
  });

  const preview = (
    <Card className="p-4">
      <p className="mb-3 flex items-center gap-2 text-sm font-semibold"><Eye className="size-4 text-ink-muted" /> Shop card</p>
      <div className="flex gap-3">
        <span className="size-20 shrink-0"><ProductImage category={p.category_slug || "hair"} name={p.name || "Product"} image={p.images[0]} size="sm" className="rounded-lg" /></span>
        <div className="min-w-0">
          <p className="line-clamp-2 font-semibold leading-snug">{p.name || <span className="text-ink-muted">Product name</span>}</p>
          {p.brand && <p className="text-sm text-ink-muted">{p.brand}</p>}
          {hasOptions && pr?.option && <p className="text-sm">{optionLabel(p.option_type, pr)}</p>}
          <p className="mt-1 text-lg font-bold text-brand-700 tabular-nums">{num(pr?.retail ?? "") > 0 ? kes(num(pr!.retail)) : "KES –"}</p>
          <p className={cx("text-xs font-medium", stock.className)}>{stock.text}</p>
        </div>
      </div>
      {rows.length > 1 && (
        <label className="mt-3 block text-xs text-ink-muted">Show option
          <select value={previewRow} onChange={(e) => setPreviewRow(Number(e.target.value))} className={cx(inputClass, "mt-1 h-9 text-sm")}>
            {rows.map((r, i) => <option key={i} value={i}>{label(r, i)}</option>)}
          </select>
        </label>
      )}
    </Card>
  );

  /** A small version of the shop's product page: the same sections, in the same order, only those with content. */
  const pagePreview = (
    <Card className="p-4">
      <p className="mb-3 flex items-center gap-2 text-sm font-semibold"><Eye className="size-4 text-ink-muted" /> Product page</p>
      <p className="text-xs font-bold uppercase tracking-wider text-brand-700">{[p.brand, categoryName].filter(Boolean).join(" · ")}</p>
      <p className="mt-0.5 font-bold leading-snug">{p.name || <span className="text-ink-muted">Product name</span>}</p>
      {info.lead && <p className="mt-1 line-clamp-2 text-sm text-ink-muted">{info.lead}</p>}
      <p className="mt-1 font-bold text-brand-700 tabular-nums">{num(pr?.retail ?? "") > 0 ? kes(num(pr!.retail)) : "KES –"}</p>
      {info.benefits.length > 0 && (
        <ul className="mt-2 space-y-0.5 text-xs">{info.benefits.map((b) => <li key={b} className="flex items-center gap-1.5"><Check className="size-3.5 text-brand-600" aria-hidden />{b}</li>)}</ul>
      )}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {["About this product", ...info.sections.map((x) => x.label)].map((t) => <span key={t} className="rounded-full bg-surface px-2.5 py-1 text-xs font-semibold">{t}</span>)}
      </div>
      {info.about.facts.length > 0 && (
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs">
          {info.about.facts.map(([k, v]) => <div key={k} className="contents"><dt className="text-ink-muted">{k}</dt><dd className="min-w-0 break-words">{v}</dd></div>)}
        </dl>
      )}
    </Card>
  );

  /** One line of the Review summary, with a way back to the step that holds it. */
  const summary = (id: StepId, items: [string, ReactNode][]) => (
    <div className="border-b border-line py-3 last:border-0">
      <div className="mb-1 flex items-center justify-between gap-3">
        <p className="font-semibold">{STEPS.find((s) => s.id === id)!.heading}</p>
        <button type="button" onClick={() => goStep(id)} className="text-sm font-semibold text-brand-700">Change</button>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        {items.map(([k, v]) => <div key={k} className="contents"><dt className="text-ink-muted">{k}</dt><dd className="min-w-0 break-words">{v}</dd></div>)}
      </dl>
    </div>
  );

  return (
    <form ref={top} onSubmit={(e) => { e.preventDefault(); if (last || edit) save(); else next(); }} className="mx-auto max-w-3xl scroll-mt-24 space-y-5" noValidate>
      <div>
        <nav className="flex items-center gap-1 text-sm text-ink-muted" aria-label="Breadcrumb">
          <Link href="/admin/products" className="hover:text-ink">Products</Link><ChevronRight className="size-4" />
          <span className="truncate text-ink">{edit ? initial.name : "Add Product"}</span>
        </nav>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-bold">{edit ? `Edit ${initial.name}` : "Add Product"}</h1>
          <div className="flex items-center gap-2">
            {notice}
            {(!edit || dirty) && <button type="button" onClick={discard} className="text-sm font-semibold text-ink-muted hover:text-ink">{edit ? "Discard changes" : "Cancel"}</button>}
          </div>
        </div>

        {/* Where you are: four numbered steps that fit any screen. */}
        <ol className="mt-4 grid grid-cols-4 gap-1" aria-label="Steps">
          {STEPS.map((s, i) => {
            const done = i < index;
            const open = i <= reached;
            return (
              <li key={s.id} className="min-w-0">
                <button type="button" disabled={!open} onClick={() => goStep(s.id)} aria-current={s.id === step ? "step" : undefined}
                  className="flex w-full flex-col items-center gap-1 text-center disabled:cursor-default">
                  <span className={cx("h-1.5 w-full rounded-full", i <= index ? "bg-brand-600" : "bg-line")} />
                  <span className={cx("flex items-center gap-1 text-xs font-semibold", s.id === step ? "text-brand-700" : open ? "text-ink" : "text-ink-muted")}>
                    {done && !stepErrors(s.id) ? <Check className="size-3.5" /> : <span>{i + 1}</span>}{s.label}
                    {tried && stepErrors(s.id) && <span className="size-1.5 rounded-full bg-rose-fg" aria-label="needs attention" />}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>

        {serverError && <p className="mt-3 rounded-lg bg-rose-bg px-3 py-2 text-sm text-rose-fg" role="alert">{serverError}</p>}
        {saved && !dirty && (
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-mint-bg px-3 py-2 text-sm font-semibold text-mint-fg" role="status">
            <span className="flex items-center gap-2"><Check className="size-4 shrink-0" />
              {justCreated ? "Product added. It's now in the shop, POS and inventory." : "Saved. The shop, POS and inventory show the changes now."}</span>
            {/* Same tab, so the phone's Back button returns here. */}
            {edit && p.is_active && <Link href={`/product/${edit.slug}`} className="ml-auto inline-flex items-center gap-1 underline">View in shop <ChevronRight className="size-4" aria-hidden /></Link>}
          </div>
        )}
        {restoredAt && dirty && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-info-bg px-3 py-2 text-sm text-info-fg" role="status">
            <span>Your unsaved details from {formatDateTime(new Date(restoredAt))} were brought back.</span>
            <button type="button" onClick={startOver} className="font-semibold underline">Start over</button>
          </div>
        )}
      </div>

      <Card className="p-5">
        <h2 className="mb-4 text-lg font-bold">{edit ? STEPS[index].heading : STEPS[index].title}</h2>

        {step === "product" && (
          <div className="space-y-4">
            <div>
              <Field label="Product name *">
                <input ref={nameBox} value={p.name} onChange={(e) => set({ name: e.target.value })} aria-invalid={!!err("product.name")} className={cx(inputClass, err("product.name") && "border-rose-fg")} placeholder="e.g. Body Wave Lace Front Wig" autoComplete="off" />
              </Field>
              <NameSuggest typed={p.name} exceptId={edit?.id} onPick={(name) => {
                set({ name });
                // Back in the box, at the end of the name, ready to add a size or a colour.
                requestAnimationFrame(() => { nameBox.current?.focus(); nameBox.current?.setSelectionRange(name.length, name.length); });
              }} />
              {err("product.name") && <p className="mt-1 text-xs text-rose-fg">{err("product.name")}</p>}
            </div>
            <Combobox variant="form" label="Category" required value={p.category_slug} onChange={(v) => set({ category_slug: v })} allLabel="Choose category" options={categoryOptions} error={err("product.category")} />
            <Combobox variant="form" label="Brand (optional)" value={p.brand} onChange={(v) => set({ brand: v })} allLabel="Choose or type brand" allowCustom
              options={brands.map((b) => ({ value: b, label: b }))} />
            <div>
              <p className="mb-1.5 text-sm font-semibold">Photos</p>
              <PhotoManager photos={p.images} onChange={(images) => set({ images })} folder={edit ? `products/${edit.slug}` : "products/new"} />
            </div>
          </div>
        )}

        {step === "price" && (
          <div className="space-y-5">
            <div>
              <p className="mb-2 text-sm font-semibold">Does it come in different colours, lengths or sizes?</p>
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Options">
                {[{ on: false, text: "No, one item" }, { on: true, text: "Yes, it has options" }].map(({ on, text }) => (
                  <button key={text} type="button" role="radio" aria-checked={hasOptions === on} onClick={() => chooseOptions(on ? (hasOptions ? p.option_type : "colour") : "none")}
                    className={cx("rounded-xl border px-3 py-3 text-sm font-semibold transition", hasOptions === on ? "border-brand-600 bg-brand-50 text-brand-700" : "border-line bg-white hover:border-ink/30")}>
                    {text}
                  </button>
                ))}
              </div>
            </div>

            {hasOptions && (
              <div>
                <p className="mb-2 text-sm font-semibold">What changes between them?</p>
                <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Options by">
                  {OPTION_TYPES.map((o) => (
                    <button key={o.value} type="button" role="radio" aria-checked={p.option_type === o.value} onClick={() => chooseOptions(o.value)}
                      className={cx("rounded-full border px-3.5 py-1.5 text-sm font-semibold transition", p.option_type === o.value ? "border-ink bg-ink text-white" : "border-line bg-white hover:border-ink/30")}>
                      {o.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <label className="flex items-center gap-2.5 text-sm font-semibold">
              <input type="checkbox" checked={same} onChange={(e) => toggleSame(e.target.checked)} disabled={rows.some(priceLocked)} className="size-5 accent-brand-600" /> Wholesale price is the same as retail
            </label>
            {rows.some(priceLocked) && <p className="rounded-xl bg-surface px-3 py-2 text-sm text-ink-muted">Prices of saved options can be changed by a manager. You can still edit everything else.</p>}

            {!hasOptions && rows[0] && (
              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  {numberField("price.0.retail", "Retail price (KES)", rows[0].retail, (v) => setRetail(0, v), { disabled: priceLocked(rows[0]) })}
                  {!same && numberField("price.0.wholesale", "Wholesale price (KES)", rows[0].wholesale, (v) => setRow(0, { wholesale: v }), { disabled: priceLocked(rows[0]) })}
                  {stockField(rows[0], 0)}
                </div>
                {rowMore(rows[0], 0)}
              </div>
            )}

            {hasOptions && (
              <div className="space-y-3">
                {rows.length > 8 && (
                  <div className="relative max-w-xs">
                    <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" />
                    <input value={variantQuery} onChange={(e) => setVariantQuery(e.target.value)} placeholder="Find an option" className={cx(inputClass, "h-10 pl-9 text-sm")} />
                  </div>
                )}
                {visibleRows.map(({ r, i }) => (
                  <div key={r.id ?? `new-${i}`} className={cx("space-y-3 rounded-xl border border-line p-4", !r.active && "bg-surface/70")}>
                    <div className="flex items-center justify-between gap-2">
                      <p className="flex items-center gap-2 font-semibold">Option {i + 1}
                        {r.id ? (r.active ? null : <Badge tone="amber">Hidden</Badge>) : <Badge tone="brand">New</Badge>}</p>
                      {r.id ? (
                        <button type="button" onClick={() => setRow(i, { active: !r.active })} className="inline-flex items-center gap-1 text-sm font-semibold text-ink-muted hover:text-ink">
                          {r.active ? <><EyeOff className="size-4" /> Hide</> : <><Eye className="size-4" /> Show</>}
                        </button>
                      ) : rows.length > 1 && (
                        <button type="button" onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))} aria-label={`Remove option ${i + 1}`} className="inline-flex items-center gap-1 text-sm font-semibold text-rose-fg"><Trash2 className="size-4" /> Remove</button>
                      )}
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Combobox variant="form" label={SECOND[p.option_type] ? "Colour" : OPTION_TYPES.find((o) => o.value === p.option_type)?.label ?? "Option"} value={r.option} onChange={(v) => setRow(i, { option: v })} allowCustom allLabel="Choose or type"
                        options={(optionValues[SECOND[p.option_type] ? "colour" : p.option_type] ?? []).map((v) => ({ value: v, label: v }))} error={err(`price.${i}.option`)} />
                      {SECOND[p.option_type] && (
                        <Combobox variant="form" label={SECOND[p.option_type].label} value={r.option2 ?? ""} onChange={(v) => setRow(i, { option2: v })} allowCustom allLabel="Choose or type"
                          options={(optionValues[SECOND[p.option_type].values] ?? []).map((v) => ({ value: v, label: v }))} error={err(`price.${i}.option2`)} />
                      )}
                      {numberField(`price.${i}.retail`, "Retail price (KES)", r.retail, (v) => setRetail(i, v), { disabled: priceLocked(r) })}
                      {!same && numberField(`price.${i}.wholesale`, "Wholesale price (KES)", r.wholesale, (v) => setRow(i, { wholesale: v }), { disabled: priceLocked(r) })}
                      {stockField(r, i)}
                    </div>
                    {rowMore(r, i)}
                  </div>
                ))}
                {rows.length < 20 && (
                  <Button type="button" variant="secondary" size="sm" onClick={() => setRows((rs) => [...rs, { ...emptyRow(), reorder_level: rs[rs.length - 1]?.reorder_level ?? "5" }])}><Plus className="size-4" /> Add another option</Button>
                )}
                <p className="text-xs text-ink-muted">Up to 20 options. Options that have sold can&apos;t be removed; hide them instead.</p>
              </div>
            )}

            <p className="text-xs text-ink-muted">Prices include VAT, as on the shelf. The wholesale price applies automatically from 10 units of the same product.</p>
            <details className="rounded-xl border border-line px-3 py-2">
              <summary className="cursor-pointer text-sm font-semibold text-ink-muted">VAT: {p.tax_type} · {TAX_TYPES[p.tax_type as TaxType]}</summary>
              <div className="mt-3">
                <Field label="VAT (KRA tax type)" hint="Most products are standard-rated (VAT 16%). Change only if KRA rates this product differently.">
                  <select value={p.tax_type} onChange={(e) => set({ tax_type: e.target.value as TaxType })} className={inputClass}>
                    {(Object.keys(TAX_TYPES) as TaxType[]).map((t) => <option key={t} value={t}>{t} · {TAX_TYPES[t]}</option>)}
                  </select>
                </Field>
              </div>
            </details>
          </div>
        )}

        {step === "details" && (
          <div className="space-y-3">
            <p className="text-sm text-ink-muted">Shown on the product&apos;s page in the shop. Every field is optional; anything left empty won&apos;t show.
              {categoryName && <> These are the details for <strong className="text-ink">{categoryName}</strong>.</>}</p>
            {FAMILIES[family].note && (
              <p className="flex gap-2 rounded-lg bg-amber-bg px-3 py-2 text-sm text-amber-fg"><Info className="mt-0.5 size-4 shrink-0" aria-hidden /> {FAMILIES[family].note}</p>
            )}
            {sections.map((sec) => {
              const filled = sec.fields.filter(hasValue).length;
              const open = sectionOpen(sec);
              return (
                <div key={sec.id} className="rounded-xl border border-line">
                  <button type="button" aria-expanded={open} aria-controls={`section-${sec.id}`} onClick={() => toggleSection(sec)}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left">
                    <span className="font-semibold">{sec.title}</span>
                    <span className="flex items-center gap-2 text-sm text-ink-muted">
                      {filled ? <Badge tone="mint">{filled === 1 && sec.fields.length === 1 ? "Added" : `${filled} added`}</Badge> : "Optional"}
                      <ChevronDown className={cx("size-4 transition-transform", open && "rotate-180")} aria-hidden />
                    </span>
                  </button>
                  {open && (
                    <div id={`section-${sec.id}`} className="grid gap-4 border-t border-line p-4 sm:grid-cols-2">
                      {sec.id === "basic" && family !== "wellness" && (
                        <div className="space-y-2 sm:col-span-2">
                          <Button type="button" variant="secondary" size="sm" onClick={writeWords} disabled={writing || p.name.trim().length < 3 || !p.category_slug}>
                            {writing ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />} {writing ? "Writing…" : hasValue("description") ? "Write again with AI" : "Write with AI"}
                          </Button>
                          {writeNote && <p role={writeNote.tone === "error" ? "alert" : "status"} className={cx("text-sm", writeNote.tone === "error" ? "text-rose-fg" : "text-ink-muted")}>{writeNote.text}</p>}
                        </div>
                      )}
                      {sec.fields.map((f) => <div key={f} className={cx((f === "benefits" || FIELDS[f as FieldId]?.long || f === "short_description") && "sm:col-span-2")}>{fieldInput(f)}</div>)}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {step === "review" && (
          <div className="space-y-5">
            <div>
              {summary("product", [["Name", p.name || "–"], ["Category", categoryName || "–"], ...(p.brand ? [["Brand", p.brand] as [string, ReactNode]] : []),
                ["Photos", p.images.length ? (
                  <span className="flex flex-wrap gap-1.5">
                    {p.images.map((src, i) => (
                      <span key={src} className={cx("relative size-12 overflow-hidden rounded-lg border", i === 0 ? "border-brand-600" : "border-line")}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={src} alt="" className="size-full object-cover" />
                        {i === 0 && <span className="absolute inset-x-0 bottom-0 bg-brand-600 text-center text-[9px] font-bold text-white">MAIN</span>}
                      </span>
                    ))}
                  </span>
                ) : "None yet"]])}
              {summary("price", [
                ...(hasOptions ? [["Options", `${rows.length} (${OPTION_TYPES.find((o) => o.value === p.option_type)?.label.toLowerCase()})`] as [string, ReactNode]] : []),
                ["Retail", priceText],
                ["Wholesale", same ? "Same as retail" : rows.length === 1 && num(rows[0].wholesale) > 0 ? kes(num(rows[0].wholesale)) : hasOptions ? "Set per option" : "–"],
                ["Stock", stockTotal],
                ["VAT", `${p.tax_type} · ${TAX_TYPES[p.tax_type as TaxType]}`],
              ])}
              {/* Each option with its own code, barcode, prices and stock. */}
              <div className="-mx-1 overflow-x-auto pb-2">
                <table className="w-full min-w-[520px] text-sm">
                  <thead className="text-left text-xs text-ink-muted">
                    <tr><th className="px-1 py-1.5 font-medium">{hasOptions ? "Option" : "Item"}</th><th className="px-1 py-1.5 font-medium">SKU</th><th className="px-1 py-1.5 font-medium">Barcode</th>
                      <th className="px-1 py-1.5 text-right font-medium">Retail</th><th className="px-1 py-1.5 text-right font-medium">Wholesale (10+)</th><th className="px-1 py-1.5 text-right font-medium">Stock</th></tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {rows.map((r, i) => (
                      <tr key={r.id ?? `new-${i}`} className={cx(!r.active && "text-ink-muted")}>
                        <td className="px-1 py-1.5">{label(r, i)}{!r.active && " (hidden)"}</td>
                        <td className="px-1 py-1.5 font-mono text-xs">{r.sku || <span className="font-sans text-ink-muted">Made on save</span>}</td>
                        <td className="px-1 py-1.5 font-mono text-xs">{r.barcode || "–"}</td>
                        <td className="px-1 py-1.5 text-right tabular-nums">{num(r.retail) > 0 ? kes(num(r.retail)) : "–"}</td>
                        <td className="px-1 py-1.5 text-right tabular-nums">{num(r.wholesale) > 0 ? kes(num(r.wholesale)) : "–"}</td>
                        <td className="px-1 py-1.5 text-right tabular-nums">{r.id ? r.onHand ?? 0 : Math.max(0, num(r.stock) || 0)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {summary("details", (() => {
                const items: [string, ReactNode][] = sections.flatMap((sec) => sec.fields.filter(hasValue).map((f) => [fieldLabel(family, f),
                  f === "benefits" ? benefits.filter((b) => b.trim()).join(" · ") : <span className="line-clamp-2 whitespace-pre-line">{valueOf(f)}</span>] as [string, ReactNode]));
                return items.length ? items : [["Details", "None yet (optional)"]];
              })())}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {preview}
              {pagePreview}
            </div>
            <div className="space-y-2.5">
              <label className="flex items-center gap-2.5 text-sm font-semibold">
                <input type="checkbox" checked={p.is_featured} onChange={(e) => set({ is_featured: e.target.checked })} className="size-5 accent-brand-600" /> Feature on the homepage
              </label>
              {edit && (
                <label className="flex items-center gap-2.5 text-sm font-semibold">
                  <input type="checkbox" checked={p.is_active} onChange={(e) => set({ is_active: e.target.checked })} className="size-5 accent-brand-600" /> Visible in the shop
                </label>
              )}
              {edit && p.is_active && <Link href={`/product/${edit.slug}`} className="inline-block text-sm font-semibold text-brand-700">View in shop</Link>}
            </div>
          </div>
        )}

        {tried && stepErrors(step) && <p className="mt-4 rounded-lg bg-rose-bg px-3 py-2 text-sm text-rose-fg" role="alert">Please fix the highlighted fields.</p>}
      </Card>

      {/* Back and Next stay in reach at the bottom of the screen. */}
      <div className="sticky bottom-0 z-20 -mx-4 border-t border-line bg-white/95 px-4 py-3 backdrop-blur lg:-mx-8 lg:px-8">
        <div className="mx-auto flex max-w-3xl items-center gap-2">
          {index > 0
            ? <Button type="button" variant="ghost" className="border border-line bg-white" onClick={() => goStep(STEPS[index - 1].id)}><ChevronLeft className="size-4" aria-hidden /> Back</Button>
            : <span />}
          <div className="ml-auto flex items-center gap-2">
            {edit && !last && <Button type="button" variant="secondary" onClick={next}>Next <ChevronRight className="size-4" aria-hidden /></Button>}
            {edit || last
              ? <Button type="submit" disabled={pending}><Check className="size-4" /> {pending ? "Saving…" : edit ? "Save Changes" : "Save Product"}</Button>
              : <Button type="submit">Next <ChevronRight className="size-4" aria-hidden /></Button>}
          </div>
        </div>
      </div>
    </form>
  );
}
