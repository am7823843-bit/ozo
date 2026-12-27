-- Restore EXECUTE permission on SECURITY DEFINER RLS helper functions for anon and authenticated roles.
-- Fixes 42501 / 401 Unauthorized ("permission denied for function is_admin / is_mart_operator") on public table reads.

GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_captain() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_mart_operator() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_super_admin() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_city_manager() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_city_manager_for_city(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_city_manager_for_mart(uuid) TO anon, authenticated;
