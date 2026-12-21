-- "Track your order" in the storefront bar linked to /order/track, which is not a page (it showed 404).
-- It now goes where the header and footer "Track Order" links go: the customer's orders on My Account.
update public.announcements set href = '/account#orders', updated_at = now()
where href = '/order/track';
