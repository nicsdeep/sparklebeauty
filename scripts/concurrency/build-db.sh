#!/bin/bash
# Builds a private Postgres database with every migration applied, for the concurrency test.
# usage: scripts/concurrency/build-db.sh [dbname]     (connection from PGHOST/PGPORT/PGUSER)
set -u
here="$(cd "$(dirname "$0")" && pwd)"; db="${1:-sparkle_concurrency}"
P="psql -v ON_ERROR_STOP=1 -q"
$P -d postgres -c "drop database if exists $db" -c "create database $db" 2>&1 | grep -v NOTICE
$P -d postgres -Atc "select 1 from pg_roles where rolname = 'anon'" | grep -q 1 && skip_roles=1 || skip_roles=0
if [ $skip_roles = 1 ]; then grep -v "^create role\|^grant anon" "$here/supabase-stubs.sql" | $P -d "$db" || exit 1; else $P -d "$db" -f "$here/supabase-stubs.sql" || exit 1; fi
fail=0
for f in "$here"/../../supabase/migrations/*.sql; do
  # pg_cron and pg_net are Supabase extensions; their calls are stubbed.
  out=$(sed -E 's/^(create extension if not exists pg_(cron|net)[^;]*;)/-- \1/' "$f" | $P -d "$db" 2>&1 | grep -E "ERROR|FATAL" -A3)
  if [ -n "$out" ]; then echo "$(basename "$f"): $out"; fail=1; fi
  # The two price lists were created before the first migration was written.
  $P -d "$db" -Atc "do \$\$ begin if to_regclass('public.pricing_tiers') is not null and not exists (select 1 from public.pricing_tiers) then insert into public.pricing_tiers (name, code, is_wholesale) values ('Retail', 'retail', false), ('Wholesale', 'wholesale', true); end if; end \$\$"
done
exit $fail
