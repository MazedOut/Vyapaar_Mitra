-- 007_service_role_grants.sql
-- Ensures the server-side service_role key has table/view/function privileges on public schema objects.
-- Safe to run more than once (fixes TC-29 in requests/hardik.md).

grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

alter default privileges in schema public grant select, insert, update, delete on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to service_role;
alter default privileges in schema public grant execute on functions to service_role;
