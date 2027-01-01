-- Authorised inventory only. Return metadata and totals, never customer rows.
-- Both local layouts require the four core catalogue/order tables.
-- Stop on any error. An incomplete result is unknown, never a zero count.
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '15s';
SET LOCAL lock_timeout = '2s';
-- Fail if row policies would silently filter results. This grants no privileges.
SET LOCAL row_security = off;

WITH expected(name) AS (
  VALUES ('Artwork'), ('Commission'), ('CommissionRequest'), ('PrintVariant'),
         ('Order'), ('OrderItem'), ('Address'), ('_prisma_migrations')
)
SELECT e.name AS relation_name, c.oid IS NOT NULL AS present,
       c.relrowsecurity AS rls_enabled, c.relforcerowsecurity AS forced_rls,
       CASE WHEN c.oid IS NOT NULL THEN pg_total_relation_size(c.oid) END AS bytes
FROM expected e LEFT JOIN pg_class c ON c.relname = e.name
  AND c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p')
ORDER BY e.name;

SELECT table_name, column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name IN
  ('Artwork','Commission','CommissionRequest','Order','OrderItem','PrintVariant','Address','_prisma_migrations')
ORDER BY table_name, ordinal_position;

-- Report effective table grants, including those inherited through role membership.
SELECT r.rolname AS browser_role, c.relname AS relation_name,
       has_table_privilege(r.oid,c.oid,'SELECT') AS can_select,
       has_table_privilege(r.oid,c.oid,'INSERT, UPDATE, DELETE, TRUNCATE') AS can_modify,
       has_any_column_privilege(r.oid,c.oid,'SELECT, INSERT, UPDATE, REFERENCES') AS column_access,
       pg_has_role(r.oid,c.relowner,'MEMBER') AS member_of_owner,
       r.rolsuper OR r.rolbypassrls AS bypasses_rls
FROM pg_roles r CROSS JOIN pg_class c
WHERE r.rolname IN ('anon','authenticated')
  AND c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r','p')
  AND c.relname IN ('Artwork','Commission','CommissionRequest','Order','OrderItem','PrintVariant','Address','_prisma_migrations')
ORDER BY 1,2;

-- Future tables inherit the creating role's defaults, not those of every
-- role it belongs to. Include PUBLIC and memberships on the grantee side.
-- Keep provider-managed and dormant grants visible without listing identities.
WITH creator_defaults AS (
  SELECT d.defaclrole, d.defaclnamespace, x.grantee,
         d.defaclrole = (SELECT relowner FROM pg_class WHERE oid='public."Artwork"'::regclass) AS catalogue,
         owner_role.rolname = 'supabase_admin' AS provider,
         has_schema_privilege(d.defaclrole,'public','CREATE') AS can_create
  FROM pg_default_acl d JOIN pg_roles owner_role ON owner_role.oid=d.defaclrole
  CROSS JOIN LATERAL aclexplode(d.defaclacl) x
  WHERE d.defaclobjtype='r' AND d.defaclnamespace IN (0,'public'::regnamespace)
)
SELECT r.rolname AS default_role,
       count(*) FILTER (WHERE a.catalogue AND a.defaclnamespace=0) AS global_table_grants,
       count(*) FILTER (WHERE a.catalogue AND a.defaclnamespace<>0) AS public_table_grants,
       count(DISTINCT a.defaclrole) FILTER (WHERE NOT a.catalogue AND a.can_create) AS other_creators_granting,
       count(DISTINCT a.defaclrole) FILTER (WHERE a.provider AND a.can_create) AS provider_creators_granting,
       count(DISTINCT a.defaclrole) FILTER (WHERE NOT a.can_create) AS dormant_grantors,
       has_schema_privilege(r.oid,'public','CREATE') AS browser_can_create
FROM pg_roles r LEFT JOIN creator_defaults a
  ON a.grantee=0 OR pg_has_role(r.oid,NULLIF(a.grantee,0),'MEMBER')
WHERE r.rolname IN ('anon','authenticated')
GROUP BY r.oid,r.rolname ORDER BY 1;

SELECT count(*) AS works,
       count(*) FILTER (WHERE "imageUrl" LIKE 'https://images.unsplash.com/%') AS sample_candidates,
       count(*) FILTER (WHERE "imageUrl" LIKE '%/storage/v1/object/public/artworks/%') AS legacy_urls,
       count(*) FILTER (WHERE "imageUrl" ~ '^([0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}|january-2027/B[0-9]{2})$') AS managed_keys
FROM public."Artwork";

SELECT count(*) AS order_items,
       count(*) FILTER (WHERE a.id IS NULL OR o.id IS NULL) AS broken_links,
       count(*) FILTER (WHERE a."imageUrl" LIKE 'https://images.unsplash.com/%') AS sample_order_links
FROM public."OrderItem" i
LEFT JOIN public."Artwork" a ON a.id = i."artworkId"
LEFT JOIN public."Order" o ON o.id = i."orderId";

-- Storage checks. For a database-only copy omit this section, retaining ROLLBACK.
-- Changing catalogue grants does not confer policy ownership. These indicators
-- do not prove Dashboard authority or direct access to a particular file.
SELECT c.relrowsecurity AS storage_rls,
       pg_has_role(a.relowner,c.relowner,'USAGE') AS catalogue_inherits_storage_owner,
       pg_has_role(a.relowner,c.relowner,'SET') AS catalogue_can_set_storage_owner,
       (SELECT count(*) FROM pg_roles b WHERE b.rolname IN ('anon','authenticated')
          AND has_schema_privilege(b.oid,'storage','USAGE')
          AND has_table_privilege(b.oid,c.oid,'INSERT')) AS browser_insert_grants
FROM pg_class c CROSS JOIN pg_class a
WHERE c.oid='storage.objects'::regclass AND a.oid='public."Artwork"'::regclass;

SELECT id AS bucket, public AS publicly_readable, file_size_limit
FROM storage.buckets WHERE id IN ('studio-artworks','artworks') ORDER BY id;

WITH refs AS (
  SELECT DISTINCT "imageUrl" AS key FROM public."Artwork"
  WHERE "imageUrl" ~ '^([0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}|january-2027/B[0-9]{2})$'
), expected AS (
  SELECT key || CASE WHEN key LIKE 'january-2027/%' THEN '-' ELSE '/' END || f AS path FROM refs CROSS JOIN (VALUES ('view.webp'),('thumb.webp')) files(f)
), stored AS (
  SELECT name AS path FROM storage.objects WHERE bucket_id = 'studio-artworks'
)
SELECT count(*) FILTER (WHERE e.path IS NOT NULL) AS expected_files,
       count(*) FILTER (WHERE s.path IS NOT NULL) AS stored_files,
       count(*) FILTER (WHERE s.path IS NULL) AS missing_files,
       count(*) FILTER (WHERE e.path IS NULL) AS extra_files
FROM expected e FULL JOIN stored s USING (path);
-- Extra files can be retained recovery copies. Never delete based on counts.
ROLLBACK;
