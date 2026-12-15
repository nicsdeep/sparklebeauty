-- Shop search in the database: filtering, sorting, paging and the filter options of the Shop page.
-- Before this, every Shop page read the whole catalogue (1,640 products with their options, prices
-- and stock) and filtered it in the app. Now the database returns one page of product ids, the total
-- and the filter options, and the app reads only the products it shows.
--
-- Same rules as before (lib/shop-filters.ts):
--   * category includes its subcategories; search needs every word somewhere in the name, brand,
--     category or any option's SKU, barcode, name, colour, shade, size or hair details;
--   * one option has to pass every option filter (colour, length, size, in stock, price, offer);
--   * each filter's options are worked out from the products matching the *other* filters;
--   * products with their own photo come first, except in price sorts.
-- security definer: it reads stock (inventory_levels), which visitors can't read directly, and
-- returns only whether an option is in stock, like get_variant_stock().

create function public.shop_search(
  p_category text default null,
  p_q text default null,
  p_brand text default null,
  p_color text default null,
  p_length text default null,
  p_size text default null,
  p_min numeric default null,
  p_max numeric default null,
  p_in_stock boolean default false,
  p_offers boolean default false,
  p_sort text default null,
  p_offset integer default 0,
  p_limit integer default 9
)
returns jsonb
language sql
stable
security definer
set search_path to 'public'
as $$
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
          (select string_agg(concat_ws(' ', v.sku, v.barcode, v.name, v.color, v.shade, v.size,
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
              and rn <= greatest(coalesce(p_offset, 0), 0) + least(greatest(coalesce(p_limit, 9), 1), 100)),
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
$$;

revoke execute on function public.shop_search(text, text, text, text, text, text, numeric, numeric, boolean, boolean, text, integer, integer) from public;
grant execute on function public.shop_search(text, text, text, text, text, text, numeric, numeric, boolean, boolean, text, integer, integer) to anon, authenticated;
