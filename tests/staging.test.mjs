import test from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { audit, baseline, denials, fingerprint, rollbackCheck, seed, upgrade } from "./staging.mjs";
import { previous, migration, december } from "./studio-schema.mjs";

async function run(db, input) {
  try {
    return (await db.exec("BEGIN;\n"+input+"\nCOMMIT;")).flatMap(r => r.rows);
  } catch (error) {
    await db.exec("ROLLBACK");
    throw error;
  }
}

const roles = `CREATE ROLE postgres; CREATE ROLE anon; CREATE ROLE authenticated;
  REVOKE CREATE ON SCHEMA public FROM PUBLIC;
  GRANT CREATE ON SCHEMA public TO postgres;
  SET ROLE postgres;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;`;
const restricted = [{relations:6, protected:6, clients:2, grants:0, defaults:0}];

test("Staging · server data survives the upgrade and both browser roles are denied throughout", async t => {
  const db = await PGlite.create();
  const reference = await PGlite.create();
  t.after(async () => { await db.close(); await reference.close(); });
  await db.exec(roles);
  await run(db,baseline);
  await reference.exec(previous);
  for (const upgraded of [false,true]) {
    if (upgraded) {
      await run(db,upgrade);
      await reference.exec(await migration(december));
    }
    assert.deepEqual(await run(db,fingerprint),await run(reference,fingerprint));
    assert.deepEqual(await run(db,denials+audit+";"),restricted);
    await db.exec("BEGIN;"+seed);
    for (const name of ["Address","Artwork","Commission","Order","OrderItem","PrintVariant"]) {
      const result = await db.query(`SELECT count(*)::int AS total FROM public."${name}"`);
      assert.deepEqual(result.rows,[{total:1}]);
    }
    await db.exec("ROLLBACK");
  }
  const edits = (await db.exec(rollbackCheck)).flatMap(result => result.rows);
  assert.deepEqual(edits,[{published:1,late:1,accepted:1,linked:1}]);
  await assert.rejects(run(db,baseline),/empty public schema/);
  await assert.rejects(run(db,upgrade),/already exists/);
  assert.deepEqual((await db.query('SELECT * FROM "Artwork"')).rows,[]);
});

test("Staging · refuse residual permissions, existing data and unmarked databases", async t => {
  const db = await PGlite.create();
  t.after(() => db.close());
  await db.exec(roles+"ALTER DEFAULT PRIVILEGES GRANT SELECT ON TABLES TO PUBLIC;");
  await assert.rejects(run(db,baseline),/Unexpected table/);
  await db.exec("ALTER DEFAULT PRIVILEGES REVOKE SELECT ON TABLES FROM PUBLIC;");
  await run(db,baseline);
  await db.exec('GRANT SELECT(id) ON "Artwork" TO anon');
  await assert.rejects(run(db,upgrade),/Unexpected table/);
  await assert.rejects(run(db,denials),/Unexpected access/);
  await db.exec('REVOKE SELECT(id) ON "Artwork" FROM anon;'+seed);
  await assert.rejects(run(db,upgrade),/empty synthetic baseline/);
  assert.deepEqual((await db.query('SELECT id FROM "Artwork"')).rows,[{id:"fixture-art"}]);
  await db.exec('TRUNCATE "Artwork","Commission","Order","OrderItem","Address","PrintVariant";'+
    'COMMENT ON TABLE "Artwork" IS NULL');
  await assert.rejects(run(db,upgrade),/empty synthetic baseline/);
});
