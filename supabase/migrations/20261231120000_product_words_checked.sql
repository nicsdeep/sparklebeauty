-- Admin, Products, Card descriptions (2026-12-31): staff go through the products, let AI draft the
-- line shown on a product card, and publish the ones they approve. This records when a person
-- last checked a product's line (approved a draft, or chose to keep the wording as it is), so the
-- screen can list what is still to do. It is not shown to customers and holds no product fact.
alter table public.products add column words_checked_at timestamptz;
comment on column public.products.words_checked_at is
  'When staff last checked the card description (details.short_description) in Admin, Products, Card descriptions. Null: not yet checked.';
create index products_words_unchecked on public.products (name) where words_checked_at is null and is_active;
