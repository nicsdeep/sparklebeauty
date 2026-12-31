import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Headset } from "lucide-react";
import { ViewTabs } from "@/components/admin/rows";
import { WhatsAppLogo } from "@/components/shop/social-icons";
import { Badge, Card, CardBody, CardHeader, PageHeader } from "@/components/ui";
import { getPermissions, getProfile, requireStaff } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { homeFor } from "@/lib/permissions";
import { whatsappHref } from "@/lib/store-types";
import { createClient } from "@/lib/supabase/server";
import { DEVELOPER_WHATSAPP, pageName, topicLabel } from "@/lib/support";
import { roleLabel } from "@/lib/team";
import { AskForm, ReplyForm } from "./forms";

export const metadata: Metadata = { title: "Support" };

type Person = { full_name: string | null; role: string } | null;
type Thread = {
  id: string; sender: string; topic: string; page: string | null; status: "new" | "solved"; created_at: string; last_from_sender: boolean;
  from: Person;
  messages: { id: string; author: string; body: string; created_at: string; by: Person }[];
};

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "S";

/**
 * Staff support (Nicholas, 2026-12-31). Someone who may answer (`support.answer`: the Admin, and
 * whoever the Admin ticks) sees every problem staff reported, newest first, with who sent it,
 * when, and the page they were on. Everyone else sees the form and their own messages. The page
 * re-reads by itself when a message arrives (the layout's LiveRefresh; the tables broadcast).
 */
export default async function SupportPage({ searchParams }: { searchParams: Promise<{ tab?: string; from?: string }> }) {
  const sp = await searchParams;
  await requireStaff("/admin/support");
  const [perms, profile, supabase] = await Promise.all([getPermissions(), getProfile(), createClient()]);
  if (!perms["support.ask"] && !perms["support.answer"]) redirect(homeFor(perms) ?? "/account");
  const answers = !!perms["support.answer"];
  const me = profile!.id;
  const tab = sp.tab === "solved" ? "solved" : "new";

  // Row Level Security decides what comes back: a person's own requests, or all for an answerer.
  let query = supabase.from("support_requests")
    .select("id, sender, topic, page, status, created_at, last_from_sender, from:profiles!support_requests_sender_fkey(full_name, role), messages:support_messages(id, author, body, created_at, by:profiles!support_messages_author_fkey(full_name, role))")
    .order("last_message_at", { ascending: false }).order("created_at", { referencedTable: "support_messages", ascending: true }).limit(50);
  if (answers) query = query.eq("status", tab);
  const [{ data }, { count: waiting }, { count: solved }] = await Promise.all([
    query,
    supabase.from("support_requests").select("id", { count: "exact", head: true }).eq("status", "new"),
    supabase.from("support_requests").select("id", { count: "exact", head: true }).eq("status", "solved"),
  ]);
  const threads = (data ?? []) as unknown as Thread[];
  const who = `${profile!.full_name || "Sparkle team"} (${roleLabel(profile!.role)})`;

  const thread = (t: Thread) => {
    const name = t.from?.full_name || "Team member";
    const mine = t.sender === me;
    // For the developer: the whole problem in one WhatsApp message.
    const forDeveloper = whatsappHref(DEVELOPER_WHATSAPP, `Hello Nicholas, a problem reported in the Sparkle system:\nFrom: ${name} (${roleLabel(t.from?.role ?? "")})\nAbout: ${topicLabel(t.topic)}\nPage: ${pageName(t.page)}\nWhen: ${formatDateTime(t.created_at)}\n\n${t.messages.map((m) => `${m.author === t.sender ? name : "Admin"}: ${m.body}`).join("\n")}`);
    return (
      <li key={t.id} className="flex gap-3 border-t border-line px-5 py-4 first:border-t-0">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-600 text-[13px] font-bold text-white max-sm:hidden" aria-hidden>{initials(name)}</span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <strong>{mine ? "You" : name}</strong>{!mine && <span className="text-ink-muted">· {roleLabel(t.from?.role ?? "")}</span>}
            {t.status === "solved" ? <Badge tone="mint">Solved</Badge> : (answers ? t.last_from_sender : !t.last_from_sender) ? <Badge tone="brand">{answers ? "New" : "Answered"}</Badge> : <Badge>{answers ? "Answered" : "Sent"}</Badge>}
          </p>
          <p className="text-sm text-ink-muted">{topicLabel(t.topic)} · {pageName(t.page)} · {formatDateTime(t.created_at)}</p>
          <ul className="mt-2 space-y-1.5">
            {t.messages.map((m) => {
              const fromSender = m.author === t.sender;
              return (
                <li key={m.id} className={fromSender ? "text-[15px]" : "rounded-xl bg-surface px-3 py-2 text-[15px]"}>
                  {!fromSender && <strong>{m.author === me ? "You" : answers ? m.by?.full_name || "Admin" : "Admin"}: </strong>}{m.body}
                  <span className="ml-2 whitespace-nowrap text-xs text-ink-muted">{formatDateTime(m.created_at)}</span>
                </li>
              );
            })}
          </ul>
          <ReplyForm requestId={t.id} canSolve={answers} solved={t.status === "solved"} label={mine ? "Add to your message" : "Reply"} />
          {answers && (
            <a href={forDeveloper} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-11 items-center gap-2 text-sm font-bold text-mint-fg hover:underline">
              <WhatsAppLogo className="size-4" /> Send to developer on WhatsApp
            </a>
          )}
        </div>
      </li>
    );
  };

  return (
    <>
      <PageHeader icon={Headset} title="Support"
        subtitle={answers ? `${waiting ?? 0} waiting, ${solved ?? 0} solved. Problems the team reports, with who sent them and what they were doing.` : "Tell the Admin about a problem. The answer comes back here."} />
      {answers ? (
        <>
          <ViewTabs label="Support" current={tab} tabs={[{ key: "new", label: "Waiting", count: waiting, href: "/admin/support" }, { key: "solved", label: "Solved", count: solved, href: "/admin/support?tab=solved" }]} />
          <Card className="mt-4">
            {threads.length ? <ul>{threads.map(thread)}</ul> : <CardBody><p className="text-ink-muted">{tab === "new" ? "Nothing is waiting. A new problem appears here by itself." : "Nothing has been solved yet."}</p></CardBody>}
          </Card>
        </>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-2 lg:gap-5">
          <Card><CardHeader title="Report a problem" icon={Headset} /><CardBody><AskForm who={who} page={sp.from?.startsWith("/admin") ? sp.from : ""} /></CardBody></Card>
          <Card><CardHeader title="Your messages" />
            {threads.length ? <ul>{threads.map(thread)}</ul> : <CardBody><p className="text-ink-muted">You have not reported anything yet.</p></CardBody>}
          </Card>
        </div>
      )}
    </>
  );
}
