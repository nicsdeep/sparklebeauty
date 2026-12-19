-- The storefront bar's four messages, as Nicholas set them on 2026-12-19, shown one at a time.
-- "Original products, trusted brands" stays as an inactive message admins can switch back on.
update public.announcements set is_active = false, sort_order = 5, updated_at = now()
where sort_order = 2;

update public.announcements set text = 'Free delivery in Nairobi on orders over *KES {free_threshold}*',
  mobile_text = 'Free Nairobi delivery over *KES {free_threshold}*', icon = 'truck', href = '/delivery',
  is_active = true, updated_at = now()
where sort_order = 1;

update public.announcements set text = 'Fast, reliable delivery across Kenya', mobile_text = 'Fast, reliable delivery across Kenya',
  icon = 'shield', href = '/delivery', is_active = true, updated_at = now()
where sort_order = 3;

update public.announcements set text = 'Track your order from purchase to delivery', mobile_text = 'Track your order to delivery',
  icon = 'package', href = '/order/track', is_active = true, updated_at = now()
where sort_order = 4;

insert into public.announcements (text, mobile_text, icon, href, is_active, sort_order)
values ('Countrywide delivery available', 'Countrywide delivery available', 'map-pin', '/delivery', true, 2);
