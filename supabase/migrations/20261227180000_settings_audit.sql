-- Audit trail (completeness gap F4): changes to the shop settings were the one staff action
-- not written to activity_log. This records who changed them and which settings changed.
create or replace function public.store_settings_audit()
returns trigger
language plpgsql security definer set search_path to 'public'
as $function$
declare
  v_changed text[];
begin
  select array_agg(n.key order by n.key) into v_changed
  from jsonb_each(to_jsonb(new)) n
  where n.key <> 'updated_at' and n.value is distinct from (to_jsonb(old) -> n.key);
  if v_changed is not null then
    insert into public.activity_log (actor_id, action, entity_type, details)
    values (auth.uid(), 'settings.updated', 'settings', jsonb_build_object('changed', to_jsonb(v_changed)));
  end if;
  return new;
end;
$function$;
revoke all on function public.store_settings_audit() from public, anon, authenticated;

create trigger store_settings_audit after update on public.store_settings
  for each row execute function public.store_settings_audit();

create index if not exists activity_log_created_idx on public.activity_log (created_at desc);
