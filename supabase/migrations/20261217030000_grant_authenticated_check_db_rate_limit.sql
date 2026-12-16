-- Grant EXECUTE on public.check_db_rate_limit to authenticated and service_role (keeps Edge Function rate limits working)
GRANT EXECUTE ON FUNCTION public.check_db_rate_limit(character varying, integer, interval, text) TO authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.check_db_rate_limit(character varying, integer, interval, text) FROM PUBLIC, anon;
