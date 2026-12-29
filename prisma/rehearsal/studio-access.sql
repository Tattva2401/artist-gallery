-- Disposable rehearsal ONLY. Outside the migration chain. The test supplies
-- a transaction, a local marker and the previous Prisma layout. Never run
-- against a connected project. Storage and other creators are separate reviews.
DO $review$
DECLARE
  expected text[] := ARRAY['Address','Artwork','Commission','Order','OrderItem',
                           'PrintVariant','_prisma_migrations'];
  item text;
BEGIN
  IF current_setting('studio.rehearsal',true) IS DISTINCT FROM 'disposable' THEN
    RAISE EXCEPTION 'Missing disposable rehearsal marker';
  END IF;
  IF current_user <> 'postgres' OR
     (SELECT count(*) FROM pg_roles WHERE rolname IN ('anon','authenticated')
        AND NOT rolsuper AND NOT rolbypassrls AND NOT has_schema_privilege(oid,'public','CREATE')) <> 2 OR
     (SELECT count(*) FROM pg_class WHERE relnamespace='public'::regnamespace
        AND relkind IN ('r','p')) <> cardinality(expected) OR
     (SELECT count(*) FROM pg_class WHERE relnamespace='public'::regnamespace
        AND relkind='r' AND relname=ANY(expected) AND relowner='postgres'::regrole
        AND NOT relforcerowsecurity) <> cardinality(expected) THEN
    RAISE EXCEPTION 'Unexpected table, owner or role configuration';
  END IF;

  FOREACH item IN ARRAY expected LOOP
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon, authenticated',item);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',item);
  END LOOP;
  -- This affects future postgres-created tables throughout public.
  ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
    REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated;

  IF EXISTS (
    SELECT FROM pg_roles r CROSS JOIN pg_class c
    WHERE r.rolname IN ('anon','authenticated') AND c.relnamespace='public'::regnamespace
      AND c.relname=ANY(expected) AND (
        pg_has_role(r.oid,c.relowner,'MEMBER') OR
        has_table_privilege(r.oid,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN') OR
        has_any_column_privilege(r.oid,c.oid,'SELECT,INSERT,UPDATE,REFERENCES'))
  ) THEN
    RAISE EXCEPTION 'Unexpected inherited or residual access';
  END IF;
  -- A schema-only revoke cannot cancel global or inherited defaults.
  IF EXISTS (
    SELECT FROM pg_default_acl d CROSS JOIN LATERAL aclexplode(d.defaclacl) x
    JOIN pg_roles r ON r.rolname IN ('anon','authenticated')
    WHERE d.defaclrole='postgres'::regrole AND d.defaclobjtype='r'
      AND d.defaclnamespace IN (0,'public'::regnamespace)
      AND (x.grantee=0 OR pg_has_role(r.oid,NULLIF(x.grantee,0),'MEMBER'))
  ) THEN
    RAISE EXCEPTION 'Unexpected residual default privileges';
  END IF;
END
$review$;
