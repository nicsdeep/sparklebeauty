-- Search by the name written in Sparkle's own product list (Nicholas, 2027-01-01).
-- When the products were imported their names were tidied ("400MLS" became "400 ml", "ANGLES"
-- "Angels", "S/S" "Small"), so typing a name as the shop has always written it found nothing for
-- 999 of 3,595 items. Each option now keeps that name, and every product search reads it:
--   * product_variants.list_name: the name as written in the shop's list; never shown to customers;
--   * shop_search() (the shop, its suggestions and the staff search) and admin_product_search()
--     (Admin, Products) also look in list_name; the Admin search now looks in the barcode too
--     (the old POS code), as the shop's already did. Nothing else in either function changes.
-- The POS searches on the device and reads the same column (app/admin/pos/product-finder.tsx).
-- The names themselves are loaded by the next migration.

alter table public.product_variants add column list_name text;
comment on column public.product_variants.list_name is 'The name as written in the shop''s own product list (the old POS). Search reads it; screens show the product''s name.';

CREATE OR REPLACE FUNCTION public.admin_product_search(p_q text DEFAULT NULL::text, p_category text DEFAULT NULL::text, p_brand text DEFAULT NULL::text, p_stock text DEFAULT NULL::text, p_show text DEFAULT NULL::text, p_sort text DEFAULT NULL::text, p_offset integer DEFAULT 0, p_limit integer DEFAULT 20)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
          (select string_agg(concat_ws(' ', v.sku, v.barcode, v.name, v.list_name), ' ') from public.product_variants v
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
$function$;

CREATE OR REPLACE FUNCTION public.shop_search(p_category text DEFAULT NULL::text, p_q text DEFAULT NULL::text, p_brand text DEFAULT NULL::text, p_color text DEFAULT NULL::text, p_length text DEFAULT NULL::text, p_size text DEFAULT NULL::text, p_min numeric DEFAULT NULL::numeric, p_max numeric DEFAULT NULL::numeric, p_in_stock boolean DEFAULT false, p_offers boolean DEFAULT false, p_sort text DEFAULT NULL::text, p_offset integer DEFAULT 0, p_limit integer DEFAULT 9)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with popular as (
    select u.id, u.ord
    from unnest(case when p_sort = 'bestselling' then array(select public.popular_product_ids(48)) end)
      with ordinality as u(id, ord)
  ),
  words as (
    select w from regexp_split_to_table(lower(coalesce(p_q, '')), '\s+') as w where w <> ''
  ),
  prods as (
    select p.id, p.name, p.created_at, p.is_featured, p.rating,
           coalesce(cardinality(p.image_urls), 0) > 0 as has_image,
           b.name as brand, pop.ord
    from public.products p
    join public.categories c on c.id = p.category_id
    left join public.brands b on b.id = p.brand_id
    left join popular pop on pop.id = p.id
    where p.is_active
      and (p_category is null or c.slug = p_category
           or c.parent_id = (select id from public.categories where slug = p_category))
      and (p_sort is distinct from 'bestselling' or pop.id is not null)
      and exists (select 1 from public.product_variants v where v.product_id = p.id and v.is_active)
      and not exists (
        select 1 from words
        where strpos(lower(concat_ws(' ', p.name, b.name, c.name,
          (select string_agg(concat_ws(' ', v.sku, v.barcode, v.name, v.list_name, v.color, v.shade, v.size,
                                       v.hair_length, v.hair_texture, v.hair_type, v.hair_style), ' ')
           from public.product_variants v where v.product_id = p.id and v.is_active))), words.w) = 0)
  ),
  stock as (
    select l.variant_id, sum(l.quantity - l.reserved) as available
    from public.inventory_levels l
    join public.inventory_locations loc on loc.id = l.location_id and loc.is_active
    join public.product_variants v on v.id = l.variant_id
    join prods on prods.id = v.product_id
    group by l.variant_id
  ),
  vars as (
    select v.product_id,
           coalesce(v.color, v.shade) as color, v.hair_length, v.size,
           coalesce(pr.amount, 0) as price,
           (p_color is null or coalesce(v.color, v.shade) = p_color) as f_color,
           (p_length is null or v.hair_length = p_length) as f_length,
           (p_size is null or v.size = p_size) as f_size,
           (not coalesce(p_in_stock, false) or coalesce(s.available, 0) > 0)
             and (p_min is null or coalesce(pr.amount, 0) >= p_min)
             and (p_max is null or coalesce(pr.amount, 0) <= p_max)
             and (not coalesce(p_offers, false) or coalesce(pr.compare_at_amount, 0) <> 0) as f_rest
    from public.product_variants v
    join prods on prods.id = v.product_id
    left join public.product_prices pr on pr.variant_id = v.id
      and pr.tier_id = (select id from public.pricing_tiers where code = 'retail')
    left join stock s on s.variant_id = v.id
    where v.is_active
  ),
  flags as (
    select prods.*,
           (p_brand is null or prods.brand = p_brand) as brand_ok,
           min(vars.price) as min_price,
           bool_or(f_color and f_length and f_size and f_rest) as m_all,
           bool_or(f_length and f_size and f_rest) as m_no_color,
           bool_or(f_color and f_size and f_rest) as m_no_length,
           bool_or(f_color and f_length and f_rest) as m_no_size
    from prods join vars on vars.product_id = prods.id
    group by prods.id, prods.name, prods.created_at, prods.is_featured, prods.rating, prods.has_image, prods.brand, prods.ord
  ),
  ranked as (
    select id, row_number() over (order by
      case when p_sort like 'price-%' then 0 else (not has_image)::int end,
      case when p_sort = 'price-asc' then min_price end asc nulls last,
      case when p_sort = 'price-desc' then min_price end desc nulls last,
      case when p_sort = 'newest' then created_at end desc nulls last,
      case when p_sort = 'newest' then id end asc nulls last,
      case when p_sort = 'rating' then rating end desc nulls last,
      case when p_sort = 'bestselling' then ord end asc nulls last,
      is_featured desc, name, id) as rn
    from flags
    where brand_ok and m_all
  )
  select jsonb_build_object(
    'total', (select count(*) from ranked),
    'ids', (select coalesce(jsonb_agg(id order by rn), '[]'::jsonb) from ranked
            where rn > greatest(coalesce(p_offset, 0), 0)
              and rn <= greatest(coalesce(p_offset, 0), 0) + least(greatest(coalesce(p_limit, 9), 1), 500)),
    'brands', (select coalesce(jsonb_agg(jsonb_build_object('value', brand, 'count', n) order by brand), '[]'::jsonb)
               from (select brand, count(*) as n from flags where brand is not null and m_all group by brand) b),
    'colors', (select coalesce(jsonb_agg(distinct vars.color), '[]'::jsonb) from vars join flags f on f.id = vars.product_id
               where f.brand_ok and f.m_no_color and vars.f_length and vars.f_size and vars.color is not null),
    'lengths', (select coalesce(jsonb_agg(distinct vars.hair_length), '[]'::jsonb) from vars join flags f on f.id = vars.product_id
                where f.brand_ok and f.m_no_length and vars.f_color and vars.f_size and vars.hair_length is not null),
    'sizes', (select coalesce(jsonb_agg(distinct vars.size), '[]'::jsonb) from vars join flags f on f.id = vars.product_id
              where f.brand_ok and f.m_no_size and vars.f_color and vars.f_length and vars.size is not null),
    'price_min', (select min(price) from vars),
    'price_max', (select max(price) from vars)
  );
$function$;
