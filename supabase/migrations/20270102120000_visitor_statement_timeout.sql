-- A visitor's page was given 3 seconds at the database, a signed-in person's 8. Straight after a
-- site update, when many pages ask at once on this small database, the shop's search (about half a
-- second alone) sometimes passed 3 seconds and the page showed "Something went wrong" (error_log:
-- "Shop search failed: canceling statement due to statement timeout", on /, /shop and a product
-- page, 2026-12-27 to 2027-01-02). Visitors now get the same 8 seconds as everyone else. What a
-- visitor may read or call is unchanged.
alter role anon set statement_timeout = '8s';
notify pgrst, 'reload config';
