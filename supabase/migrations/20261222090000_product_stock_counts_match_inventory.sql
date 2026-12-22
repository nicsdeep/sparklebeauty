-- Admin → Products' stock counts now match Inventory and its sidebar badge (Nicholas, 2026-12-22).
-- Before, Products counted whole products and treated a hidden product as having no stock, so it
-- showed 0 low and 82 out while Inventory showed 5 low and 16 out (badge 21). Now:
--   * the Low Stock card is the badge's number (options low or out: admin_stock_alert_counts()),
--     and Out of Stock is its out-of-stock options;
--   * stock is read as Inventory reads it: every stock row, hidden products included;
--   * filters: low = a product with any option at or under its reorder level (low or out, "needs
--     reorder"); out = any option with nothing available; in = no option needs reorder;
--   * each listed product's stock and state come back in 'stock' (out = every option out; low = any
--     option needs reorder), so the rows agree with the filters.
-- Same signature, rights and other rules as 20261215092000_admin_product_search.sql.

create or replace function public.admin_product_search(
  p_q text default null,
  p_category text default null,
  p_brand text default null,
  p_stock text default null,
  p_show text default null,
  p_sort text default null,
  p_offset integer default 0,
  p_limit integer default 20
)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $$
declare
  v_result jsonb;
begin
  if not public.is_admin() then
    raise exception 'Staff only' using errcode = '42501';
  end if;

  with words as (
    select w from regexp_split_to_table(lower(coalesce(p_q, '')), '\s+') as w where w <> ''
  ),
  avail as (
    select v.id as variant_id, v.product_id,
           coalesce(sum(l.quantity - l.reserved), 0) as available,
           coalesce(max(l.reorder_level), 0) as reorder_level
    from public.product_variants v
    left join public.inventory_levels l on l.variant_id = v.id
    where v.is_active
    group by v.id, v.product_id
  ),
  prods as (
    select p.id, p.name, p.created_at, p.is_featured, p.is_active, b.name as brand,
           c.slug as category, parent.slug as parent_category, c.name as category_name,
           sum(greatest(a.available, 0)) as available,
           bool_and(a.available <= 0) as all_out,
           bool_or(a.available <= 0) as any_out,
           bool_or(a.available <= a.reorder_level) as any_reorder,
           (select min(coalesce(pr.amount, 0)) from public.product_variants v
              left join public.product_prices pr on pr.variant_id = v.id
                and pr.tier_id = (select id from public.pricing_tiers where code = 'retail')
            where v.product_id = p.id and v.is_active) as min_price
    from public.products p
    join avail a on a.product_id = p.id
    join public.categories c on c.id = p.category_id
    left join public.categories parent on parent.id = c.parent_id
    left join public.brands b on b.id = p.brand_id
    group by p.id, b.name, c.slug, parent.slug, c.name
  ),
  states as (
    select prods.*, case when all_out then 'out' when any_reorder then 'low' else 'in' end as state
    from prods
  ),
  matched as (
    select s.*, row_number() over (order by
      case when p_sort = 'name' then s.name end asc,
      case when p_sort = 'price-asc' then s.min_price end asc,
      case when p_sort = 'price-desc' then s.min_price end desc,
      case when p_sort = 'stock' then s.available end asc,
      case when p_sort = 'newest' then s.created_at end desc,
      s.is_featured desc, s.name, s.id) as rn
    from states s
    where (p_category is null or s.category = p_category or s.parent_category = p_category)
      and (p_brand is null or s.brand = p_brand)
      and (p_stock is null or case p_stock when 'low' then s.any_reorder when 'out' then s.any_out when 'in' then not s.any_reorder else false end)
      and (p_show is null or (case p_show when 'featured' then s.is_featured when 'hidden' then not s.is_active else s.is_active end))
      and not exists (
        select 1 from words
        where strpos(lower(concat_ws(' ', s.name, s.brand, s.category_name,
          (select string_agg(concat_ws(' ', v.sku, v.name), ' ') from public.product_variants v
           where v.product_id = s.id and v.is_active))), words.w) = 0)
  )
  select jsonb_build_object(
    'total', (select count(*) from matched),
    'ids', (select coalesce(jsonb_agg(id order by rn), '[]'::jsonb) from matched
            where rn > greatest(coalesce(p_offset, 0), 0)
              and rn <= greatest(coalesce(p_offset, 0), 0) + least(greatest(coalesce(p_limit, 20), 1), 5000)),
    'stock', (select coalesce(jsonb_object_agg(id, jsonb_build_object('available', greatest(available, 0), 'state', state)), '{}'::jsonb) from matched
              where rn > greatest(coalesce(p_offset, 0), 0)
                and rn <= greatest(coalesce(p_offset, 0), 0) + least(greatest(coalesce(p_limit, 20), 1), 5000)),
    'totals', (select jsonb_build_object(
                 'products', count(*),
                 'addedLast30', count(*) filter (where created_at >= now() - interval '30 days'),
                 'low', (select c.low_stock + c.out_of_stock from public.admin_stock_alert_counts() c),
                 'lowOnly', (select c.low_stock from public.admin_stock_alert_counts() c),
                 'out', (select c.out_of_stock from public.admin_stock_alert_counts() c),
                 'featured', count(*) filter (where is_featured),
                 'hidden', count(*) filter (where not is_active))
               from states),
    'brands', (select coalesce(jsonb_agg(distinct brand), '[]'::jsonb) from states where brand is not null)
  ) into v_result;
  return v_result;
end;
$$;
