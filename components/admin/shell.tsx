"use client";

import Link from "next/link";
import { SubmitButton } from "@/components/submit-button";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import {
  BarChart3, Bell, Boxes, Briefcase, ChevronDown, ExternalLink, Headset, LayoutDashboard, LayoutGrid, LogOut, Menu, Package,
  Percent, ReceiptText, Search, Settings, ShoppingCart, Lightbulb, Store, UserCog, Users, Wallet, X,
  PauseCircle, ChevronRight, Contact, History, PackagePlus, ShieldCheck,
} from "lucide-react";
import { LiveRefresh } from "@/components/live-refresh";
import { NavNudge } from "@/components/admin/nav-nudge";
import { NavTrail } from "@/components/admin/back-link";
import { Logo } from "@/components/logo";
import { SearchSuggest } from "@/components/search-suggest";
import { PermsProvider } from "@/components/admin/perms";
import { allowedPath, homeFor, type Perms } from "@/lib/permissions";
import { cx } from "@/components/ui";
import { signOut } from "@/app/login/actions";
import { ActionForm } from "@/components/action-form";
import { useDismiss } from "@/components/use-dismiss";

type NavLink = { href: string; label: string; Icon: typeof Package };
// The menu is laid out as in the system the owner used before (Nicholas, 2027-01-01: "the same
// experience"): the same names in the same order. A group with several pages opens and closes.
type NavGroup = { title?: string; Icon?: typeof Package; links: NavLink[] };
const SECTIONS: NavGroup[] = [
  { links: [{ href: "/admin", label: "Home", Icon: LayoutDashboard }] },
  { title: "User Management", Icon: UserCog, links: [
    { href: "/admin/team", label: "Users", Icon: Users },
    { href: "/admin/team/roles", label: "Roles", Icon: ShieldCheck },
    { href: "/admin/team/activity", label: "Activity", Icon: History },
  ] },
  { title: "Contacts", Icon: Contact, links: [
    { href: "/admin/customers", label: "Customers", Icon: Users },
    { href: "/admin/wholesale", label: "Wholesale", Icon: Briefcase },
  ] },
  { title: "Products", Icon: Package, links: [
    { href: "/admin/products", label: "List Products", Icon: Package },
    { href: "/admin/products/new", label: "Add Product", Icon: PackagePlus },
  ] },
  { title: "Sell", Icon: ShoppingCart, links: [
    { href: "/admin/pos", label: "POS", Icon: Store },
    { href: "/admin/orders", label: "Online Orders", Icon: ShoppingCart },
    { href: "/admin/payments", label: "Payments", Icon: Wallet },
    { href: "/admin/invoices", label: "Invoices", Icon: ReceiptText },
    { href: "/admin/promotions", label: "Promotions", Icon: Percent },
  ] },
  { links: [{ href: "/admin/inventory", label: "Stock Adjustment", Icon: Boxes }] },
  { title: "Reports", Icon: BarChart3, links: [
    { href: "/admin/reports", label: "Reports", Icon: BarChart3 },
    { href: "/admin/insights", label: "Suggestions", Icon: Lightbulb },
  ] },
  { links: [{ href: "/admin/support", label: "Support", Icon: Headset }] },
  { links: [{ href: "/admin/settings", label: "Settings", Icon: Settings }] },
];

// Phone bottom bar: the four places staff go most, and More for the full menu (the drawer).
const BOTTOM = [
  { href: "/admin", label: "Home", Icon: LayoutDashboard },
  { href: "/admin/orders", label: "Orders", Icon: ShoppingCart },
  { href: "/admin/pos", label: "POS", Icon: Store },
  { href: "/admin/products", label: "Products", Icon: Package },
];

export type AdminAlert = { text: string; href: string; tone: "brand" | "amber" | "rose" };

/**
 * Admin frame: sidebar (collapsible on desktop, a drawer on phones) and the top bar with search,
 * View Store, alerts and the user menu. Badge counts and alerts come from the layout (database).
 */
export function AdminShell({ user, perms, newOrders, lowStock, alerts, supportHref, developerSupport = false, children }: {
  user: { name: string; role: string };
  perms: Perms;
  newOrders: number;
  lowStock: number;
  alerts: AdminAlert[];
  supportHref: string | null;
  /** The Admin's "Contact support" goes to the developer's WhatsApp, saying who, where and when. */
  developerSupport?: boolean;
  children: ReactNode;
}) {
  const pathname = usePathname();
  // Each person's menu holds only the pages their role may open (the pages and the database refuse the rest).
  // Whoever answers the team's problems has Support in the menu; the others reach it from "Need help?".
  const full = SECTIONS.map((sec) => ({ ...sec, links: sec.links.filter((l) => (l.href === "/admin/support" ? !!perms["support.answer"] : allowedPath(l.href, perms))) })).filter((sec) => sec.links.length > 0);
  // Someone whose work starts at the POS (a cashier) gets the POS and its own pages first. Whatever
  // else the Admin ticks for their role in Team appears below by itself, like every other menu here:
  // Suspended Sales with "hold a sale", Customers with "look up customers", and so on.
  const posOnly = homeFor(perms) === "/admin/pos";
  const POS_LINKS = [{ href: "/admin/pos", label: "Point of Sale", short: "POS", Icon: Store }, { href: "/admin/pos/suspended", label: "Suspended Sales", short: "Suspended", Icon: PauseCircle },
    { href: "/admin/pos/sales", label: "My Sales", short: "My Sales", Icon: ReceiptText }, { href: "/admin/pos/close", label: "Close Shift", short: "Close Shift", Icon: Wallet }].filter((l) => allowedPath(l.href, perms));
  const others = full.map((sec) => ({ ...sec, links: sec.links.filter((l) => l.href !== "/admin/pos") })).filter((sec) => sec.links.length > 0);
  const sections: NavGroup[] = posOnly ? [{ links: POS_LINKS }, ...others] : full;
  const bottom: { href: string; label: string; Icon: typeof Store }[] = posOnly ? POS_LINKS.map(({ href, short, Icon }) => ({ href, label: short, Icon })) : BOTTOM.filter((l) => allowedPath(l.href, perms));
  const canSearch = allowedPath("/admin/search", perms);
  const [drawer, setDrawer] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  // The POS till fills the screen below the header, without the page's width limit.
  const till = pathname === "/admin/pos";
  const mini = collapsed;
  const [bell, setBell] = useState(false);
  const [menu, setMenu] = useState(false);
  const bellRef = useDismiss(bell, () => setBell(false));
  const menuRef = useDismiss(menu, () => setMenu(false));

  useEffect(() => {
    try { setCollapsed(localStorage.getItem("sparkle-admin-collapsed") === "1"); } catch { /* storage unavailable */ }
  }, []);
  useEffect(() => { setDrawer(false); setBell(false); setMenu(false); }, [pathname]);

  // The phone drawer reopens where it was scrolled to, and closes with Escape like any dialog.
  const drawerScroll = useRef<HTMLDivElement>(null);
  const drawerTop = useRef(0);
  useEffect(() => {
    if (!drawer) return;
    if (drawerScroll.current) drawerScroll.current.scrollTop = drawerTop.current;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setDrawer(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [drawer]);

  function toggleMenu() {
    if (window.matchMedia("(min-width: 1024px)").matches) {
      setCollapsed((c) => {
        try { localStorage.setItem("sparkle-admin-collapsed", c ? "0" : "1"); } catch { /* storage unavailable */ }
        return !c;
      });
    } else setDrawer(true);
  }

  // The product form has its own Save bar at the bottom of a phone screen, so no bottom menu there
  // (the menu button opens the drawer). The POS till's cart bar sits just above the bottom menu.
  const bottomBar = !/^\/admin\/products\/(new|[^/]+\/edit)$/.test(pathname);
  // The page being shown is the menu's most specific match ("Add Product" rather than "List Products").
  const hrefs = [...sections.flatMap((sec) => sec.links.map((l) => l.href)), ...BOTTOM.map((l) => l.href)];
  const matches = (href: string) => (href === "/admin" || (posOnly && href === "/admin/pos") ? pathname === href : pathname === href || pathname.startsWith(`${href}/`));
  const active = (href: string) => matches(href) && !hrefs.some((h) => h.length > href.length && matches(h));
  // A group is open when it holds the page being shown, or when the person opened it.
  const [opened, setOpened] = useState<Record<string, boolean>>({});
  const initials = user.name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "S";
  const badge = (href: string) => (href === "/admin/orders" && newOrders > 0 ? { n: newOrders, tone: "brand" } : href === "/admin/inventory" && lowStock > 0 ? { n: lowStock, tone: "amber" } : null);

  // `roomy` gives phone rows a 40 px touch target; the desktop rail stays compact so the whole menu
  // fits a laptop screen without scrolling.
  const navLink = ({ href, label, Icon }: NavLink, mini: boolean, roomy: boolean, inner = false) => {
    const on = active(href);
    const b = badge(href);
    return (
      <Link key={href} href={href} title={mini ? label : undefined} aria-current={on ? "page" : undefined}
        className={cx("group relative flex items-center gap-3 rounded-lg text-[14px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300",
          roomy ? "min-h-10 py-2" : "min-h-9 py-1.5", mini ? "justify-center px-0" : inner ? "pl-6 pr-3" : "px-3",
          on ? "bg-brand-50 font-semibold text-brand-700" : "font-medium text-ink hover:bg-surface")}>
        {on && <span aria-hidden className={cx("absolute inset-y-1.5 w-[3px] rounded-full bg-brand-600", mini ? "left-0" : "-left-px")} />}
        <Icon className={cx("shrink-0", inner && !mini ? "size-4" : "size-[18px]", on ? "text-brand-600" : "text-ink-muted group-hover:text-ink")} strokeWidth={1.75} />
        {!mini && <span className="flex-1 truncate">{label}</span>}
        {b && (mini
          ? <span className={cx("absolute right-2.5 top-1.5 size-2 rounded-full ring-2 ring-white", b.tone === "brand" ? "bg-brand-600" : "bg-amber-fg")} aria-label={`${b.n} need attention`} />
          : <span className={cx("grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-[11px] font-bold tabular-nums leading-none",
              b.tone === "brand" ? "bg-brand-600 text-white" : "bg-amber-bg text-amber-fg")}>{b.n}</span>)}
      </Link>
    );
  };
  // `roomy` gives phone rows a 40 px touch target; the desktop rail stays compact so the whole menu
  // fits a laptop screen without scrolling. The narrow rail shows every page as its icon.
  const nav = (mini: boolean, roomy = false) => (
    <nav aria-label="Admin" className="space-y-0.5">
      {sections.map(({ title, Icon, links }, si) => {
        if (!title || !Icon || mini || links.length === 1) return links.map((l) => navLink(l, mini, roomy));
        const holds = links.some((l) => active(l.href));
        const open = opened[title] ?? holds;
        const b = open ? null : links.map((l) => badge(l.href)).find(Boolean);
        return (
          <div key={si}>
            <button type="button" aria-expanded={open} onClick={() => setOpened((o) => ({ ...o, [title]: !open }))}
              className={cx("group flex w-full items-center gap-3 rounded-lg px-3 text-left text-[14px] transition-colors hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300",
                roomy ? "min-h-10 py-2" : "min-h-9 py-1.5", holds ? "font-semibold text-brand-700" : "font-medium text-ink")}>
              <Icon className={cx("size-[18px] shrink-0", holds ? "text-brand-600" : "text-ink-muted group-hover:text-ink")} strokeWidth={1.75} />
              <span className="flex-1 leading-tight">{title}</span>
              {b && <span className={cx("grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-[11px] font-bold tabular-nums leading-none", b.tone === "brand" ? "bg-brand-600 text-white" : "bg-amber-bg text-amber-fg")}>{b.n}</span>}
              {open ? <ChevronDown className="size-4 text-ink-muted" /> : <ChevronRight className="size-4 text-ink-muted" />}
            </button>
            {open && <div className="space-y-0.5">{links.map((l) => navLink(l, false, roomy, true))}</div>}
          </div>
        );
      })}
    </nav>
  );

  // Written when the link is pressed, so the page and the time are the ones the problem happened on.
  // The Admin's help goes to the developer on WhatsApp; everyone else's goes to the Admin, in
  // Support, with the page they are on now.
  const helpHref = developerSupport
    ? `/admin/support?tab=developer&from=${encodeURIComponent(pathname)}`
    : perms["support.ask"] ? `/admin/support?from=${encodeURIComponent(pathname)}` : supportHref;
  const helpInside = helpHref?.startsWith("/admin/") ?? false;
  const support = (mini: boolean) => helpHref && (
    <a href={helpHref} {...(helpInside ? {} : { target: "_blank", rel: "noopener noreferrer" })} title={mini ? "Contact support" : undefined}
      className={cx("mt-3 flex shrink-0 items-center gap-3 rounded-xl border border-brand-100 bg-brand-50/70 transition hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300",
        mini ? "justify-center p-2.5" : "px-3 py-2.5")}>
      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-white text-brand-600"><Headset className="size-[18px]" strokeWidth={1.75} /></span>
      {!mini && <span className="leading-tight"><strong className="block text-[13px] font-semibold text-ink">Need help?</strong><span className="text-[13px] text-brand-700">Contact support</span></span>}
    </a>
  );

  return (
    <div className="min-h-screen bg-surface">
      <aside className={cx("no-print fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-line bg-white transition-[width] lg:flex", mini ? "w-20 px-2.5 py-3" : "w-60 px-3 py-3")}>
        <div className="mb-3 flex shrink-0 justify-center">
          <Logo href={homeFor(perms) ?? "/admin"} size={mini ? "sm" : "side"} />
        </div>
        {/* Someone who only sells sees who is signed in here, and signs out here. */}
        {posOnly && (
          <div className={cx("mb-3 flex shrink-0 items-center gap-2.5 rounded-xl border border-line", mini ? "justify-center p-1.5" : "px-2.5 py-2")} title={mini ? `${user.name}, ${user.role}` : undefined}>
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-600 text-[13px] font-bold text-white">{initials}</span>
            {!mini && <span className="min-w-0 leading-tight"><strong className="block truncate text-sm font-semibold">{user.name}</strong><span className="block truncate text-xs text-ink-muted">{user.role}</span></span>}
          </div>
        )}
        <div className="-mx-1 flex-1 overflow-y-auto px-1">{nav(mini)}</div>
        {support(mini)}
        {/* Everyone signs out here, at the foot of the menu (the name menu at the top right has it too). */}
        <ActionForm action={signOut} forgetsPos className="mt-2 shrink-0 border-t border-line pt-2">
            <SubmitButton unstyled title={mini ? "Sign Out" : undefined} className={cx("flex min-h-9 w-full items-center gap-3 rounded-lg py-1.5 text-[14px] font-medium text-ink hover:bg-surface", mini ? "justify-center" : "px-3")}>
              <LogOut className="size-[18px] shrink-0 text-ink-muted" strokeWidth={1.75} />{!mini && "Sign Out"}
            </SubmitButton>
        </ActionForm>
      </aside>

      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Admin menu">
          <div className="absolute inset-0 bg-ink/30 fade-in" onClick={() => setDrawer(false)} />
          <div className="absolute inset-y-0 left-0 flex w-[17rem] max-w-[85vw] flex-col bg-white shadow-xl drawer-in">
            <div className="flex shrink-0 items-center justify-between border-b border-line px-4 py-2.5"><Logo href={homeFor(perms) ?? "/admin"} size="sm" />
              <button onClick={() => setDrawer(false)} aria-label="Close menu" className="grid size-10 place-items-center rounded-full text-ink-muted hover:bg-surface hover:text-ink"><X className="size-5" /></button></div>
            <div ref={drawerScroll} onScroll={(e) => { drawerTop.current = e.currentTarget.scrollTop; }} className="flex-1 overflow-y-auto px-3 py-3">{nav(false, true)}{support(false)}
              <ActionForm action={signOut} forgetsPos className="mt-2 border-t border-line pt-2">
                <SubmitButton unstyled className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2 text-[14px] font-medium text-ink hover:bg-surface">
                  <LogOut className="size-[18px] shrink-0 text-ink-muted" strokeWidth={1.75} />Sign Out
                </SubmitButton>
              </ActionForm>
            </div>
          </div>
        </div>
      )}

      <div className={cx("transition-[padding]", mini ? "lg:pl-20" : "lg:pl-60")}>
        <header className="no-print sticky top-0 z-20 flex items-center gap-3 border-b border-line bg-white/95 px-4 py-3 backdrop-blur lg:px-8">
          <button onClick={toggleMenu} className="rounded-full p-2 hover:bg-surface" aria-label={mini ? "Expand menu" : "Menu"}><Menu className="size-6" /></button>
          {/* The POS has its own product search; a second box beside the menu would only confuse. */}
          {canSearch && pathname !== "/admin/pos" && <>
          <SearchSuggest scope="admin" placeholder="Search orders, products, customers…" className="hidden max-w-md flex-1 sm:block"
            inputClassName="h-11 rounded-xl border border-line bg-surface text-[15px] focus:border-brand-500 focus:bg-white focus:ring-2 focus:ring-brand-100" />
          <Link href="/admin/search" className="rounded-full p-2 hover:bg-surface sm:hidden" aria-label="Search"><Search className="size-5" /></Link>
          </>}

          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            <Link href="/" className="hidden items-center gap-2 rounded-xl border border-brand-600 px-4 py-2 text-sm font-semibold text-brand-700 hover:bg-brand-50 md:flex">
              <ExternalLink className="size-4" /> View Store
            </Link>

            <div className="relative" ref={bellRef}>
              <button onClick={() => setBell((b) => !b)} aria-expanded={bell} aria-label={`Alerts${alerts.length ? `, ${alerts.length}` : ""}`}
                className="relative rounded-full p-2.5 hover:bg-surface">
                <Bell className="size-[22px]" strokeWidth={1.8} />
                {alerts.length > 0 && <span className="absolute right-1 top-1 grid size-5 place-items-center rounded-full bg-brand-600 text-[11px] font-bold text-white">{alerts.length}</span>}
              </button>
              {bell && (
                <div className="absolute right-0 mt-2 w-72 overflow-hidden rounded-2xl border border-line bg-white shadow-lg">
                  <p className="border-b border-line px-4 py-3 font-semibold">Needs attention</p>
                  {alerts.length ? (
                    <ul>{alerts.map((a) => (
                      <li key={a.href + a.text}><Link href={a.href} className="flex items-center gap-3 px-4 py-3 text-[15px] hover:bg-surface">
                        <span className={cx("size-2.5 shrink-0 rounded-full", a.tone === "brand" ? "bg-brand-600" : a.tone === "amber" ? "bg-amber-fg" : "bg-rose-fg")} />{a.text}</Link></li>
                    ))}</ul>
                  ) : <p className="px-4 py-4 text-[15px] text-ink-muted">All caught up.</p>}
                </div>
              )}
            </div>

            <div className={cx("relative", posOnly && "lg:hidden")} ref={menuRef}>
              <button onClick={() => setMenu((m) => !m)} aria-expanded={menu} className="flex items-center gap-2.5 rounded-full p-1 pr-2 hover:bg-surface" aria-label="Account menu">
                <span className="grid size-10 place-items-center rounded-full bg-brand-600 text-sm font-bold text-white">{initials}</span>
                <span className="hidden text-left sm:block">
                  <span className="block text-sm font-semibold leading-tight">{user.name}</span>
                  <span className="block text-xs text-ink-muted">{user.role}</span>
                </span>
                <ChevronDown className="hidden size-4 text-ink-muted sm:block" />
              </button>
              {menu && (
                <div className="absolute right-0 mt-2 w-52 overflow-hidden rounded-2xl border border-line bg-white py-1 shadow-lg">
                  {/* Where the header already shows View Store (wider screens), it is not repeated here. */}
                  <Link href="/" className="flex items-center gap-2.5 px-4 py-2.5 text-[15px] hover:bg-surface md:hidden"><ExternalLink className="size-4" /> View Store</Link>
                  {allowedPath("/admin/settings", perms) && <Link href="/admin/settings" className="flex items-center gap-2.5 px-4 py-2.5 text-[15px] hover:bg-surface"><Settings className="size-4" /> Settings</Link>}
                  <ActionForm action={signOut} forgetsPos><SubmitButton unstyled className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-[15px] text-rose-fg hover:bg-surface"><LogOut className="size-4" /> Sign out</SubmitButton></ActionForm>
                </div>
              )}
            </div>
          </div>
        </header>
        <LiveRefresh staff />
        <NavNudge />
        <Suspense><NavTrail /></Suspense>
        {/* The Suspense around the page lets a page that is still waiting for its script during
            hydration pause on its own. Without it React resumed hydrating at the wrong place and
            rebuilt the whole admin page in the browser (React error #418), often on live. */}
        <PermsProvider perms={perms} posOnly={posOnly}><main className={cx(till ? "px-4 py-4 lg:px-5" : cx("mx-auto px-4 py-5 lg:px-8 lg:py-6", pathname === "/admin" || pathname === "/admin/orders" ? "max-w-[1920px]" : "max-w-[1440px]"),
          bottomBar && (till ? "pb-24 lg:pb-4" : "pb-24 lg:pb-6"))}><Suspense>{children}</Suspense></main></PermsProvider>
      </div>

      {bottomBar && (
        <nav aria-label="Quick menu" className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
          <div className="mx-auto grid max-w-lg auto-cols-fr grid-flow-col gap-1 px-2 py-1.5">
            {bottom.map(({ href, label, Icon }) => {
              const on = active(href);
              return (
                <Link key={href} href={href} aria-current={on ? "page" : undefined}
                  className={cx("relative flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium", on ? "bg-brand-50 font-semibold text-brand-700" : "text-ink-muted")}>
                  <Icon className={cx("size-[22px]", on && "text-brand-600")} strokeWidth={1.75} />{label}
                  {href === "/admin/orders" && newOrders > 0 && (
                    <span className="absolute left-1/2 top-0.5 ml-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-brand-600 px-1 text-[10px] font-bold tabular-nums text-white">{newOrders}</span>)}
                </Link>
              );
            })}
            {(!posOnly || others.length > 0) && (
            <button onClick={() => setDrawer(true)} aria-label="More: open the full menu" aria-expanded={drawer}
              className={cx("flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium",
                !bottom.some((b) => active(b.href)) ? "bg-brand-50 font-semibold text-brand-700" : "text-ink-muted")}>
              <LayoutGrid className="size-[22px]" strokeWidth={1.75} />More
            </button>
            )}
          </div>
        </nav>
      )}
    </div>
  );
}
