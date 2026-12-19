-- in_nairobi(): the county decides; the town counts only when there is no county (older saved
-- addresses). Checkout starts with the town "Nairobi", so a customer who picked Uasin Gishu and
-- left the town as it was counted as Nairobi: no courier asked for, and the Nairobi fee charged.
-- lib/format.ts inNairobi() mirrors this.
create or replace function public.in_nairobi(p_delivery jsonb)
returns boolean
language sql
immutable
set search_path to 'public'
as $$
  select case
    when coalesce(trim(p_delivery->>'county'), '') <> '' then lower(trim(p_delivery->>'county')) = 'nairobi'
    else coalesce(lower(trim(p_delivery->>'city')) = 'nairobi', false)
  end;
$$;
