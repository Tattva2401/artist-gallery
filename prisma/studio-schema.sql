-- Authorised PostgreSQL 17 metadata check for a studio with Prisma history.
-- Run in a fresh session. An error or missing result means stop and investigate.
-- Access controls, Storage, backup integrity and actual records are separate checks.
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '15s';
SET LOCAL lock_timeout = '2s';
SET LOCAL row_security = off;
SET LOCAL search_path = pg_catalog;

-- Order by logical names, never creation order, physical column positions or OIDs.
-- Ignore dropped attributes. Include the history table's structure, never its logs.
WITH tables AS (
  SELECT oid, relname, relkind, relpersistence FROM pg_class
  WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r','p','f')
), features(item) AS (
  SELECT jsonb_build_array('table', relname, relkind, relpersistence) FROM tables
  UNION ALL
  SELECT jsonb_build_array('column', t.relname, a.attname, format_type(a.atttypid,a.atttypmod),
      a.attnotnull, a.attidentity, a.attgenerated, a.attcollation::regcollation::text,
      pg_get_expr(d.adbin,d.adrelid))
  FROM tables t JOIN pg_attribute a ON a.attrelid=t.oid
  LEFT JOIN pg_attrdef d ON d.adrelid=t.oid AND d.adnum=a.attnum
  WHERE a.attnum>0 AND NOT a.attisdropped
  UNION ALL
  SELECT jsonb_build_array('constraint', t.relname, c.conname, c.convalidated, pg_get_constraintdef(c.oid))
  FROM tables t JOIN pg_constraint c ON c.conrelid=t.oid
  UNION ALL
  SELECT jsonb_build_array('index', t.relname, i.indisvalid, i.indisready, pg_get_indexdef(i.indexrelid))
  FROM tables t JOIN pg_index i ON i.indrelid=t.oid
  UNION ALL
  SELECT jsonb_build_array('enum', t.typname, array_agg(e.enumlabel ORDER BY e.enumsortorder))
  FROM pg_type t JOIN pg_enum e ON e.enumtypid=t.oid
  WHERE t.typnamespace='public'::regnamespace GROUP BY t.typname
  UNION ALL
  SELECT jsonb_build_array('trigger', t.relname, g.tgname, g.tgenabled, pg_get_triggerdef(g.oid))
  FROM tables t JOIN pg_trigger g ON g.tgrelid=t.oid WHERE NOT g.tgisinternal
), signature AS (
  SELECT encode(sha256(convert_to(jsonb_agg(item ORDER BY item::text COLLATE "C")::text,'UTF8')),'hex') AS fingerprint
  FROM features
), history AS (
  SELECT count(*) AS recorded,
    count(*) FILTER (WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL AND
      migration_name='20260711082304_gallery_shop_init' AND
      checksum='5f228df6021ec642090bc6cbf218d03751a4fb4a224e7826411b361e38bef2e9') AS initial,
    count(*) FILTER (WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL AND
      migration_name='20261225000100_studio_catalogue' AND
      checksum='cace88ebcb7a49144d69466194ee6e78301172a000ff44627842b952f3b60a76') AS catalogue
    ,count(*) FILTER (WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL AND
      migration_name='20270102000100_artwork_offers' AND
      checksum='766d5f5571df71af1ae749263a25e3ba19080a2eb0b2b12e8e637e552e5b21c4') AS offers
  FROM public._prisma_migrations
)
-- Both signatures are independently checked by tests/schema.test.mjs.
SELECT fingerprint, recorded, initial, catalogue,
  CASE
    WHEN current_setting('server_version_num')::int / 10000 <> 17 THEN 'STOP'
    WHEN recorded=1 AND initial=1 AND
      fingerprint='55dad578edf14045679b5248a06094c1fed394a725c20730212781d176bce47b' THEN 'PRE_CATALOGUE'
    WHEN recorded=2 AND initial=1 AND catalogue=1 AND
      fingerprint='7041dc6a3a74bc1d1105c8501a7e5acab103bc43fe24355bfaf718e5b540f7f8' THEN 'CURRENT_MODEL'
    WHEN recorded=3 AND initial=1 AND catalogue=1 AND offers=1 AND
      fingerprint='67a171dab46e592239e0604d204afb531759f980779a34c284f1711474253d44' THEN 'CURRENT_MODEL'
    ELSE 'STOP'
  END AS layout
FROM signature CROSS JOIN history;
ROLLBACK;
