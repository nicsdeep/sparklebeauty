-- Label audit for catalogue work from Sparkle's own product photos (Nicholas, 2026-12-09).
--
-- One row per product, or per option when a photo shows one size or colour, holding:
--   * label_text: the exact text read from the photo(s), kept as it is printed (spelling included),
--     so the cleaned customer-facing wording can always be checked against the source;
--   * source_photos: the photo file names it came from;
--   * review_flags: what still needs a person, e.g. 'price' (temporary price, "Needs Price Review"),
--     'size', 'details', 'claims' (medical/whitening/weight-loss claims held back), 'match',
--     'duplicate', 'photo';
--   * review_note: what to check, in plain words.
-- A row is open while it has flags and reviewed_at is null. Staff only: none of this is shown to shoppers.

create table public.product_label_audit (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  variant_id uuid references public.product_variants (id) on delete cascade,
  source_photos text[] not null default '{}',
  label_text jsonb not null default '{}'::jsonb,
  review_flags text[] not null default '{}'
    check (review_flags <@ array['price', 'size', 'details', 'claims', 'match', 'duplicate', 'photo']::text[]),
  review_note text,
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create index product_label_audit_product_idx on public.product_label_audit (product_id);
create index product_label_audit_variant_idx on public.product_label_audit (variant_id);
create index product_label_audit_open_idx on public.product_label_audit (created_at)
  where reviewed_at is null and review_flags <> '{}';

alter table public.product_label_audit enable row level security;

create policy "product_label_audit select (staff)" on public.product_label_audit
  for select to authenticated using ((select public.is_admin()));
create policy "product_label_audit insert (staff)" on public.product_label_audit
  for insert to authenticated with check ((select public.is_admin()));
create policy "product_label_audit update (staff)" on public.product_label_audit
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "product_label_audit delete (admin)" on public.product_label_audit
  for delete to authenticated using ((select public.is_role_admin()));
