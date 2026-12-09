-- Email skeleton (Nicholas, 2026-12-10: "we will configure email later, or we can have the skeleton in place").
-- Emails are queued here now, so nothing is lost before an email provider is connected. Nothing sends them yet:
-- when a provider is chosen, a sender (a Supabase Edge Function or a server job) takes 'queued' rows, sends them,
-- and sets status to 'sent' or 'failed'. `link_path` is a site path; the sender adds the site's address.

create table public.email_outbox (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('review_request')),
  to_email text not null,
  to_name text,
  subject text not null,
  body_text text not null,
  link_path text,
  order_id uuid references public.orders (id) on delete set null,
  status text not null default 'queued' check (status in ('queued', 'sent', 'failed', 'cancelled')),
  attempts integer not null default 0,
  last_error text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);

create index email_outbox_queued_idx on public.email_outbox (created_at) where status = 'queued';
create unique index email_outbox_one_review_request on public.email_outbox (order_id) where kind = 'review_request';

alter table public.email_outbox enable row level security;

-- Staff can see and cancel queued emails; rows are written only by database functions.
create policy "email_outbox select (staff)" on public.email_outbox
  for select to authenticated using ((select public.is_admin()));
create policy "email_outbox update (staff)" on public.email_outbox
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "email_outbox delete (admin)" on public.email_outbox
  for delete to authenticated using ((select public.is_role_admin()));

-- The review request (migration 20261210090000) now also queues an email when the customer has an address.
create or replace function public.request_order_review()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_link text := '/order/' || new.order_number || '#rate';
  v_email text;
  v_name text;
begin
  if new.customer_id is not null
     and new.status in ('delivered', 'completed')
     and (tg_op = 'INSERT' or old.status not in ('delivered', 'completed'))
     and not exists (select 1 from public.notifications n where n.user_id = new.customer_id and n.link = v_link) then
    insert into public.notifications (user_id, title, body, link)
    values (new.customer_id, 'How was your order?',
            'Rate the items from order ' || new.order_number || '. Your review helps other shoppers.', v_link);

    select nullif(btrim(p.email), ''), p.full_name into v_email, v_name from public.profiles p where p.id = new.customer_id;
    if v_email is not null then
      insert into public.email_outbox (kind, to_email, to_name, subject, body_text, link_path, order_id)
      values ('review_request', v_email, v_name, 'How was your Sparkle order ' || new.order_number || '?',
              'Hi ' || coalesce(split_part(v_name, ' ', 1), 'there') || E',\n\nThank you for shopping with Sparkle Beauty & Cosmetics. '
              || 'How did the items from order ' || new.order_number || E' work for you?\n\n'
              || E'Rate them here (it takes a minute and helps other shoppers choose):\n{link}\n\nSparkle Beauty & Cosmetics',
              v_link, new.id)
      on conflict do nothing;
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.request_order_review() from public;
