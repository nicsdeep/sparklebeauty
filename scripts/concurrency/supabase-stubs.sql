-- Stand-ins for the parts of Supabase the migrations refer to, so they apply to plain Postgres.
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls; create role supabase_auth_admin nologin; create role authenticator noinherit login;
grant anon, authenticated, service_role to authenticator; grant anon, authenticated, service_role to postgres;
create schema extensions; create extension pgcrypto with schema extensions; create extension "uuid-ossp" with schema extensions;
grant usage on schema extensions, public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
create schema auth; grant usage on schema auth to anon, authenticated, service_role;
create table auth.users (instance_id uuid, id uuid primary key default gen_random_uuid(), aud text, role text, email text unique, encrypted_password text, email_confirmed_at timestamptz,
  invited_at timestamptz, confirmation_token text default '', confirmation_sent_at timestamptz, recovery_token text default '', recovery_sent_at timestamptz, email_change_token_new text default '', email_change text default '',
  email_change_sent_at timestamptz, last_sign_in_at timestamptz, raw_app_meta_data jsonb, raw_user_meta_data jsonb, is_super_admin boolean, created_at timestamptz default now(), updated_at timestamptz default now(),
  phone text, phone_confirmed_at timestamptz, phone_change text default '', phone_change_token text default '', phone_change_sent_at timestamptz, email_change_token_current text default '', email_change_confirm_status smallint default 0,
  banned_until timestamptz, reauthentication_token text default '', reauthentication_sent_at timestamptz, is_sso_user boolean default false, deleted_at timestamptz, is_anonymous boolean default false);
create table auth.identities (provider_id text, user_id uuid references auth.users on delete cascade, identity_data jsonb, provider text, last_sign_in_at timestamptz, created_at timestamptz, updated_at timestamptz, email text, id uuid primary key default gen_random_uuid(), unique (provider_id, provider));
create table auth.sessions (id uuid primary key default gen_random_uuid(), user_id uuid references auth.users on delete cascade);
create function auth.uid() returns uuid language sql stable as $$ select nullif(coalesce(current_setting('request.jwt.claim.sub', true), current_setting('request.jwt.claims', true)::jsonb->>'sub'), '')::uuid $$;
create function auth.role() returns text language sql stable as $$ select coalesce(current_setting('request.jwt.claims', true)::jsonb->>'role', 'anon') $$;
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create schema realtime; grant usage on schema realtime to anon, authenticated, service_role;
create table realtime.messages (id bigserial primary key, payload jsonb, event text, topic text, private boolean, inserted_at timestamptz default clock_timestamp()); alter table realtime.messages enable row level security;
create function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void language sql security definer as $$ insert into realtime.messages (payload, event, topic, private) values (payload, event, topic, private) $$;
create function realtime.topic() returns text language sql stable as $$ select nullif(current_setting('realtime.topic', true), '') $$;
create schema storage; create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid); alter table storage.objects enable row level security;
create schema cron; create function cron.schedule(text, text, text) returns bigint language sql as $$ select 1::bigint $$; create function cron.unschedule(text) returns boolean language sql as $$ select true $$;
create schema net; create function net.http_get(url text, timeout_milliseconds int default 5000) returns bigint language sql as $$ select 1::bigint $$;
create schema supabase_migrations; create table supabase_migrations.schema_migrations (version text primary key, name text);
