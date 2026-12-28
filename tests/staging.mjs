// SQL for an empty, isolated synthetic rehearsal only. Never connects or reads
// environment variables. The DDL caller must provide one transaction per step.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { previous, migration, december } from "./studio-schema.mjs";

const names = ["Address","Artwork","Commission","Order","OrderItem","PrintVariant"];
const roles = ["anon","authenticated"];
const marker = "Disposable studio schema test only";
const tableList = names.map(name => `public."${name}"`).join(", ");
const setup = `
SET LOCAL search_path = public, pg_catalog;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '15s';
DO $check$
BEGIN
  IF current_user <> 'postgres' OR current_setting('server_version_num')::int / 10000 <> 17 OR
    (SELECT count(*) FROM pg_roles WHERE rolname IN ('anon','authenticated')
      AND NOT rolsuper AND NOT rolbypassrls AND NOT has_schema_privilege(oid,'public','CREATE')
      AND NOT pg_has_role(oid,'postgres','MEMBER')) <> 2 THEN
    RAISE EXCEPTION 'Unexpected server or role configuration';
  END IF;
END
$check$;
`;

// Reuse the structural part of the production check. Hosted rehearsals have no
// Prisma ledger. Do not fake migration records or infer the production history.
const source = await readFile(new URL("../prisma/studio-schema.sql",import.meta.url),"utf8");
const structure = source.match(/WITH tables AS \([\s\S]+?\n\), history AS \(/)?.[0];
assert.ok(structure?.endsWith(", history AS ("));
export const fingerprint = `SET LOCAL search_path = pg_catalog;
${structure.slice(0,-", history AS (".length)} SELECT fingerprint FROM signature;`;

export const audit = `
WITH tables AS (
  SELECT * FROM pg_class WHERE relnamespace='public'::regnamespace AND relkind IN ('r','p','f')
), clients AS (
  SELECT * FROM pg_roles WHERE rolname IN ('anon','authenticated')
)
SELECT
  (SELECT count(*)::int FROM tables) AS relations,
  (SELECT count(*)::int FROM tables WHERE relname IN ('${names.join("','")}')
    AND relowner='postgres'::regrole AND relrowsecurity AND NOT relforcerowsecurity
    AND NOT EXISTS (SELECT FROM pg_policy p WHERE p.polrelid=tables.oid)) AS protected,
  (SELECT count(*)::int FROM clients) AS clients,
  (SELECT count(*)::int FROM clients r CROSS JOIN tables c
    WHERE r.rolsuper OR r.rolbypassrls OR pg_has_role(r.oid,c.relowner,'MEMBER')
       OR has_schema_privilege(r.oid,'public','CREATE')
       OR has_table_privilege(r.oid,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN')
       OR has_any_column_privilege(r.oid,c.oid,'SELECT,INSERT,UPDATE,REFERENCES')) AS grants,
  (SELECT count(*)::int FROM pg_default_acl d CROSS JOIN LATERAL aclexplode(d.defaclacl) x
    CROSS JOIN clients r WHERE d.defaclrole='postgres'::regrole AND d.defaclobjtype='r'
      AND d.defaclnamespace IN (0,'public'::regnamespace)
      AND (x.grantee=0 OR pg_has_role(r.oid,NULLIF(x.grantee,0),'MEMBER'))) AS defaults`;

const verify = `
DO $validate$
BEGIN
  IF NOT (SELECT relations=6 AND protected=6 AND clients=2 AND grants=0 AND defaults=0
          FROM (${audit}) AS result) THEN
    RAISE EXCEPTION 'Unexpected table, policy or privilege';
  END IF;
END
$validate$;`;

export const baseline = setup + `
DO $empty$
BEGIN
  IF EXISTS (SELECT FROM pg_class WHERE relnamespace='public'::regnamespace)
    OR EXISTS (SELECT FROM pg_type WHERE typnamespace='public'::regnamespace)
    OR EXISTS (SELECT FROM pg_proc WHERE pronamespace='public'::regnamespace) THEN
    RAISE EXCEPTION 'Requires an empty public schema';
  END IF;
END
$empty$;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated;
${previous.replace('CREATE SCHEMA IF NOT EXISTS "public";','')}
COMMENT ON TABLE public."Artwork" IS '${marker}';
${names.map(name => `ALTER TABLE public."${name}" ENABLE ROW LEVEL SECURITY;`).join("\n")}
${verify}`;

// Each new relation above tests the changed defaults before any table-specific
// REVOKE. A global, inherited or unexpected grant aborts the entire setup.
const catalogue = await migration(december);
const body = catalogue.match(/^BEGIN;\n([\s\S]+)\nCOMMIT;\s*$/m)?.[1];
assert.ok(body && !/^(?:BEGIN|COMMIT|ROLLBACK);/m.test(body));

export const seed = `
INSERT INTO public."Artwork"(id,title,description,"imageUrl","updatedAt")
  VALUES ('fixture-art','Synthetic study','Synthetic','fixture.webp',now());
INSERT INTO public."Commission"(id,name,email,details,"updatedAt")
  VALUES ('fixture-request','Test','visitor@example.invalid','Synthetic request',now());
INSERT INTO public."Address"(id,"userId","fullName",street,city,state,"postalCode","updatedAt")
  VALUES ('fixture-address','fixture-user','Synthetic','Example','Town','State','000000',now());
INSERT INTO public."Order"(id,"customerName","customerEmail","shippingAddress","totalAmount","updatedAt")
  VALUES ('fixture-order','Test','customer@example.invalid','Synthetic address',2,now());
INSERT INTO public."PrintVariant"(id,"artworkId",size,price) VALUES ('fixture-print','fixture-art','A4',2);
INSERT INTO public."OrderItem"(id,"orderId","artworkId",size,price)
  VALUES ('fixture-item','fixture-order','fixture-art','A4',2);
`;

export const upgrade = setup + verify + `
LOCK TABLE ${tableList} IN ACCESS EXCLUSIVE MODE;
DO $isolated$
BEGIN
  IF obj_description('public."Artwork"'::regclass,'pg_class') IS DISTINCT FROM '${marker}'
    OR ${names.map(name => `EXISTS (SELECT FROM public."${name}")`).join("\n    OR ")} THEN
    RAISE EXCEPTION 'Requires the empty synthetic baseline';
  END IF;
END
$isolated$;
${seed}
${body}
${verify}
DO $proof$
BEGIN
  IF NOT EXISTS (
    SELECT FROM "Artwork" a JOIN "PrintVariant" v ON v."artworkId"=a.id
    JOIN "OrderItem" i ON i."artworkId"=a.id JOIN "Order" o ON o.id=i."orderId"
    WHERE a.id='fixture-art' AND a.publication='DRAFT' AND a."saleStatus"='DISPLAY'
      AND a."imageUrl"='fixture.webp' AND v.price=i.price AND i.price=o."totalAmount")
    OR NOT EXISTS (SELECT FROM "Address" WHERE id='fixture-address' AND "userId"='fixture-user')
    OR NOT EXISTS (SELECT FROM "Commission" WHERE id='fixture-request' AND status='PENDING') THEN
    RAISE EXCEPTION 'Synthetic data did not survive the schema change';
  END IF;
END
$proof$;
-- The tables were empty when locked. Only remove this transaction's fixtures.
DELETE FROM "OrderItem" WHERE id='fixture-item';
DELETE FROM "PrintVariant" WHERE id='fixture-print';
DELETE FROM "Order" WHERE id='fixture-order';
DELETE FROM "Address" WHERE id='fixture-address';
DELETE FROM "Commission" WHERE id='fixture-request';
DELETE FROM "Artwork" WHERE id='fixture-art';`;

// Execute each command, including the writes, with a predicate that touches
// no rows. Only a PostgreSQL privilege error counts as a successful denial.
export const denials = roles.map(role => `
SET LOCAL ROLE ${role};
DO $probe$
DECLARE
  relation text;
  command text;
  denied int := 0;
BEGIN
  IF current_user <> '${role}' THEN RAISE EXCEPTION 'Role switch failed'; END IF;
  FOREACH relation IN ARRAY ARRAY['${names.join("','")}'] LOOP
    FOREACH command IN ARRAY ARRAY[
      'SELECT id FROM public.%I WHERE false',
      'INSERT INTO public.%I (id) SELECT NULL::text WHERE false',
      'UPDATE public.%I SET id=id WHERE false',
      'DELETE FROM public.%I WHERE false'
    ] LOOP
      BEGIN
        EXECUTE format(command,relation);
        RAISE EXCEPTION 'Unexpected access to %', relation;
      EXCEPTION WHEN insufficient_privilege THEN
        denied := denied + 1;
      END;
    END LOOP;
  END LOOP;
  IF denied <> 24 THEN RAISE EXCEPTION 'Incomplete role test'; END IF;
END
$probe$;
SET LOCAL ROLE postgres;`).join("\n");

// A database-only exercise. The image paths are stand-ins, no object is uploaded.
// Keep this in a fresh session so a failed statement cannot leave an open transaction.
export const rollbackCheck = `
BEGIN;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '15s';
${seed}
UPDATE public."Artwork" SET publication='PUBLISHED', "imageHash"=repeat('a',64)
  WHERE id='fixture-art' AND publication='DRAFT';
INSERT INTO public."Commission"(id,name,email,details,"updatedAt")
  VALUES ('fixture-late','Test','later@example.invalid','Late synthetic request',now());
UPDATE public."Commission" SET status='ACCEPTED' WHERE id='fixture-request';
SAVEPOINT before_edit;
UPDATE public."Artwork" SET publication='ARCHIVED', "imageUrl"='other.webp'
  WHERE id='fixture-art';
UPDATE public."Commission" SET status='DECLINED' WHERE id='fixture-request';
DO $exercise$
BEGIN
  IF NOT EXISTS (SELECT FROM public."Artwork" WHERE id='fixture-art'
    AND publication='ARCHIVED' AND "imageUrl"='other.webp')
    OR NOT EXISTS (SELECT FROM public."Commission" WHERE id='fixture-request' AND status='DECLINED')
    THEN RAISE EXCEPTION 'Edit did not take effect'; END IF;
  BEGIN
    INSERT INTO public."Artwork"(id,title,description,"imageUrl","updatedAt","imageHash")
      VALUES ('fixture-copy','Duplicate','Synthetic','copy.webp',now(),repeat('a',64));
    RAISE EXCEPTION 'Duplicate image permitted';
  EXCEPTION WHEN unique_violation THEN
    IF SQLERRM NOT LIKE '%Artwork_imageHash_key%' THEN RAISE; END IF;
  END;
  BEGIN
    DELETE FROM public."Artwork" WHERE id='fixture-art';
    RAISE EXCEPTION 'Order link was lost';
  EXCEPTION WHEN foreign_key_violation THEN
    IF SQLERRM NOT LIKE '%OrderItem_artworkId_fkey%' THEN RAISE; END IF;
  END;
END
$exercise$;
ROLLBACK TO SAVEPOINT before_edit;
SELECT
  (SELECT count(*)::int FROM public."Artwork" WHERE id='fixture-art' AND "imageUrl"='fixture.webp'
    AND publication='PUBLISHED') AS published,
  (SELECT count(*)::int FROM public."Commission" WHERE id='fixture-late' AND status='PENDING') AS late,
  (SELECT count(*)::int FROM public."Commission" WHERE id='fixture-request' AND status='ACCEPTED') AS accepted,
  (SELECT count(*)::int FROM public."OrderItem" i JOIN public."Artwork" a ON a.id=i."artworkId"
    JOIN public."Order" o ON o.id=i."orderId" JOIN public."PrintVariant" v ON v."artworkId"=a.id
    WHERE a.id='fixture-art' AND i.price=v.price AND i.price=o."totalAmount") AS linked;
ROLLBACK;`;
