-- Applied remotely via Supabase migration API.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.campaigns FROM anon;
GRANT SELECT ON TABLE public.campaigns TO anon;
GRANT SELECT, UPDATE ON TABLE public.campaigns TO authenticated;

DROP POLICY IF EXISTS "Admin full campaigns" ON public.campaigns;
DROP POLICY IF EXISTS "Active admin update campaigns" ON public.campaigns;

CREATE POLICY "Active admin update campaigns"
ON public.campaigns
FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.admin_profiles ap
    WHERE ap.id = auth.uid() AND ap.role = 'admin' AND ap.is_active = true
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.admin_profiles ap
    WHERE ap.id = auth.uid() AND ap.role = 'admin' AND ap.is_active = true
  )
);
