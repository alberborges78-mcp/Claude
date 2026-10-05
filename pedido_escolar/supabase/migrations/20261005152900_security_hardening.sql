-- Applied remotely via Supabase migration API.
-- Remove dangerous table-level privileges from the public anonymous role.
REVOKE TRUNCATE, REFERENCES, TRIGGER ON TABLE public.campaign_prices FROM anon;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON TABLE public.public_order_lookup_tokens FROM anon;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON TABLE public.schools FROM anon;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON TABLE public.stores FROM anon;

-- Internal event-trigger helper must not be callable through PostgREST RPC.
REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated;

-- Legacy order creation RPC is unused by the current application.
-- Current public checkout uses public.rpc_create_order(...).
REVOKE EXECUTE ON FUNCTION public.rpc_create_order_from_json(jsonb) FROM PUBLIC, anon, authenticated;
