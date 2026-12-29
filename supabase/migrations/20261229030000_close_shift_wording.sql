-- The words cashiers use (AGENTS.md section 10, rule 17: "Close Shift", not "End of Day"). The
-- permission's name in Team, Roles and Permissions still said "end-of-day". Only the wording changes.
update public.permissions set label = 'Close own shift and count the cash' where key = 'pos.close_till';
update public.permissions set label = 'See other cashiers'' sales and shift closes' where key = 'pos.view_all';
