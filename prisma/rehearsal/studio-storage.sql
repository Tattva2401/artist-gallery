-- Disposable fixture ONLY. Run independently from the catalogue transaction.
-- Restrict browser access to object metadata and writes on these buckets only.
-- The legacy public URL service is independent. Do not change its public flag.
DO $review$
BEGIN
  IF current_setting('studio.rehearsal',true) IS DISTINCT FROM 'disposable'
     OR current_user <> 'studio_fixture_storage_owner' THEN
    RAISE EXCEPTION 'Missing disposable marker or wrong Storage policy owner';
  END IF;
  IF NOT EXISTS (SELECT FROM pg_class WHERE oid='storage.objects'::regclass
      AND relowner=current_user::regrole AND relrowsecurity)
    OR (SELECT count(*) FROM pg_roles WHERE rolname IN ('anon','authenticated')
      AND NOT rolsuper AND NOT rolbypassrls
      AND NOT pg_has_role(oid,current_user::regrole,'MEMBER')) <> 2 THEN
    RAISE EXCEPTION 'Unexpected Storage owner, browser role or row protection';
  END IF;
END
$review$;

CREATE POLICY studio_rehearsal_private ON storage.objects AS RESTRICTIVE
  FOR ALL TO anon, authenticated
  USING (bucket_id NOT IN ('artworks','studio-artworks'))
  WITH CHECK (bucket_id NOT IN ('artworks','studio-artworks'));
