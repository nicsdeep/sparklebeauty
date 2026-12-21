-- Reset demo is removed (Nicholas, 2026-12-21). reset_demo() ran demo_seed(), which deletes every product,
-- order and customer and reloads the demo catalogue: on a database holding the real catalogue that would wipe it.
-- It also no longer ran (held till sales block deleting variants). Nothing else calls these functions.
drop function public.reset_demo();
drop function public.demo_seed();
drop function public.demo_images();
drop function public.demo_kids_collection();
drop function public.demo_ratings();
drop function public.demo_product_details();
