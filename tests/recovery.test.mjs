// Offline fixtures only. No connected client or production backup is used.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { catalogueProof } from "../scripts/catalogue-proof.mjs";
import { verifyRecovery } from "../scripts/verify-recovery.mjs";
import { createHash } from "node:crypto";
import { previous, ledger, entry, july, inspectLayout } from "./studio-schema.mjs";
import { PGlite } from "@electric-sql/pglite";
import sharp from "sharp";
import { studioHarness } from "./harness.mjs";

const sql = name => readFile(new URL("../prisma/" + name, import.meta.url), "utf8");
const initial = await sql("migrations/20260711082304_gallery_shop_init/migration.sql");
const catalogue = await sql("migrations/20261225000100_studio_catalogue/migration.sql");
const scan = await sql("studio-readiness.sql");
const key = "12345678-1111-4222-8333-012345678abc";
const view = key + "/view.webp";
const thumb = key + "/thumb.webp";
const digest = bytes => createHash("sha256").update(bytes).digest("hex");

async function inventory(db) {
  let data;
  try {
    data = (await db.exec(scan)).flatMap(result => result.rows);
  } catch (error) {
    await db.exec("ROLLBACK");
    throw error;
  }
  const byField = field => data.filter(row => Object.hasOwn(row, field));
  const output = JSON.stringify(data);
  for (const sensitive of [key, "test.invalid", "Private title", "historic-file", "private notes", "private address"]) {
    assert.ok(!output.includes(sensitive), "Inventory disclosed fixture contents");
  }
  return {tables: byField("present").map(({relation_name, present, rls_enabled}) =>
    ({relation_name, present, rls_enabled})), grants: byField("browser_role"),
    defaults: byField("default_role"), works: byField("works")[0], orders: byField("order_items")[0],
    files: byField("expected_files")[0], buckets: byField("bucket"), storage: byField("storage_rls")[0]};
}

async function snapshot(db, tables) {
  const rows = {};
  for (const table of tables) {
    rows[table] = (await db.query('SELECT * FROM public."' + table + '" ORDER BY id')).rows;
  }
  return rows;
}

function verifyObjects(manifest, actual) {
  assert.equal(actual.size, manifest.size, "Object count mismatch");
  for (const [path, hash] of manifest) {
    assert.ok(actual.has(path), "Missing expected object");
    assert.equal(digest(actual.get(path)), hash, "Incorrect object contents");
  }
}

const base = `
  CREATE ROLE anon;
  CREATE ROLE authenticated;
  GRANT SELECT ON "Artwork" TO anon;
  GRANT UPDATE ON "Artwork" TO authenticated;
  CREATE SCHEMA storage;
  CREATE TABLE storage.buckets(id text PRIMARY KEY, public boolean, file_size_limit bigint);
  CREATE TABLE storage.objects(bucket_id text, name text, PRIMARY KEY(bucket_id,name));
  INSERT INTO storage.buckets VALUES ('studio-artworks',false,NULL), ('artworks',true,NULL);
  INSERT INTO "Artwork"(id,title,description,"imageUrl","updatedAt") VALUES
    ('a','Private title','test','${key}',now()),
    ('b','Demo','test','https://images.unsplash.com/sample',now()),
    ('c','Legacy','test','https://test.invalid/storage/v1/object/public/artworks/legacy.jpg',now());
  INSERT INTO "PrintVariant"(id,"artworkId",size,price) VALUES ('v','a','A4',1);
  INSERT INTO storage.objects VALUES ('studio-artworks','${view}'), ('studio-artworks','historic-file');
`;

function previousPrismaLayout() {
  return previous + `
    INSERT INTO "Address"(id,"userId","fullName",street,city,state,"postalCode","updatedAt")
      VALUES ('address','original-user','Example','private address','Town','State','000000',now());
    INSERT INTO "Order"(id,"customerName","customerEmail","shippingAddress","totalAmount","paymentStatus","updatedAt")
      VALUES ('o','Example','buyer@test.invalid','private address',1,'PAID',now());
    INSERT INTO "Commission"(id,name,email,details,status,"updatedAt")
      VALUES ('old','Example','old@test.invalid','private notes','ACCEPTED',now());
  `;
}

const historical = initial + `
  INSERT INTO "Order"(id,"clientEmail","totalAmount","stripeSessionId")
    VALUES ('o','buyer@test.invalid',1,'synthetic');
  INSERT INTO "CommissionRequest"(id,"clientName","clientEmail",notes,"canvasSize","referenceImage",status)
    VALUES ('old','Example','old@test.invalid','private notes','A4','historic-file','IN_PROGRESS');
`;

for (const legacy of [true, false]) {
  test("Studio recovery · " + (legacy ? "recorded SQL" : "previous Prisma layout"), async t => {
    const source = await PGlite.create();
    t.after(() => source.close());
    const tables = ["Artwork","Commission","PrintVariant","Order","OrderItem",legacy ? "CommissionRequest" : "Address"];
    await source.exec(legacy ? historical : previousPrismaLayout());
    await source.exec(base);
    await source.exec(`INSERT INTO "OrderItem"(id,"orderId","artworkId",size,price) VALUES ('i','o','b','A4',1)`);

    await t.test("Identifies linked samples, missing files and pre-upgrade grants", async () => {
      const before = await inventory(source);
      assert.equal(before.tables.find(x => x.relation_name === "Commission").present,!legacy);
      assert.deepEqual(before.works,{works:3,sample_candidates:1,legacy_urls:1,managed_keys:1});
      assert.deepEqual(before.orders,{order_items:1,broken_links:0,sample_order_links:1});
      assert.deepEqual(before.files,{expected_files:2,stored_files:2,missing_files:1,extra_files:1});
      assert.equal(before.grants.filter(x => x.can_modify || x.can_select).length,2);
      assert.equal(before.buckets.find(x => x.bucket === "studio-artworks").publicly_readable,false);
    });

    const prior = await snapshot(source,tables.filter(name => !(legacy && name === "Commission")));
    await source.exec(catalogue);
    const upgraded = await snapshot(source,tables);
    for (const [table,rows] of Object.entries(prior)) {
      assert.equal(upgraded[table].length,rows.length);
      rows.forEach((row,i) => {
        for (const [field,value] of Object.entries(row)) assert.deepEqual(upgraded[table][i][field],value);
      });
    }
    await source.exec(`
      INSERT INTO storage.objects VALUES ('studio-artworks','${thumb}');
      INSERT INTO "Commission"(id,name,email,details,"updatedAt") VALUES
        ('new','Visitor','new@test.invalid','private notes',now());
      UPDATE "Artwork" SET publication='PUBLISHED', "saleStatus"='SOLD' WHERE id='a';
    `);
    const expected = await snapshot(source,tables);
    const observed = await inventory(source);
    await t.test("Preserves history and links, checks RLS and retained objects", () => {
      if (legacy) {
        assert.equal(expected.CommissionRequest[0].status,"IN_PROGRESS");
        assert.equal(expected.Commission.length,1);
      } else {
        assert.equal(expected.Address[0].userId,"original-user");
        assert.equal(expected.Order[0].paymentStatus,"PAID");
        assert.equal(expected.Commission.find(row => row.id === "old").status,"ACCEPTED");
      }
      assert.equal(expected.Artwork[1].publication,"DRAFT");
      assert.equal(expected.OrderItem[0].artworkId,expected.Artwork[1].id);
      assert.equal(observed.grants.filter(x => x.can_modify || x.can_select).length,0);
      assert.deepEqual(observed.tables.filter(x => x.rls_enabled).map(x => x.relation_name),["Artwork","Commission"]);
      assert.deepEqual(observed.files,{expected_files:2,stored_files:3,missing_files:0,extra_files:1});
    });

    await t.test("Rejects a scan filtered by row policies", async () => {
      await source.exec(`CREATE ROLE limited_reviewer;
        GRANT SELECT ON ALL TABLES IN SCHEMA public TO limited_reviewer;
        GRANT USAGE ON SCHEMA storage TO limited_reviewer;
        GRANT SELECT ON ALL TABLES IN SCHEMA storage TO limited_reviewer;
        SET ROLE limited_reviewer;`);
      try {
        assert.equal((await source.query('SELECT count(*) FROM "Artwork"')).rows[0].count,0);
        await assert.rejects(source.exec(scan),error =>
          error.code === "42501" && /row-level security/i.test(error.message));
      } finally {
        await source.exec("ROLLBACK; RESET ROLE;");
      }
      assert.deepEqual(await inventory(source),observed);
    });

    const image = await source.dumpDataDir("none");
    await source.exec(`INSERT INTO "Commission"(id,name,email,details,"updatedAt")
      VALUES ('late','Visitor','late@test.invalid','After snapshot',now())`);
    const restored = await PGlite.create({loadDataDir:image});
    t.after(() => restored.close());
    await t.test("Restores the six tables and detects an enquiry received after backup", async () => {
      assert.deepEqual(await snapshot(restored,tables),expected);
      assert.deepEqual(await inventory(restored),observed);
      const latest = await snapshot(source,tables);
      assert.equal(latest.Commission.length,expected.Commission.length + 1);
      assert.ok(latest.Commission.some(row => row.id === "late"));
      assert.ok(!expected.Commission.some(row => row.id === "late"));
    });
    await t.test("Rolls back an interrupted catalogue and inbox update", async () => {
      await assert.rejects(restored.transaction(async tx => {
        await tx.exec(`UPDATE "Artwork" SET publication='ARCHIVED' WHERE id='a';
          UPDATE "Commission" SET status='DECLINED' WHERE id='new';`);
        throw new Error("Simulated interruption");
      }),/Simulated interruption/);
      assert.deepEqual(await snapshot(restored,tables),expected);
    });
  });
}

test("Separate WebP restore detects interrupted, misnamed and damaged copies before retry", async () => {
  const generate = width => sharp({create:{width,height:width,channels:3,background:"#252549"}}).webp().toBuffer();
  const objects = new Map([[view,await generate(120)],[thumb,await generate(32)],["historic-file",await generate(64)]]);
  const manifest = new Map([...objects].map(([path,bytes]) => [path,digest(bytes)]));
  const copy = structuredClone(objects);
  const partial = new Map([[view,copy.get(view)]]);
  assert.throws(() => verifyObjects(manifest,partial),/count mismatch/);
  partial.set("wrong-key",copy.get(thumb));
  partial.set("historic-file",copy.get("historic-file"));
  assert.throws(() => verifyObjects(manifest,partial),/Missing expected/);
  partial.delete("wrong-key");
  partial.set(thumb,copy.get(thumb).map(byte => byte ^ 1));
  assert.throws(() => verifyObjects(manifest,partial),/Incorrect object/);
  partial.set(thumb,copy.get(thumb));
  verifyObjects(manifest,partial);
});

// Synthetic model with deliberately broad permissions. This has no remote
// client, connection option or deployment hook. Keep live DDL out of tests.
test("Release access rehearsal · both browser roles denied, owner workflow retained", async t => {
  const db = await PGlite.create();
  t.after(() => db.close());
  await db.exec(previousPrismaLayout());
  await db.exec(base);
  const tables = ["Address","Artwork","Commission","Order","OrderItem","PrintVariant","_prisma_migrations"];
  const names = tables.map(name => 'public."' + name + '"').join(", ");
  await db.exec(`
    ${ledger}
    ${await entry(july)}
    GRANT ALL ON TABLE ${names} TO anon, authenticated;
    GRANT USAGE ON SCHEMA storage TO anon, authenticated;
    GRANT INSERT ON storage.objects TO anon, authenticated;
    ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
    CREATE POLICY fixture_legacy_upload ON storage.objects FOR INSERT
      TO anon, authenticated WITH CHECK (bucket_id = 'artworks');
  `);
  const before = await inventory(db);
  assert.equal(before.grants.filter(row => row.can_select && row.can_modify).length,14);
  const expected = await snapshot(db,tables);
  // The existing application migration protects only two of the seven tables.
  await db.exec(catalogue);
  const afterUpgrade = await inventory(db);
  assert.equal(afterUpgrade.grants.filter(row => row.can_select || row.can_modify).length,10);
  const rehearsal = `
    REVOKE ALL ON TABLE ${names} FROM PUBLIC, anon, authenticated;
    ${tables.map(name => 'ALTER TABLE public."' + name + '" ENABLE ROW LEVEL SECURITY;').join("\n")}
    DROP POLICY fixture_legacy_upload ON storage.objects;
  `;
  await db.exec("BEGIN;" + rehearsal + "ROLLBACK;");
  assert.deepEqual(await inventory(db),afterUpgrade);
  await db.exec("BEGIN;" + rehearsal + "COMMIT;");
  const locked = await inventory(db);
  assert.equal(locked.grants.length,14);
  assert.ok(locked.grants.every(row => !row.can_select && !row.can_modify));
  assert.equal(locked.tables.filter(row => row.rls_enabled).length,7);
  for (const role of ["anon","authenticated"]) {
    await db.exec("SET ROLE " + role);
    try {
      for (const table of tables) {
        await assert.rejects(db.query('SELECT count(*) FROM public."' + table + '"'),{code:"42501"});
      }
      await assert.rejects(db.exec("INSERT INTO storage.objects VALUES ('artworks','denied')"),{code:"42501"});
    } finally {
      await db.exec("RESET ROLE");
    }
  }
  // Check an owner write on synthetic rows, then leave all source data intact.
  await db.exec("BEGIN");
  try {
    assert.equal((await db.query(`UPDATE "Commission" SET status='DECLINED' WHERE id='old' RETURNING id`)).rows.length,1);
    assert.equal((await db.query(`UPDATE "Artwork" SET publication='PUBLISHED' WHERE id='a' RETURNING id`)).rows.length,1);
  } finally {
    await db.exec("ROLLBACK");
  }
  const final = await snapshot(db,tables);
  for (const [table,rows] of Object.entries(expected)) {
    assert.equal(final[table].length,rows.length);
    rows.forEach((row,i) => {
      for (const [field,value] of Object.entries(row)) assert.deepEqual(final[table][i][field],value);
    });
  }
});

async function readProof(db) {
  await db.exec("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
  try { return await catalogueProof(db); }
  finally { await db.exec("ROLLBACK"); }
}

// Synthetic PGlite data directory only. A real backup requires pg_dump and a
// separate encrypted destination. Never write user data to this test folder.
async function restoreFromDisk(t, source, objects) {
  const dir = await mkdtemp(join(tmpdir(), "studio-fixture-"));
  t.after(() => rm(dir, {recursive:true, force:true}));
  await mkdir(join(dir, "objects"), {mode:0o700});
  const put = (name, bytes) => writeFile(join(dir, name), bytes, {mode:0o600, flag:"wx"});
  const stamp = bytes => ({bytes:bytes.length, sha256:digest(bytes)});
  const proof = await readProof(source);
  const dump = Buffer.from(await (await source.dumpDataDir("none")).arrayBuffer());
  await put("database.dump",dump);
  const record = {format:1, backupId:"fixture", revision:"synthetic",
    cutoff:new Date().toISOString(), database:stamp(dump), proof, objects:[]};
  for (const [key, bytes] of objects) {
    await put("objects/" + record.objects.length + ".bin",bytes);
    record.objects.push({bucket:"artworks",key,version:null,...stamp(bytes)});
  }
  const json = JSON.stringify(record);
  await put("snapshot.json",json);
  const trusted = digest(json);
  const start = performance.now();
  const totals = await verifyRecovery(dir,trusted);
  const saved = JSON.parse(await readFile(join(dir,"snapshot.json"),"utf8"));
  const copy = new Map();
  for (const [i, entry] of saved.objects.entries()) {
    copy.set(entry.key,await readFile(join(dir,"objects",i + ".bin")));
  }
  const db = await PGlite.create({loadDataDir:new Blob([await readFile(join(dir,"database.dump"))])});
  // Ownership passes to the studio harness on success.
  try { assert.deepEqual(await readProof(db),saved.proof); }
  catch (error) { await db.close(); throw error; }
  t.diagnostic("Synthetic disk verification and restore of " + totals.objects + " objects and seven tables in " +
    Math.ceil(performance.now()-start) + " ms");
  return {db,copy,proof:saved.proof};
}

// Recreate aggregate counts with invented data. No configured URL, object key,
// customer identity or credentials are used. Restore BEFORE changing the copy.
test("Release rehearsal · restore, restrict access, then upgrade a disposable copy", async t => {
  // The application role must not be given extra privileges to run a scan.
  // Only the in-memory fixture's original setup session can read both stores
  // without policy filtering. Return to the restricted app role on every path.
  async function audit(db) {
    await db.exec("RESET ROLE");
    try { return await inventory(db); }
    finally { await db.exec("SET ROLE postgres"); }
  }
  const source = await PGlite.create();
  t.after(() => source.close());
  const tables = ["Address","Artwork","Commission","Order","OrderItem","PrintVariant","_prisma_migrations"];
  const access = await sql("rehearsal/studio-access.sql");
  const storage = await sql("rehearsal/studio-storage.sql");
  const asStorage = "SET LOCAL ROLE studio_fixture_storage_owner;";
  const marker = "SET LOCAL studio.rehearsal = 'disposable';";
  await source.exec(`
    CREATE ROLE postgres;
    CREATE ROLE anon;
    CREATE ROLE authenticated;
    CREATE ROLE studio_fixture_storage_owner;
    CREATE ROLE studio_fixture_service;
    CREATE ROLE supabase_admin;
    CREATE ROLE fixture_group;
    GRANT fixture_group TO authenticated;
    GRANT CREATE ON SCHEMA public TO supabase_admin;
    ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public
      GRANT SELECT, INSERT ON TABLES TO anon, fixture_group;
    CREATE SCHEMA storage AUTHORIZATION studio_fixture_storage_owner;
    GRANT USAGE ON SCHEMA storage TO anon,authenticated,postgres,studio_fixture_service;
    GRANT CREATE ON DATABASE postgres TO postgres;
    GRANT USAGE, CREATE ON SCHEMA public TO postgres;
    SET ROLE postgres;
  `);
  await source.exec(previousPrismaLayout());
  await source.exec(`

    ${ledger}
    ${await entry(july)}
    GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated;
    ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;
    SET ROLE studio_fixture_storage_owner;
    CREATE TABLE storage.buckets(id text PRIMARY KEY, public boolean, file_size_limit bigint);
    CREATE TABLE storage.objects(bucket_id text, name text, PRIMARY KEY(bucket_id,name));
    INSERT INTO storage.buckets VALUES ('artworks',true,NULL);
    INSERT INTO storage.objects SELECT 'artworks', n || '.png' FROM generate_series(1,23) n;
    ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
    GRANT INSERT ON storage.objects TO anon,authenticated;
    CREATE POLICY legacy ON storage.objects FOR INSERT TO anon,authenticated
      WITH CHECK (bucket_id='artworks');
    GRANT SELECT ON storage.buckets,storage.objects TO postgres;
    CREATE POLICY fixture_inventory ON storage.objects FOR SELECT TO postgres USING (true);
    GRANT SELECT, INSERT, UPDATE, DELETE ON storage.objects TO studio_fixture_service;
    CREATE POLICY fixture_server ON storage.objects FOR ALL TO studio_fixture_service
      USING (true) WITH CHECK (true);
    SET ROLE postgres;
    INSERT INTO "Artwork"(id,title,description,"imageUrl","updatedAt")
      SELECT 'art-'||n,'Study '||n,'Example','https://storage.example.test/storage/v1/object/public/artworks/'||n||'.png',now()
      FROM generate_series(1,13) n;
    INSERT INTO "PrintVariant"(id,"artworkId",size,price)
      SELECT 'v'||n,'art-'||(1+(n-1)%13),'A4',1 FROM generate_series(1,19) n;
    INSERT INTO "Order"(id,"customerName","customerEmail","shippingAddress","totalAmount","updatedAt")
      VALUES ('o2','Example','fixture@test.invalid','Example',1,now());
    INSERT INTO "OrderItem"(id,"orderId","artworkId",size,price)
      VALUES ('i','o','art-1','A4',1),('i2','o2','art-2','A4',1);
    INSERT INTO "Commission"(id,name,email,details,"updatedAt")
      VALUES ('second','Example','second@test.invalid','Example',now());
  `);
  const expected = await snapshot(source,tables);
  assert.deepEqual(tables.map(name => expected[name].length),[1,13,2,2,2,19,1]);
  await assert.rejects(inventory(source),{code:"42501"});
  const before = await audit(source);
  assert.equal(before.grants.filter(row => row.can_select && row.can_modify).length,14);
  assert.equal(before.defaults.filter(row => row.public_table_grants > 0).length,2);
  assert.ok(before.defaults.every(row => row.provider_creators_granting === 1));
  assert.deepEqual(before.storage,{storage_rls:true,catalogue_inherits_storage_owner:false,
    catalogue_can_set_storage_owner:false,browser_insert_grants:2});
  const objects = new Map();
  for (const {name} of (await source.query("SELECT name FROM storage.objects")).rows) {
    objects.set(name,await sharp({ create:{ width:32+objects.size,height:32,channels:3,background:"#477885" } }).png().toBuffer());
  }
  const manifest = new Map([...objects].map(([name,bytes]) => [name,digest(bytes)]));
  const {db,copy,proof} = await restoreFromDisk(t,source,objects);
  const { load, files, state, user, close } = await studioHarness(db);
  t.after(close);
  await t.test("Catalogue proof catches same-count edits and rejects an inconsistent or filtered read", async () => {
    assert.deepEqual(Object.keys(proof).sort(),tables);
    assert.ok(!JSON.stringify(proof).includes("test.invalid"));
    await assert.rejects(catalogueProof(db),/consistent read-only/);
    await db.exec(`
      UPDATE "Commission" SET status='DECLINED' WHERE id='second';
      UPDATE "Artwork" SET "updatedAt"="updatedAt" + interval '1 millisecond' WHERE id='art-1';
      UPDATE "OrderItem" SET "artworkId"='art-3' WHERE id='i2';
      UPDATE _prisma_migrations SET checksum='different';
    `);
    const changed = await readProof(db);
    for (const name of ["Commission","Artwork","OrderItem","_prisma_migrations"]) {
      assert.equal(changed[name].records,proof[name].records);
      assert.notEqual(changed[name].sha256,proof[name].sha256);
    }
    await db.query('UPDATE "Commission" SET status=$1 WHERE id=$2',["PENDING","second"]);
    await db.exec(`
      UPDATE "Artwork" SET "updatedAt"="updatedAt" - interval '1 millisecond' WHERE id='art-1';
      UPDATE "OrderItem" SET "artworkId"='art-2' WHERE id='i2';
      ALTER TABLE "Commission" ENABLE ROW LEVEL SECURITY;
      SET ROLE anon;
    `);
    await assert.rejects(readProof(db),{code:"42501"});
    await db.exec('RESET ROLE; ALTER TABLE "Commission" DISABLE ROW LEVEL SECURITY');
    await db.query('UPDATE _prisma_migrations SET checksum=$1',[digest(initial)]);
    assert.deepEqual(await readProof(db),proof);
  });
  await db.exec("SET ROLE postgres");
  await t.test("Restore seven relations and all independently copied objects, including unlinked files",async () => {
    assert.deepEqual(await snapshot(db,tables),expected);
    assert.deepEqual(await audit(db),before);
    verifyObjects(manifest,copy);
    assert.equal(copy.size,23);
    const stored = (await db.query("SELECT name FROM storage.objects WHERE bucket_id='artworks'")).rows;
    assert.deepEqual(new Set(stored.map(row => row.name)),new Set(copy.keys()));
    for (const {imageUrl} of expected.Artwork) assert(copy.has(new URL(imageUrl).pathname.split("/").pop()));
    assert.deepEqual(before.orders,{order_items:2,broken_links:0,sample_order_links:0});
  });

  await t.test("Refuse unmarked execution, schema drift and inherited access, roll back every partial change", async () => {
    for (const [setup,reason] of [
      ["",/Missing disposable/],
      [marker+'CREATE TABLE unexpected(id int);',/Unexpected table/],
      [marker+'RESET ROLE;',/Unexpected table/],
      [marker+'RESET ROLE; GRANT CREATE ON SCHEMA public TO authenticated; SET ROLE postgres;',/Unexpected table/],
      [marker+'ALTER DEFAULT PRIVILEGES GRANT SELECT ON TABLES TO authenticated;',/residual default/],
      [marker+'ALTER DEFAULT PRIVILEGES GRANT SELECT ON TABLES TO PUBLIC;',/residual default/],
      [marker+'GRANT SELECT (id) ON "Order" TO fixture_group;',/inherited or residual/],
      [marker+'RESET ROLE; CREATE ROLE extra; GRANT SELECT ON "Order" TO extra; GRANT extra TO anon; SET ROLE postgres;',/inherited or residual/],
    ]) {
      await assert.rejects(db.transaction(tx => tx.exec(setup+access)),reason);
      assert.deepEqual(await audit(db),before);
    }
    await db.exec("BEGIN;"+marker+access+"ROLLBACK;");
    assert.deepEqual(await audit(db),before);
    assert.equal((await db.query("SELECT count(*) AS n FROM pg_policies WHERE schemaname='storage'")).rows[0].n,3);
  });

  await db.transaction(tx => tx.exec(marker+access));
  const locked = await audit(db);
  assert.equal(locked.tables.filter(row => row.rls_enabled).length,7);
  assert.equal(locked.grants.length,14);
  assert(locked.grants.every(row => !row.can_select && !row.can_modify && !row.column_access && !row.member_of_owner && !row.bypasses_rls));
  assert.equal(locked.defaults.length,2);
  assert(locked.defaults.every(row => !row.public_table_grants && !row.global_table_grants));
  assert.deepEqual(await snapshot(db,tables),expected);
  await t.test("Catalogue restrictions leave independent creator grants and legacy uploads visible",async () => {
    // The catalogue owner's defaults are clean. The other creator still grants
    // direct and group access. No provider identity is printed by the scan.
    assert.ok(locked.defaults.every(row => row.other_creators_granting === 1 &&
      row.provider_creators_granting === 1 && !row.browser_can_create));
    assert.deepEqual(locked.storage,before.storage);
    await db.exec("BEGIN");
    try {
      await db.exec(`SET LOCAL ROLE supabase_admin; CREATE TABLE public.provider_probe(id int);
        INSERT INTO public.provider_probe VALUES (1);`);
      for (const role of ["anon","authenticated"]) {
        await db.exec("SET LOCAL ROLE "+role);
        assert.equal((await db.query("SELECT id FROM public.provider_probe")).rows.length,1);
        await db.query("INSERT INTO storage.objects VALUES ('artworks',$1)",[role]);
      }
    } finally { await db.exec("ROLLBACK"); }
    assert.deepEqual(await audit(db),locked);
  });

  await t.test("Remove only synthetic second-creator defaults and prove independent access denial",async () => {
    // Separate authority, simulated only. The catalogue script must not attempt
    // to modify a Supabase-managed role on the actual service.
    await db.exec(`BEGIN; SET LOCAL ROLE supabase_admin;
      ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, fixture_group;
      CREATE TABLE public.provider_probe(id int);
      COMMIT;`);
    const checked = await audit(db);
    assert.equal(checked.defaults.length,2);
    assert.ok(checked.defaults.every(row => !row.other_creators_granting &&
      !row.provider_creators_granting && !row.dormant_grantors));
    for (const role of ["anon","authenticated"]) {
      await db.exec("SET ROLE "+role);
      try {
        await assert.rejects(db.exec("SELECT id FROM public.provider_probe"),{code:"42501"});
        await assert.rejects(db.exec("INSERT INTO public.provider_probe VALUES (1)"),{code:"42501"});
      } finally { await db.exec("SET ROLE postgres"); }
    }
    await db.exec("BEGIN; SET LOCAL ROLE supabase_admin; DROP TABLE public.provider_probe; COMMIT");
  });
  const protectedDefaults = (await audit(db)).defaults;
  assert.equal((await inspectLayout(db)).layout,"PRE_CATALOGUE");

  await t.test("Storage policy management requires its own authority and rolls back independently",async () => {
    const beforeStorage = await audit(db);
    const policies = async () => (await db.query(
      "SELECT policyname FROM pg_policies WHERE schemaname='storage' ORDER BY policyname"
    )).rows;
    const originalPolicies = await policies();
    for (const [setup,reason] of [
      [asStorage,/Missing disposable/],
      [marker,/wrong Storage policy owner/],
      [marker+asStorage+"ALTER TABLE storage.objects DISABLE ROW LEVEL SECURITY;",/Unexpected Storage/],
      [marker+"RESET ROLE; GRANT studio_fixture_storage_owner TO anon;"+asStorage,/Unexpected Storage/],
    ]) {
      await assert.rejects(db.transaction(tx => tx.exec(setup+storage)),reason);
      assert.deepEqual(await audit(db),beforeStorage);
      assert.deepEqual(await policies(),originalPolicies);
    }
    await db.exec("BEGIN;"+marker+asStorage+storage+"ROLLBACK;");
    assert.deepEqual(await audit(db),beforeStorage);
    assert.deepEqual(await policies(),originalPolicies);
    await db.transaction(tx => tx.exec(marker+asStorage+storage));
    assert.equal((await policies()).length,originalPolicies.length+1);
    const afterStorage = await audit(db);
    assert.deepEqual(afterStorage.grants,locked.grants);
    assert.deepEqual(afterStorage.buckets,beforeStorage.buckets);
    assert.ok(afterStorage.buckets.find(b=>b.bucket==="artworks").publicly_readable);
    assert.deepEqual(await snapshot(db,tables),expected);
  });

  await db.exec(catalogue);
  await db.exec(await sql("migrations/20270102000100_artwork_offers/migration.sql"));
  const upgraded = await snapshot(db,tables);
  for (const table of tables) {
    assert.equal(upgraded[table].length,expected[table].length);
    expected[table].forEach((row,i) => {
      for (const [field,value] of Object.entries(row)) assert.deepEqual(upgraded[table][i][field],value);
    });
  }
  assert(upgraded.Artwork.every(row => row.publication==="DRAFT" && row.saleStatus==="DISPLAY"));
  // Direct SQL preserves the old history. Only the CLI rehearsal records a new migration.
  assert.equal((await inspectLayout(db)).layout,"STOP");
  assert.deepEqual((await audit(db)).grants,locked.grants);

  await t.test("Deny browser access even with permissive upload rules and a new table, preserve other buckets", async () => {
    await db.exec(`CREATE TABLE future_table(id int);
      SET ROLE studio_fixture_storage_owner;
      INSERT INTO storage.buckets VALUES ('studio-artworks',false,NULL),('unrelated',false,NULL);
      GRANT SELECT,UPDATE,DELETE ON storage.objects TO anon,authenticated;
      CREATE POLICY fixture_permissive ON storage.objects FOR ALL TO anon,authenticated
        USING (true) WITH CHECK (true);
      SET ROLE studio_fixture_service;
      INSERT INTO storage.objects VALUES ('studio-artworks','retained');
      SET ROLE postgres;`);
    for (const role of ["anon","authenticated"]) {
      await db.exec("SET ROLE "+role);
      try {
        for (const table of [...tables,"future_table"]) {
          await assert.rejects(db.exec('SELECT count(*) FROM public."'+table+'"'),{code:"42501"});
          await assert.rejects(db.exec('INSERT INTO public."'+table+'" DEFAULT VALUES'),{code:"42501"});
          await assert.rejects(db.exec('UPDATE public."'+table+'" SET id=id WHERE false'),{code:"42501"});
          await assert.rejects(db.exec('DELETE FROM public."'+table+'" WHERE false'),{code:"42501"});
        }
        for (const bucket of ["artworks","studio-artworks"]) {
          await assert.rejects(db.query("INSERT INTO storage.objects VALUES ($1,$2)",[bucket,role]),{code:"42501"});
          for (const statement of [
            "SELECT 1 FROM storage.objects WHERE bucket_id=$1",
            "UPDATE storage.objects SET name=name WHERE bucket_id=$1 RETURNING 1",
            "DELETE FROM storage.objects WHERE bucket_id=$1 RETURNING 1",
          ]) assert.equal((await db.query(statement,[bucket])).rows.length,0);
        }
        await db.query("INSERT INTO storage.objects VALUES ('unrelated',$1)",[role]);
        await assert.rejects(db.query("UPDATE storage.objects SET bucket_id='studio-artworks' WHERE name=$1",[role]),{code:"42501"});
        assert.equal((await db.query("DELETE FROM storage.objects WHERE name=$1 RETURNING 1",[role])).rows.length,1);
      } finally {
        await db.exec("SET ROLE postgres");
      }
    }
    await db.exec("DROP TABLE future_table");
    await db.transaction(async tx => {
      await tx.exec("SET LOCAL ROLE studio_fixture_service");
      assert.equal((await tx.query("SELECT count(*) AS n FROM storage.objects WHERE bucket_id='artworks'")).rows[0].n,copy.size);
      assert.equal((await tx.query("DELETE FROM storage.objects WHERE name='retained' RETURNING 1")).rows.length,1);
    });
  });

  // Use the site's own server actions and media route on the restored Prisma data.
  const { saveArtwork, changeVisibility } = load("@/app/admin/(dashboard)/artworks/actions");
  const { submitCommission } = load("@/app/(client)/commissions/actions");
  const { GET } = load("@/app/media/[id]/route");
  const form = fields => {
    const body = new FormData();
    for (const [name,value] of Object.entries(fields)) body.set(name,value);
    return body;
  };
  const id = "art-1";
  const get = (suffix="") => GET(new Request("https://studio.example.test/media/"+id+suffix),{params:{id}});
  const row = () => state.prisma.artwork.findUniqueOrThrow({where:{id}});
  const version = async () => (await row()).updatedAt.toISOString();
  await t.test("Move a linked work to private derivatives, recover a failed upload and preserve both orders",async () => {
    const body = form({ id, version:await version(), title:"Study 1", description:"Example", publication:"DRAFT",
      saleStatus:"DISPLAY", image:new File([copy.get("1.png")],"study.png",{type:"image/png"}) });
    assert.equal((await get()).status,404);
    const denied = await saveArtwork(body);
    assert.ok(denied.recover && !denied.id);
    assert.match(denied.error,/verify studio access/);
    assert.equal(files.size,0);
    assert.equal((await row()).imageUrl,expected.Artwork[0].imageUrl);
    globalThis.studioTestUser = user;
    state.failThumbnail=true;
    assert.match((await saveArtwork(body)).error,/upload failed/i);
    assert.equal(files.size,0);
    assert.equal((await row()).imageUrl,expected.Artwork[0].imageUrl);
    state.failThumbnail=false;
    assert.equal((await saveArtwork(body)).id,id);
    assert.equal(files.size,2);
    assert.equal((await row()).imageHash,manifest.get("1.png"));
    assert.equal((await get()).status,200);
    globalThis.studioTestUser=null;
    assert.equal((await get()).status,404);
    assert.equal((await get("?thumb=1")).status,404);
    globalThis.studioTestUser=user;
    body.delete("image");
    body.set("version",await version());
    body.set("publication","PUBLISHED");
    assert.equal((await saveArtwork(body)).id,id);
    globalThis.studioTestUser=null;
    for (const suffix of ["","?thumb=1"]) {
      const response=await get(suffix);
      assert.equal(response.status,200);
      assert.equal(response.headers.get("cache-control"),"private, no-store");
      assert.equal((await sharp(Buffer.from(await response.arrayBuffer())).metadata()).format,"webp");
    }
    const preserved = ["Order","OrderItem","PrintVariant","_prisma_migrations"];
    assert.deepEqual(await snapshot(db,preserved),Object.fromEntries(preserved.map(name => [name,expected[name]])));
    verifyObjects(manifest,copy);
  });

  await t.test("Deduplicate concurrent submissions, reject a hidden reference and flag post-backup changes",async () => {
    const enquiry = form({name:"Example",email:"new@test.invalid",details:"Please send a quote",artwork:id});
    const sent = await Promise.all([submitCommission(enquiry),submitCommission(enquiry)]);
    assert.deepEqual(sent,[{success:true},{success:true}]);
    assert.equal(await state.prisma.commission.count(),3);
    globalThis.studioTestUser=user;
    assert.equal(await changeVisibility(form({id,publication:"ARCHIVED",version:await version()})),"");
    globalThis.studioTestUser=null;
    assert.equal((await get()).status,404);
    assert.equal((await get("?thumb=1")).status,404);
    assert.equal((await submitCommission(enquiry)).expired,true);
    assert.equal(await state.prisma.commission.count(),3);
    const latest=await snapshot(db,tables);
    assert.equal(latest.Commission.length-expected.Commission.length,1);
    assert.equal(latest.Artwork.filter(row => row.imageUrl!==expected.Artwork.find(old => old.id===row.id).imageUrl).length,1);
    assert.deepEqual(await snapshot(source,tables),expected);
    assert.deepEqual(await audit(source),before);
    verifyObjects(manifest,objects);
  });

  await t.test("Restore a final snapshot including the late enquiry, hidden work and its private image pair",async () => {
    const latest = await snapshot(db,tables);
    const derivatives = new Map([...files].map(([path,bytes]) => [path,digest(bytes)]));
    const saved = structuredClone(files);
    // The storage mock handles bytes only. Model its separate metadata index,
    // including the intermediate state where both new objects are unaccounted for.
    assert.equal((await audit(db)).files.missing_files,2);
    await db.transaction(async tx => {
      await tx.exec("SET LOCAL ROLE studio_fixture_service");
      for (const path of saved.keys()) {
        await tx.query("INSERT INTO storage.objects VALUES ('studio-artworks',$1)",[path]);
      }
    });
    const final = await PGlite.create({loadDataDir:await db.dumpDataDir("none")});
    try {
      await final.exec("SET ROLE postgres");
      assert.deepEqual(await snapshot(final,tables),latest);
      const check = await audit(final);
      assert.deepEqual(check.grants,locked.grants);
      assert.deepEqual(check.defaults,protectedDefaults);
      assert.equal(check.orders.broken_links,0);
      assert.equal(check.works.managed_keys,1);
      assert.deepEqual(check.files,{expected_files:2,stored_files:2,missing_files:0,extra_files:0});
      assert.equal(check.buckets.find(bucket => bucket.bucket==="studio-artworks").publicly_readable,false);
      const art = latest.Artwork.find(work => work.id===id);
      assert.equal(art.publication,"ARCHIVED");
      assert.equal(latest.Commission.length,3);
      assert.deepEqual(new Set(saved.keys()),new Set(["view.webp","thumb.webp"].map(name => art.imageUrl+"/"+name)));
      verifyObjects(derivatives,saved);
      verifyObjects(manifest,copy);
    } finally {
      await final.close();
    }
  });

  await t.test("Exercise editor saves at 4 MB, 5 MB, 12 MiB and one byte over the limit", async () => {
    globalThis.studioTestUser=user;
    const {maxUploadBytes: limit, uploadLimitLabel} = load("@/lib/studio/rules");
    const bytes = Buffer.alloc(12*1024*1024+1);
    Buffer.from(copy.get("2.png")).copy(bytes);
    for (const size of new Set([4_000_000,5_000_000,12*1024*1024,limit,limit+1])) {
      const image = new File([bytes.subarray(0,size)],"test.png",{type:"image/png"});
      const count = await state.prisma.artwork.count();
      const previous = files.size;
      const result = await saveArtwork(form({image}),true);
      if (size>limit) {
        assert.match(result.error,new RegExp(uploadLimitLabel));
        assert.equal(await state.prisma.artwork.count(),count);
        assert.equal(files.size,previous);
      } else {
        assert.ok(result.id,result.error);
        const draft = await state.prisma.artwork.findUniqueOrThrow({where:{id:result.id}});
        assert.equal(draft.publication,"DRAFT");
        assert.equal(files.size,previous+2);
        assert.equal(draft.imageHash,digest(bytes.subarray(0,size)));
      }
    }
    globalThis.studioTestUser=null;
  });
});
