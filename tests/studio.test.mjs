import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { PGlite } from "@electric-sql/pglite";
import sharp from "sharp";
import { studioHarness } from "./harness.mjs";
import { migration } from "./local-db.mjs";
import { inspectCollection } from "../scripts/intake.mjs";

function form(values) {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
}
const pixels = async color => new File([await sharp({create:{width:120,height:90,channels:3,background:color}}).png().toBuffer()], "sample.png", {type:"image/png"});

test("migration preserves the prior schema and handles the older recorded migration", async t => {
  const db = await PGlite.create();
  t.after(() => db.close());
  const current = execFileSync("node_modules/.bin/prisma",["migrate","diff","--from-empty","--to-schema","prisma/schema.prisma","--script"], {
    encoding:"utf8", env:{...process.env,DIRECT_URL:"postgresql://127.0.0.1:1/unused"},
  });
  await db.exec(current);
  assert.equal((await db.query('SELECT count(*) FROM "Artwork"')).rows[0].count, 0);
  await db.exec(`DROP INDEX "Commission_email_createdAt_idx";
    ALTER TABLE "Artwork" DROP COLUMN "altText", DROP COLUMN "imageHash", DROP COLUMN "imageHeight",
      DROP COLUMN "imageWidth", DROP COLUMN "medium", DROP COLUMN "publication", DROP COLUMN "saleStatus", DROP COLUMN "year";
    DROP TYPE "Publication", "SaleStatus";
    INSERT INTO "Artwork" (id,title,description,"imageUrl","updatedAt","isAvailable") VALUES ('old','Prior','','url',now(),false);
    INSERT INTO "PrintVariant" (id,"artworkId",size,price) VALUES ('print','old','A4',100);
    INSERT INTO "Commission" (id,name,email,details,"updatedAt") VALUES ('request','Guest','g@example.test','Existing request',now());`);
  await db.exec('CREATE ROLE anon; CREATE ROLE authenticated; GRANT SELECT ON "Artwork", "Commission" TO anon, authenticated;');
  await db.exec(migration);
  assert.equal((await db.query(`SELECT has_table_privilege('anon', '"Commission"', 'SELECT') AS readable`)).rows[0].readable,false);
  assert.equal((await db.query(`SELECT has_table_privilege('authenticated', '"Artwork"', 'SELECT') AS readable`)).rows[0].readable,false);
  const row = (await db.query('SELECT * FROM "Artwork"')).rows[0];
  assert.equal(row.publication,"DRAFT");
  assert.equal(row.saleStatus,"DISPLAY");
  assert.equal(row.isAvailable,false);
  assert.equal((await db.query('SELECT * FROM "PrintVariant"')).rows[0].price,100);
  assert.equal((await db.query('SELECT * FROM "Commission"')).rows[0].details,"Existing request");
});

test("access, catalogue lifecycle, private media, failure recovery and commissions", async t => {
  const app = await studioHarness();
  t.after(() => app.close());
  const { state, load, files, user } = app;
  const { prisma } = state;
  const { canAdmin, whatsappLink } = load("@/lib/studio/rules");
  const { saveArtwork, changeVisibility } = load("@/app/admin/(dashboard)/artworks/actions");
  const { gallery, findPublished } = load("@/app/actions/gallery");
  const { submitCommission } = load("@/app/(client)/commissions/actions");
  const { changeInquiry } = load("@/app/admin/(dashboard)/commissions/actions");
  const { GET } = load("@/app/media/[id]/route");
  const { login, logout } = load("@/app/admin/session");
  await t.test("admin login rejects non-admins, accepts the configured user and clears logout", async () => {
    assert.match(await login("",form({email:user.email,password:"incorrect"})),/denied/);
    assert.match(await login("",form({email:"guest@example.test",password:"fixture"})),/denied/);
    assert.equal(globalThis.studioTestUser,null);
    await assert.rejects(login("",form({email:user.email,password:"fixture"})),/Redirect \/admin$/);
    assert.equal(globalThis.studioTestUser.email,user.email);
    await assert.rejects(logout(),/Redirect \/admin\/login/);
    assert.equal(globalThis.studioTestUser,null);
  });
  const image = await pixels("#123456");
  const data = { title: "Test painting", category: "Nature", publication: "DRAFT", saleStatus: "SOLD", image };
  const media = id => GET(new Request("https://test.local/media/" + id + "?thumb=1"), { params: Promise.resolve({id}) });
  await t.test("deny missing, unconfirmed and self-assigned admin roles", async () => {
    assert.equal(canAdmin(null),false);
    assert.equal(canAdmin(user),false);
    assert.equal(canAdmin({email:user.email},user.email),false);
    assert.equal(canAdmin({app_metadata:{role:"admin"}}),true);
    globalThis.studioTestUser = { email:"visitor@example.test",user_metadata:{role:"admin"} };
    assert.match((await saveArtwork(form(data))).error,/verify studio access/);
    await assert.rejects(changeVisibility(form({})),/admin\/login/);
    await assert.rejects(changeInquiry("",form({})),/admin\/login/);
    assert.equal(files.size,0);
    assert.equal((await prisma.artwork.findUnique({where:{id:"prior"}})).description,"Retain this text");
    assert.equal((await gallery("","",1)).total,0);
  });
  globalThis.studioTestUser = user;
  await t.test("invalid and partially uploaded images cannot create records", async () => {
    assert.match((await saveArtwork(form({...data,title:"  "}))).error,/title/);
    assert.match((await saveArtwork(form({...data,saleStatus:"toString"}))).error,/valid/);
    assert.match((await saveArtwork(form({...data,image:new File(["bad"],"bad.png")}))).error,/readable/);
    state.failThumbnail = true;
    assert.match((await saveArtwork(form(data))).error,/upload failed/);
    assert.equal(files.size,0);
    state.failThumbnail = false;
    assert.equal(await prisma.artwork.count(),1);
  });
  await t.test("database rejection after upload only removes the unowned image pair", async () => {
    await state.db.exec(`ALTER TABLE "Artwork" ADD CONSTRAINT "reject_fixture" CHECK (title <> 'Rejected')`);
    const rejected = await saveArtwork(form({...data, title:"Rejected"}));
    assert.ok(rejected.error);
    assert.equal(files.size,0);
    assert.equal(await prisma.artwork.count(),1);
  });
  const saved = await saveArtwork(form(data));
  assert.ok(saved.id,saved.error);
  const id = saved.id;
  const get = () => prisma.artwork.findUniqueOrThrow({where:{id}});
  const version = async () => (await get()).updatedAt.toISOString();
  const draftVersion = await version();
  await t.test("a duplicate from another window refreshes studio counts without a second write", async t => {
    const before = await get();
    const previousFiles = new Map(files);
    const total = await prisma.artwork.count();
    globalThis.studioRevalidated = [];
    t.after(() => { delete globalThis.studioRevalidated; });
    assert.equal((await saveArtwork(form({ image }), true)).duplicate, id);
    assert.deepEqual(globalThis.studioRevalidated, ["/admin", "/admin/artworks"]);
    assert.equal(await prisma.artwork.count(), total);
    assert.deepEqual(await get(), before);
    assert.deepEqual(files, previousFiles);
  });
  await t.test("draft, duplicate, public detail and replacement", async () => {
    assert.equal(files.size,2);
    assert.equal((await saveArtwork(form(data))).duplicate,id);
    assert.equal(await findPublished(id),null);
    assert.equal((await media(id)).status,200);
    globalThis.studioTestUser=null;
    assert.equal((await media(id)).status,404);
    globalThis.studioTestUser=user;
    const edit = {...data,id,version:draftVersion,publication:"PUBLISHED",image:await pixels("#987654")};
    assert.equal((await saveArtwork(form(edit))).id,id);
    assert.match((await saveArtwork(form(edit))).error,/another window/);
    assert.equal((await findPublished(id)).saleStatus,"SOLD");
    assert.equal((await gallery("paint","Nature",999)).works[0].id,id);
    assert.equal((await gallery("%","",1)).total,0);
    globalThis.studioTestUser=null;
    const res = await media(id);
    assert.equal(res.status,200);
    assert.equal((await sharp(Buffer.from(await res.arrayBuffer())).metadata()).width,120);
    globalThis.studioTestUser=user;
  });
  await t.test("form validation, throttling, duplicate handling, contextual WhatsApp and inbox", async () => {
    const contact = { name:"Visitor",email:"Visitor@Example.test",details:"Blue and gold",artwork:id };
    assert.ok((await submitCommission(form({...contact,website:"spam"}))).error);
    assert.ok((await submitCommission(form({...contact,email:"no"}))).error);
    assert.ok((await submitCommission(form({...contact,details:"   "}))).error);
    assert.ok((await submitCommission(form(contact))).success);
    assert.ok((await submitCommission(form(contact))).success);
    assert.equal(await prisma.commission.count(),1);
    const request = await prisma.commission.findFirstOrThrow();
    assert.match(request.details,/Test painting/);
    const update={id:request.id,version:request.updatedAt.toISOString()};
    assert.match(await changeInquiry("",form({...update,status:"BAD"})),/Invalid/);
    assert.equal(await changeInquiry("",form({...update,status:"ACCEPTED"})),"Saved");
    assert.equal((await prisma.commission.findFirstOrThrow()).status,"ACCEPTED");
    for(const details of ["second","third"]) assert.ok((await submitCommission(form({...contact,details}))).success);
    assert.match((await submitCommission(form({...contact,details:"fourth"}))).error,/15 minutes/);
    const url=new URL(whatsappLink("919879571248","Blue & gold #2"));
    assert.equal(url.pathname,"/919879571248");
    assert.ok(url.searchParams.get("text").includes("Blue & gold #2"));
  });
  await t.test("unpublish, archive, restore, stale-write guard and duplicate retention", async () => {
    for(const publication of ["DRAFT","ARCHIVED","DRAFT"]) {
      const change=form({id,version:await version(),publication});
      assert.equal(await changeVisibility(change),"");
      assert.equal((await get()).publication,publication);
      assert.equal(await findPublished(id),null);
      assert.equal((await gallery("","",1)).total,0);
    }
    assert.match(await changeVisibility(form({id,version:draftVersion,publication:"ARCHIVED"})),/another window/);
    assert.equal((await get()).saleStatus,"SOLD");
    assert.equal((await submitCommission(form({name:"A",email:"test@example.com",artwork:id,details:"test"}))).error.includes("unavailable"),true);
  });
});

test("intake manifest contains 26 distinct sold works and two skipped copies", async t => {
  const checked = JSON.parse(await readFile("tests/intake-manifest.json","utf8"));
  const catalogue = JSON.parse(await readFile("lib/studio/intake.json","utf8"));
  assert.equal(new Set(checked.map(row=>row.hash)).size,26);
  assert.equal(checked.flatMap(row=>row.duplicates).length,2);
  for(const row of checked) assert.equal(catalogue[row.hash].saleStatus,"SOLD");
  try {
    const works = await inspectCollection();
    assert.deepEqual(works,checked);
  } catch (error) {
    if(error.code!=="ENOENT") throw error;
    t.diagnostic("Original images absent in this checkout. Checked manifest only.");
  }
});
