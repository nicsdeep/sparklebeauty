-- Honest social proof (Nicholas, 2026-12-09): real sales counts on product pages, and a request to
-- review once an order arrives. No invented reviews or numbers.

-- 1. Sales counts start from this date, so demo and test orders made before the shop went live don't count.
alter table public.store_settings add column sales_count_since date not null default date '2026-12-10';

-- Units sold per product from real orders (not cancelled) since store_settings.sales_count_since.
-- SECURITY DEFINER because visitors can't read orders; it returns only a total per product.
create or replace function public.product_sold_counts(p_ids uuid[])
returns table (product_id uuid, units integer)
language sql
stable
security definer
set search_path = public
as $$
  select oi.product_id, sum(oi.quantity)::integer
  from public.order_items oi
  join public.orders o on o.id = oi.order_id
  where oi.product_id = any(p_ids[1:100])
    and o.status <> 'cancelled'
    and o.created_at >= (select coalesce(max(s.sales_count_since), date '2026-12-10') from public.store_settings s)
  group by oi.product_id;
$$;

revoke all on function public.product_sold_counts(uuid[]) from public;
grant execute on function public.product_sold_counts(uuid[]) to anon, authenticated;

-- 2. When an order with a customer account is delivered or completed (including a till sale to a
-- known customer), send one notification asking them to rate what they bought.
create or replace function public.request_order_review()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.customer_id is not null
     and new.status in ('delivered', 'completed')
     and (tg_op = 'INSERT' or old.status is distinct from new.status)
     and (tg_op = 'INSERT' or old.status not in ('delivered', 'completed'))
     and not exists (select 1 from public.notifications n
                     where n.user_id = new.customer_id and n.link = '/order/' || new.order_number || '#rate') then
    insert into public.notifications (user_id, title, body, link)
    values (new.customer_id, 'How was your order?',
            'Rate the items from order ' || new.order_number || '. Your review helps other shoppers.',
            '/order/' || new.order_number || '#rate');
  end if;
  return new;
end;
$$;

revoke all on function public.request_order_review() from public;

create trigger orders_request_review
after insert or update of status on public.orders
for each row execute function public.request_order_review();
