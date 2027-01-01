// Explicit integration test. Only invented data in PGlite, on an ephemeral
// IPv4 loopback port. Never accept a caller's database URL or Prisma config.
import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { cp, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { previous, ledger, entry, july, december, inspectLayout } from "./studio-schema.mjs";
import { catalogueProof } from "../scripts/catalogue-proof.mjs";

async function proof(db) {
  await db.exec("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
  try { return await catalogueProof(db); }
  finally { await db.exec("ROLLBACK"); }
}

test("Prisma CLI · apply pending migrations, compare to the model and repeat safely", async t => {
  const dir = await mkdtemp(join(tmpdir(),"studio-prisma-"));
  t.after(() => rm(dir,{recursive:true,force:true}));
  const db = await PGlite.create();
  const server = new PGLiteSocketServer({db,host:"127.0.0.1",port:0});
  t.after(async () => {
    try { await server.stop(); }
    finally { await db.close(); }
  });
  await db.exec(previous+ledger+await entry(july));
  await db.exec(`
    INSERT INTO "Artwork"(id,title,description,"imageUrl","updatedAt")
      VALUES ('work','Test painting','Original','fixture',now());
    INSERT INTO "Commission"(id,name,email,details,"updatedAt")
      VALUES ('request','Visitor','a@test.invalid','Synthetic',now());
    INSERT INTO "Address"(id,"userId","fullName",street,city,state,"postalCode","updatedAt")
      VALUES ('address','user','Name','Example','Town','State','000000',now());
    INSERT INTO "Order"(id,"customerName","customerEmail","shippingAddress","totalAmount","updatedAt")
      VALUES ('order','Customer','b@test.invalid','Example',2,now());
    INSERT INTO "PrintVariant"(id,"artworkId",size,price) VALUES ('print','work','A4',2);
    INSERT INTO "OrderItem"(id,"orderId","artworkId",size,price) VALUES ('item','order','work','A4',2);
  `);
  const before = await proof(db);
  const work = async () => (await db.query('SELECT * FROM "Artwork"')).rows[0];
  const old = await work();
  const history = async () => (await db.query("SELECT * FROM _prisma_migrations WHERE migration_name=$1",[july])).rows;
  const originalEntry = await history();
  assert.equal((await inspectLayout(db)).layout,"PRE_CATALOGUE");

  // Copy only the reviewed inputs. Run outside the project with a minimal
  // environment and a literal datasource generated from our own listener.
  await cp("prisma/schema.prisma",join(dir,"schema.prisma"));
  await cp("prisma/migrations",join(dir,"migrations"),{recursive:true});
  await Promise.race([server.start(),new Promise((_,reject) =>
    server.addEventListener("error",event => reject(event.detail),{once:true}))]);
  const address = server.getServerConn();
  assert.match(address,/^127\.0\.0\.1:[1-9]\d{0,4}$/);
  const url = "postgresql://postgres@"+address+"/postgres?sslmode=disable&connect_timeout=3";
  await writeFile(join(dir,"prisma.config.ts"),"export default "+JSON.stringify({
    schema:"schema.prisma", migrations:{path:"migrations"}, datasource:{url},
  }));
  const migrate = (...args) => promisify(execFile)(resolve("node_modules/.bin/prisma"),
    ["migrate",...args,"--config","prisma.config.ts"],{
      cwd:dir, timeout:30000,
      env:{PATH:process.env.PATH,HOME:dir,CHECKPOINT_DISABLE:"1",PRISMA_HIDE_UPDATE_MESSAGE:"1"},
    });

  const first = await migrate("deploy");
  assert.ok(first.stdout.includes(december));
  assert.equal((await inspectLayout(db)).layout,"CURRENT_MODEL");
  await migrate("diff","--from-config-datasource","--to-schema","schema.prisma","--exit-code");
  const after = await proof(db);
  for (const table of ["Address","Commission","Order","OrderItem","PrintVariant"]) {
    assert.deepEqual(after[table],before[table]);
  }
  assert.equal(after.Artwork.records,1);
  assert.deepEqual(await work(),{...old,publication:"DRAFT",saleStatus:"DISPLAY",altText:null,
    medium:null,year:null,imageHash:null,imageWidth:null,imageHeight:null,offers:[]});
  assert.deepEqual(await history(),originalEntry);
  assert.equal(after._prisma_migrations.records,3);

  await db.exec(`INSERT INTO "Commission"(id,name,email,details,"updatedAt")
    VALUES ('later','Visitor','c@test.invalid','After upgrade',now())`);
  const latest = await proof(db);
  assert.equal(latest.Commission.records,2);
  await migrate("deploy");
  assert.deepEqual(await proof(db),latest);
  assert.equal((await inspectLayout(db)).layout,"CURRENT_MODEL");
});
