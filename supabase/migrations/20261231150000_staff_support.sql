-- Staff support (Nicholas, 2026-12-31): a cashier or manager writes a problem, the Admin sees it at
-- once with who sent it, when, and the page they were on, and answers in the same thread.
-- The Admin's own "Contact support" goes to the developer on WhatsApp and is not stored here.
--
-- Two new permissions (AGENTS section 10, rule 17): every role may ask; only the Admin answers
-- until the Admin ticks it for a Manager or Associate Manager (never a Cashier).
insert into public.permissions (key, area, label, sort, admin_only, cashier_allowed, has_limit)
values ('support.ask', 'Support', 'Report a problem to the Admin', 120, false, true, false),
       ('support.answer', 'Support', 'See and answer problems staff report', 121, false, false, false);
insert into public.role_permissions (role, permission, allowed)
select r.role, p.key, p.key = 'support.ask'
from (select distinct role from public.role_permissions) r
cross join (values ('support.ask'), ('support.answer')) as p(key);

create table public.support_requests (
  id uuid primary key default gen_random_uuid(),
  sender uuid not null references public.profiles (id),
  topic text not null check (topic in ('payment', 'product', 'screen', 'other')),
  -- The Admin page the sender was on when they asked ("what they were doing").
  page text check (page is null or char_length(page) <= 200),
  status text not null default 'new' check (status in ('new', 'solved')),
  solved_by uuid references public.profiles (id),
  solved_at timestamptz,
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  -- Whose turn it is: true while the sender's message is the latest (waiting for an answer).
  last_from_sender boolean not null default true
);
create index support_requests_waiting on public.support_requests (last_message_at desc) where status = 'new';
create index support_requests_sender on public.support_requests (sender, last_message_at desc);

create table public.support_messages (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.support_requests (id) on delete cascade,
  author uuid not null references public.profiles (id),
  body text not null check (char_length(btrim(body)) between 2 and 1000),
  created_at timestamptz not null default now()
);
create index support_messages_request on public.support_messages (request_id, created_at);

-- Row Level Security: a person reads their own requests; whoever may answer reads all.
-- Nothing is written directly: the three functions below are the only way in.
alter table public.support_requests enable row level security;
alter table public.support_messages enable row level security;
create policy "support requests read (own or answerer)" on public.support_requests for select to authenticated
  using (sender = (select auth.uid()) or (select public.has_permission('support.answer')));
create policy "support messages read (own or answerer)" on public.support_messages for select to authenticated
  using (exists (select 1 from public.support_requests r where r.id = request_id));

-- A new problem: the request and its first message, in one transaction.
create function public.support_send(p_topic text, p_message text, p_page text)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $$
declare v_id uuid;
begin
  if not public.has_permission('support.ask') then
    raise exception 'You do not have permission to report a problem.';
  end if;
  if (select count(*) from public.support_requests where sender = auth.uid() and created_at > now() - interval '1 hour') >= 20 then
    raise exception 'You have sent many messages this hour. Please call the Admin.';
  end if;
  insert into public.support_requests (sender, topic, page)
  values (auth.uid(), p_topic, nullif(left(btrim(coalesce(p_page, '')), 200), ''))
  returning id into v_id;
  insert into public.support_messages (request_id, author, body) values (v_id, auth.uid(), btrim(p_message));
  return v_id;
end;
$$;

-- Another message in a thread: from its sender, or from someone who may answer. The request is
-- locked first, so two answers at once land one after the other. A sender writing on a solved
-- request opens it again.
create function public.support_reply(p_request uuid, p_body text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare r public.support_requests;
begin
  select * into r from public.support_requests where id = p_request for update;
  if not found then raise exception 'That message was not found.'; end if;
  if r.sender = auth.uid() then
    if not public.has_permission('support.ask') then raise exception 'You do not have permission to report a problem.'; end if;
  elsif not public.has_permission('support.answer') then
    raise exception 'You do not have permission to answer this.';
  end if;
  insert into public.support_messages (request_id, author, body) values (p_request, auth.uid(), btrim(p_body));
  update public.support_requests
     set last_message_at = now(), last_from_sender = (r.sender = auth.uid()),
         status = case when r.sender = auth.uid() then 'new' else status end,
         solved_by = case when r.sender = auth.uid() then null else solved_by end,
         solved_at = case when r.sender = auth.uid() then null else solved_at end
   where id = p_request;
end;
$$;

create function public.support_solve(p_request uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if not public.has_permission('support.answer') then
    raise exception 'You do not have permission to answer this.';
  end if;
  update public.support_requests set status = 'solved', solved_by = auth.uid(), solved_at = now()
   where id = p_request and status = 'new';
end;
$$;

revoke all on function public.support_send(text, text, text) from public, anon;
revoke all on function public.support_reply(uuid, text) from public, anon;
revoke all on function public.support_solve(uuid) from public, anon;
grant execute on function public.support_send(text, text, text) to authenticated;
grant execute on function public.support_reply(uuid, text) to authenticated;
grant execute on function public.support_solve(uuid) to authenticated;

-- Live: staff screens re-read when a request or a message changes (CONCURRENCY_DOCTRINE).
create trigger support_requests_broadcast after insert or update on public.support_requests
  for each statement execute function public.broadcast_admin();
create trigger support_messages_broadcast after insert or update on public.support_messages
  for each statement execute function public.broadcast_admin();
