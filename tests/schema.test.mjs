// Exercise the read-only check on disposable PGlite instances without a listener.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { PGlite } from "@electric-sql/pglite";
import { previous, ledger, migration, entry, july, december, inspectLayout } from "./studio-schema.mjs";

const initial = await migration(july);
const catalogue = await migration(december);
const one = ledger + await entry(july);
const two = one + await entry(december);

async function fixture(t, sql) {
  const db = await PGlite.create();
  t.after(() => db.close());
  await db.exec(sql);
  return db;
}

test("Schema · upgrading the frozen earlier model matches the current Prisma model", async t => {
  const unused = "postgresql://127.0.0.1:1/unused";
  const model = execFileSync("node_modules/.bin/prisma",
    ["migrate","diff","--from-empty","--to-schema","prisma/schema.prisma","--script"],
    {encoding:"utf8",env:{...process.env,DATABASE_URL:unused,DIRECT_URL:unused}});
  const offers = "20270102000100_artwork_offers";
  const target = await fixture(t,model+two+await entry(offers));
  const expected = await inspectLayout(target);
  assert.equal(expected.layout,"CURRENT_MODEL");

  const copy = await fixture(t,previous+one);
  assert.equal((await inspectLayout(copy)).layout,"PRE_CATALOGUE");
  await copy.exec(catalogue+await entry(december)+await migration(offers));
  const unrecorded = await inspectLayout(copy);
  assert.equal(unrecorded.fingerprint,expected.fingerprint);
  assert.equal(unrecorded.layout,"STOP");
  await copy.exec(await entry(offers));
  assert.deepEqual(await inspectLayout(copy),expected);
  await copy.exec('DROP INDEX "Artwork_imageHash_key"');
  assert.equal((await inspectLayout(copy)).layout,"STOP");
});

test("Schema · successful SQL replay from empty still lacks the current order and address layout", async t => {
  const db = await fixture(t,initial+one);
  assert.equal((await inspectLayout(db)).layout,"STOP");
  await db.exec(catalogue+await entry(december));
  const report = await inspectLayout(db);
  assert.equal(report.initial,1);
  assert.equal(report.catalogue,1);
  assert.equal(report.layout,"STOP");
  await assert.rejects(db.query('SELECT 1 FROM "Address"'),{code:"42P01"});
  await assert.rejects(db.query('SELECT "customerEmail" FROM "Order"'),{code:"42703"});
  await db.query('SELECT 1 FROM "CommissionRequest"');
});

test("Schema · stop for drift, changed history or a filtered migration ledger", async t => {
  const db = await fixture(t,previous+one);
  const expected = await inspectLayout(db);
  assert.equal(expected.layout,"PRE_CATALOGUE");
  for (const [change,undo] of [
    ['ALTER TABLE "Order" ALTER COLUMN "updatedAt" TYPE timestamp(6)',
      'ALTER TABLE "Order" ALTER COLUMN "updatedAt" TYPE timestamp(3)'],
    ['ALTER TABLE "Artwork" ALTER COLUMN "isAvailable" DROP NOT NULL',
      'ALTER TABLE "Artwork" ALTER COLUMN "isAvailable" SET NOT NULL'],
    ['ALTER TABLE "Artwork" ALTER COLUMN "isAvailable" SET DEFAULT false',
      'ALTER TABLE "Artwork" ALTER COLUMN "isAvailable" SET DEFAULT true'],
    ['ALTER TABLE "OrderItem" DROP CONSTRAINT "OrderItem_orderId_fkey"',
      'ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"(id) ON DELETE CASCADE ON UPDATE CASCADE'],
    [`ALTER TYPE "PaymentStatus" RENAME VALUE 'PAID' TO 'OTHER'`,
      `ALTER TYPE "PaymentStatus" RENAME VALUE 'OTHER' TO 'PAID'`],
    ['CREATE TABLE "CommissionRequest" (id text)','DROP TABLE "CommissionRequest"'],
    ['UPDATE _prisma_migrations SET finished_at=NULL','UPDATE _prisma_migrations SET finished_at=now()'],
    ['UPDATE _prisma_migrations SET rolled_back_at=now()','UPDATE _prisma_migrations SET rolled_back_at=NULL'],
    ["UPDATE _prisma_migrations SET checksum='unexpected'","DELETE FROM _prisma_migrations;"+await entry(july)],
    [await entry(december),"DELETE FROM _prisma_migrations WHERE migration_name='"+december+"'"],
  ]) {
    await db.exec(change);
    assert.equal((await inspectLayout(db)).layout,"STOP",change);
    await db.exec(undo);
    assert.deepEqual(await inspectLayout(db),expected);
  }
  await db.exec(`CREATE ROLE visitor;
    GRANT SELECT ON public._prisma_migrations TO visitor;
    ALTER TABLE public._prisma_migrations ENABLE ROW LEVEL SECURITY;
    SET ROLE visitor;`);
  await assert.rejects(inspectLayout(db),{code:"42501"});
  await db.exec("RESET ROLE");
  assert.deepEqual(await inspectLayout(db),expected);
});

test("Schema · a late index collision rolls back the entire catalogue change", async t => {
  const db = await fixture(t,previous+one);
  await db.exec(`INSERT INTO "Artwork"(id,title,description,"imageUrl","updatedAt")
    VALUES ('old','Synthetic','Test','fixture',now())`);
  const original = await db.query('SELECT * FROM "Artwork"');
  const expected = await inspectLayout(db);
  await db.exec('CREATE INDEX "Commission_email_createdAt_idx" ON "Commission" (id)');
  const collision = await inspectLayout(db);
  assert.equal(collision.layout,"STOP");
  // Deliberately exercise the failure path in memory even after a refusal.
  await assert.rejects(db.exec(catalogue),{code:"42P07"});
  await db.exec("ROLLBACK");
  assert.deepEqual(await inspectLayout(db),collision);
  assert.deepEqual((await db.query('SELECT * FROM "Artwork"')).rows,original.rows);
  await db.exec('DROP INDEX "Commission_email_createdAt_idx"');
  assert.deepEqual(await inspectLayout(db),expected);
});
