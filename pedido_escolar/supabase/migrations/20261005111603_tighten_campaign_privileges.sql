-- Applied remotely via Supabase migration API.
REVOKE INSERT, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.campaigns FROM authenticated;
GRANT SELECT, UPDATE ON TABLE public.campaigns TO authenticated;
