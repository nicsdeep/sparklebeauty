-- Pictures with a problem (Nicholas, 2026-12-31): the help form takes screenshots and photos, so
-- nobody has to describe a screen in words. They are kept in a private bucket; only the person
-- who sent them and whoever may answer can see them (the pages hand out short-lived links).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('support', 'support', false, 5242880, array['image/jpeg', 'image/png', 'image/webp']);

-- A team member puts pictures only in their own folder (<their id>/...).
create policy "support pictures upload (own folder)" on storage.objects for insert to authenticated
  with check (bucket_id = 'support' and (select public.is_admin()) and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "support pictures read (own or answerer)" on storage.objects for select to authenticated
  using (bucket_id = 'support' and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.has_permission('support.answer'))));

alter table public.support_messages
  add column pictures text[] not null default '{}' check (cardinality(pictures) <= 4);

-- support_send() now takes the pictures' storage paths; each must be in the sender's own folder.
drop function public.support_send(text, text, text);
create function public.support_send(p_topic text, p_message text, p_page text, p_pictures text[] default '{}')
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
  if exists (select 1 from unnest(coalesce(p_pictures, '{}')) as p(path) where p.path not like auth.uid()::text || '/%') then
    raise exception 'Those pictures could not be attached. Please add them again.';
  end if;
  insert into public.support_requests (sender, topic, page)
  values (auth.uid(), p_topic, nullif(left(btrim(coalesce(p_page, '')), 200), ''))
  returning id into v_id;
  insert into public.support_messages (request_id, author, body, pictures)
  values (v_id, auth.uid(), btrim(p_message), coalesce(p_pictures, '{}'));
  return v_id;
end;
$$;
revoke all on function public.support_send(text, text, text, text[]) from public, anon;
grant execute on function public.support_send(text, text, text, text[]) to authenticated;
