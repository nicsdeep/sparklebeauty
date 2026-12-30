"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, Home, LayoutDashboard, LogOut, Menu, Package, Search, ShoppingBag, Truck, User, X } from "lucide-react";
import { Logo } from "@/components/logo";
import { SearchSuggest } from "@/components/search-suggest";
import { SparkleAiButton } from "@/components/shop/sparkle-ai";
import { cx } from "@/components/ui";
import { useCart } from "@/lib/cart";
import { AnnouncementBar, type BarMessage } from "@/components/shop/announcement-bar";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { signOut } from "@/app/login/actions";
import { createClient } from "@/lib/supabase/client";

export const NAV = [
  { label: "Home", href: "/" },
  { label: "Shop", href: "/shop" },
  { label: "Hair", href: "/shop?category=hair" },
  { label: "Wigs", href: "/shop?category=wigs" },
  { label: "Braids", href: "/shop?category=braids" },
  { label: "Extensions", href: "/shop?category=extensions" },
  { label: "Cosmetics", href: "/shop?category=cosmetics" },
  { label: "Skincare", href: "/shop?category=skincare" },
  { label: "Perfumes", href: "/shop?category=perfumes" },
  { label: "Accessories", href: "/shop?category=accessories" },
  { label: "Offers", href: "/shop?offers=1" },
  { label: "Contact", href: "/contact" },
];

/** The phone menu's categories (Nicholas, 2026-12-02): the departments, without Home, Shop, Offers and Contact. */
const MENU_CATEGORIES = NAV.filter((n) => n.href.includes("category="));

export function ShopHeader({ userName, isStaff, announcements }: { userName: string | null; isStaff: boolean; announcements: BarMessage[] }) {
  const cart = useCart();
  // The cart lives in localStorage; only show its count after this component mounts so the
  // first client render matches the server HTML.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const ready = mounted && cart.ready;
  const count = ready ? cart.count : 0;
  const pathname = usePathname();
  const params = useSearchParams();
  const [open, setOpen] = useState(false);
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const [previewCategory, setPreviewCategory] = useState<{ slug: string; label: string } | null>(null);
  const [previewProducts, setPreviewProducts] = useState<{ id: string; name: string; slug: string }[]>([]);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState(false);
  const previewRequest = useRef(0);
  const previewTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearPreviewTimer = () => { if (previewTimer.current) clearTimeout(previewTimer.current); previewTimer.current = null; };
  const showCategory = async (slug: string, label: string) => {
    const request = ++previewRequest.current;
    setPreviewCategory({ slug, label });
    setPreviewProducts([]);
    setPreviewLoading(true);
    setPreviewError(false);
    try {
      const db = createClient();
      const { data: category, error: categoryError } = await db.from("categories").select("id").eq("slug", slug).maybeSingle();
      if (categoryError || !category) throw new Error("Category unavailable");
      const { data: children, error: childrenError } = await db.from("categories").select("id").eq("parent_id", category.id);
      if (childrenError) throw childrenError;
      const ids = [category.id, ...(children ?? []).map((child) => child.id)];
      const { data, error } = await db.from("products").select("id, name, slug").eq("is_active", true).in("category_id", ids).order("name").order("id").limit(6);
      if (error) throw error;
      if (request === previewRequest.current) setPreviewProducts(data ?? []);
    } catch {
      if (request === previewRequest.current) setPreviewError(true);
    } finally {
      if (request === previewRequest.current) setPreviewLoading(false);
    }
  };
  const scheduleCategory = (slug: string, label: string) => { clearPreviewTimer(); previewTimer.current = setTimeout(() => { void showCategory(slug, label); }, 140); };
  const shopButton = useRef<HTMLButtonElement>(null);
  const shopTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearShopTimer = () => { if (shopTimer.current) clearTimeout(shopTimer.current); shopTimer.current = null; };
  const openShop = () => { clearShopTimer(); setShopOpen(true); };
  const scheduleShopClose = () => { clearShopTimer(); shopTimer.current = setTimeout(() => setShopOpen(false), 180); };
  useEffect(() => () => { if (shopTimer.current) clearTimeout(shopTimer.current); if (previewTimer.current) clearTimeout(previewTimer.current); }, []);
  useEffect(() => { setShopOpen(false); }, [pathname, params]);
  const closeMenu = () => { setOpen(false); setCategoriesOpen(false); };
  const router = useRouter();
  // Phones: the search icon goes to the Shop page search (focusing it if already there).
  const openSearch = () => {
    const box = document.getElementById("search");
    if (box) { box.scrollIntoView({ block: "center", behavior: "smooth" }); box.focus({ preventScroll: true }); }
    else router.push("/shop#search");
  };

  const current = pathname + (params.toString() ? `?${params}` : "");
  // Desktop navigation links: pink with a short underline when on that page.
  const navLink = (active: boolean) => cx("relative whitespace-nowrap px-3 py-2 text-[15px] font-semibold transition-colors hover:text-brand-700 xl:px-4",
    active ? "text-brand-600 after:absolute after:inset-x-3 after:-bottom-1 after:h-[3px] after:rounded-full after:bg-brand-600 xl:after:inset-x-4" : "text-ink");
  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : href === "/shop" ? pathname === "/shop" && !params.get("category") && !params.get("offers") : current === href;


  return (
    <>
      <AnnouncementBar messages={announcements} />
      <header className="sticky top-0 z-30 border-b border-line bg-white/95 backdrop-blur">
        {/* One row, as in the approved storefront reference (2026-12-21): logo, main navigation, account and cart. */}
        <div className="shop-container relative flex items-center gap-2 py-2 sm:gap-4 lg:gap-6 lg:py-2.5">
          {/* Phones and tablets: the menu button sits left of the logo, as on Jumia, Sephora and Amazon (Nicholas, 2026-12-02). */}
          <button className="-ml-2 rounded-full p-2 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
            <Menu className="size-6" />
          </button>
          <Logo />
          <SearchSuggest scope="shop" placeholder="Search wigs, braids, serums, perfumes…" defaultValue={params.get("q") ?? ""} className="hidden max-w-xl flex-1 md:block lg:hidden"
            inputClassName="h-11 rounded-full border border-line bg-surface focus:border-brand-500 focus:bg-white" />
          <nav className="hidden flex-1 items-center justify-center gap-1 lg:flex xl:gap-2" aria-label="Main navigation">
            <Link href="/" className={navLink(pathname === "/")}>Home</Link>
          <div className="static" onMouseEnter={openShop} onMouseLeave={scheduleShopClose}
            onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setShopOpen(false); }}
            onKeyDown={(event) => { if (event.key === "Escape") { setShopOpen(false); shopButton.current?.focus(); } }}>
            <button ref={shopButton} type="button" aria-expanded={shopOpen} aria-controls="desktop-shop-menu"
              onClick={() => { clearShopTimer(); setShopOpen(true); }}
              className={cx(navLink(shopOpen || pathname === "/shop"), "flex items-center gap-1")}>
              Shop <ChevronDown className={cx("size-4 transition-transform", shopOpen && "rotate-180")} aria-hidden />
            </button>
            <div id="desktop-shop-menu" hidden={!shopOpen} className="absolute inset-x-4 top-full z-50 pt-2 lg:inset-x-[2.5vw]">
              <div className="grid grid-cols-[1fr_1fr_1fr_1.5fr] gap-6 rounded-2xl border border-line bg-white p-6 shadow-lg">
                {[
                  { title: "Hair", links: [{ label: "Wigs", href: "/shop?category=wigs" }, { label: "Braids", href: "/shop?category=braids" }, { label: "Extensions", href: "/shop?category=extensions" }, { label: "Hair Care", href: "/shop?category=hair-care" }] },
                  { title: "Beauty", links: [{ label: "Cosmetics", href: "/shop?category=cosmetics" }, { label: "Skincare", href: "/shop?category=skincare" }, { label: "Perfumes", href: "/shop?category=perfumes" }, { label: "Accessories", href: "/shop?category=accessories" }] },
                  { title: "Featured", links: [{ label: "New Arrivals", href: "/shop?sort=newest" }, { label: "Best Sellers", href: "/shop?sort=bestselling" }] },
                ].map((group) => (
                  <div key={group.title} className="border-r border-line pr-4">
                    <h2 className="mb-3 font-bold text-ink">{group.title}</h2>
                    <ul className="space-y-1">{group.links.map((item) => <li key={item.href}>
                      <Link href={item.href} onMouseEnter={() => { if (item.href.includes("?category=")) scheduleCategory(item.href.split("=")[1], item.label); else clearPreviewTimer(); }} onFocus={() => { clearPreviewTimer(); if (item.href.includes("?category=")) void showCategory(item.href.split("=")[1], item.label); }} onClick={() => setShopOpen(false)} className={cx("block rounded-lg px-2 py-2 text-sm text-ink hover:bg-brand-50 hover:text-brand-700 focus-visible:outline-2 focus-visible:outline-brand-600", previewCategory && item.href === `/shop?category=${previewCategory.slug}` && "bg-brand-50 text-brand-700")}>{item.label}</Link>
                    </li>)}</ul>
                  </div>
                ))}
                <section className="min-w-0 rounded-xl bg-brand-50/50 p-4" aria-label="Category preview" onMouseEnter={clearPreviewTimer}>
                  {previewCategory ? <>
                    <h3 className="text-sm font-bold text-ink">Explore {previewCategory.label}</h3>
                    <div aria-live="polite" className="mt-2">
                      {previewLoading ? <p className="py-2 text-sm text-ink-muted">Finding products…</p> : previewError ? <p className="py-2 text-sm text-ink-muted">Products couldn’t be loaded. Browse the category instead.</p> : previewProducts.length ? (
                        <ul className="space-y-0.5">{previewProducts.map((product) => <li key={product.id}><Link href={`/product/${product.slug}`} onClick={() => setShopOpen(false)} className="block truncate rounded-lg px-2 py-1.5 text-sm text-ink hover:bg-white hover:text-brand-700 focus-visible:outline-2 focus-visible:outline-brand-600">{product.name}</Link></li>)}</ul>
                      ) : <p className="py-2 text-sm text-ink-muted">No products found in this category yet.</p>}
                    </div>
                    <Link href={`/shop?category=${previewCategory.slug}`} onClick={() => setShopOpen(false)} className="mt-3 inline-block text-sm font-semibold text-brand-700 hover:underline">View all {previewCategory.label}</Link>
                  </> : <><h3 className="text-sm font-bold text-ink">Find your favourites</h3><p className="mt-2 text-sm text-ink-muted">Hover over or focus a category to discover products.</p></>}
                </section>
              </div>
            </div>
          </div>
            {[
              { label: "Brands", href: "/shop#brands" },
              { label: "Health and Wellness", href: "/shop?category=health-wellness" },
              { label: "Track Order", href: "/account#orders" },
              { label: "Help", href: "/faqs" },
            ].map((item) => <Link key={item.label} href={item.href} onClick={() => setShopOpen(false)} className={navLink(isActive(item.href))}>{item.label}</Link>)}
          </nav>
          <nav className="ml-auto flex items-center gap-0.5 sm:gap-1 lg:ml-0" aria-label="Account">
            <button type="button" onClick={openSearch} className="rounded-full p-2.5 hover:bg-surface md:hidden" aria-label="Search products">
              <Search className="size-5" />
            </button>
            <SparkleAiButton icon className="md:hidden" />
            {isStaff && (
              <Link href="/admin" className="hidden items-center gap-1.5 rounded-full px-3 py-2 text-sm font-semibold text-ink hover:bg-surface sm:flex">
                <LayoutDashboard className="size-5" /> Admin
              </Link>
            )}
            <Link href={userName ? "/account" : "/login"} className="flex items-center gap-1.5 rounded-full px-2 py-2 text-sm font-semibold hover:bg-surface sm:px-3">
              <User className="size-5" />
              <span className="hidden sm:inline">{userName ? userName.split(" ")[0] : "Sign in"}</span>
            </Link>
            <Link href="/cart" className="relative flex items-center gap-1.5 rounded-full p-2.5 hover:bg-surface" aria-label={`Cart, ${count} items`}>
              <ShoppingBag className="size-5" /><span className="hidden text-sm font-semibold lg:inline">Cart</span>
              {ready && count > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex size-5 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white">
                  {count}
                </span>
              )}
            </Link>
          </nav>
        </div>
        {/* Desktop search on every page but Home (it sits beside the category list) and Shop (it has its own live search). */}
        {pathname !== "/" && pathname !== "/shop" && (
          <div className="shop-container hidden pb-3 lg:block">
            <SearchSuggest scope="shop" button className="mx-auto max-w-3xl" placeholder="Search for wigs, braids, skincare…" defaultValue={params.get("q") ?? ""}
              inputClassName="h-12 rounded-full border border-line bg-white focus:border-brand-500" />
          </div>
        )}
      </header>

      {/* Phone and tablet menu (Nicholas's design, 2026-12-02): a narrow panel with only what the header
          and bottom bar don't already offer. Categories start folded; signed-in users get Account and Sign Out.
          Staff land on the dashboard after signing in (app/login/actions.ts), so nothing here names internal roles. */}
      <div className={cx("fixed inset-0 z-50 lg:hidden", !open && "pointer-events-none")} aria-hidden={!open} inert={!open}>
        <div className={cx("absolute inset-0 bg-ink/40 transition-opacity duration-200", open ? "opacity-100" : "opacity-0")} onClick={closeMenu} />
        <div role="dialog" aria-modal="true" aria-label="Menu"
          className={cx("absolute inset-y-0 left-0 flex w-[40%] min-w-[10rem] max-w-[16rem] flex-col rounded-r-3xl bg-white px-3 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 shadow-xl transition-transform duration-200 ease-out",
            open ? "translate-x-0" : "-translate-x-full")}>
          <button onClick={closeMenu} className="ml-auto rounded-full p-2 text-ink-muted hover:text-ink" aria-label="Close menu">
            <X className="size-6" />
          </button>

          <nav aria-label="Menu" className="mt-2 flex-1 overflow-y-auto">
            <button type="button" onClick={() => setCategoriesOpen((v) => !v)} aria-expanded={categoriesOpen} aria-controls="menu-categories"
              className={cx("flex w-full items-center gap-2 rounded-xl px-2.5 py-2.5 text-left text-sm font-semibold transition-colors", categoriesOpen ? "bg-brand-50" : "hover:bg-brand-50/60")}>
              <ShoppingBag className="size-5 shrink-0 text-brand-600" aria-hidden />
              <span className="flex-1 leading-tight">Shop by Category</span>
              <ChevronDown className={cx("size-4 shrink-0 text-brand-600 transition-transform duration-200", categoriesOpen && "rotate-180")} aria-hidden />
            </button>
            <div id="menu-categories" className={cx("grid transition-[grid-template-rows] duration-200 ease-out", categoriesOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]")}>
              <ul className="overflow-hidden">
                {MENU_CATEGORIES.map((n) => (
                  <li key={n.href}>
                    <Link href={n.href} onClick={closeMenu} tabIndex={categoriesOpen ? undefined : -1}
                      className={cx("block rounded-lg py-2 pl-9 pr-2 text-sm", isActive(n.href) ? "font-semibold text-brand-700" : "text-ink hover:text-brand-700")}>
                      {n.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            <div className="mx-2 my-1 border-t border-line" />
            <Link href="/account#orders" onClick={closeMenu} className="flex items-center gap-2 rounded-xl px-2.5 py-2.5 text-sm font-semibold hover:bg-brand-50/60">
              <Truck className="size-5 shrink-0 text-brand-600" aria-hidden /> Track Order
            </Link>
            <div className="mx-2 my-1 border-t border-line" />
          </nav>

          {userName ? (
            <div className="space-y-1 border-t border-line pt-3">
              <Link href="/account" onClick={closeMenu} className="flex items-center gap-2 rounded-xl px-2.5 py-2.5 text-sm font-semibold hover:bg-brand-50/60">
                <User className="size-5 shrink-0 text-brand-600" aria-hidden /> <span className="truncate">{userName.split(" ")[0]}</span>
              </Link>
              <ActionForm action={signOut}>
                <SubmitButton unstyled className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2.5 text-left text-sm font-semibold text-ink-muted hover:bg-brand-50/60">
                  <LogOut className="size-5 shrink-0" aria-hidden /> Sign Out
                </SubmitButton>
              </ActionForm>
            </div>
          ) : (
            <Link href="/login" onClick={closeMenu} className="flex items-center justify-center gap-2 rounded-xl bg-brand-600 px-3 py-3 text-sm font-semibold text-white hover:bg-brand-700">
              <User className="size-5 shrink-0" aria-hidden /> Sign In
            </Link>
          )}
        </div>
      </div>

      {/* Mobile bottom navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] md:hidden" aria-label="Quick links">
        {[
          { href: "/", label: "Home", Icon: Home },
          { href: "/shop", label: "Shop", Icon: Search },
          { href: "/cart", label: "Cart", Icon: ShoppingBag },
          { href: "/account#orders", label: "Orders", Icon: Package },
          { href: userName ? "/account" : "/login", label: "Account", Icon: User },
        ].map(({ href, label, Icon }) => (
          <Link key={label} href={href} aria-current={pathname === href ? "page" : undefined}
            className={cx("flex flex-col items-center gap-0.5 py-2 text-xs font-medium", pathname === href ? "text-brand-600" : "text-ink-muted")}>
            <span className="relative">
              <Icon className="size-[22px]" strokeWidth={pathname === href ? 2.4 : 2} />
              {label === "Cart" && ready && count > 0 && (
                <span className="absolute -right-2.5 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-brand-600 px-1 text-[10px] font-bold text-white">{count}<span className="sr-only"> items</span></span>
              )}
            </span>
            {label}
          </Link>
        ))}
      </nav>
    </>
  );
}
