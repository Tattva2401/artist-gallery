import test from "node:test";
import assert from "node:assert/strict";
import { readFile, mkdir, writeFile, readdir, stat } from "node:fs/promises";
import { join } from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { offlineShowcase } from "./offline-showcase.mjs";
import { studioHarness } from "./harness.mjs";
import { inspectCollection } from "../scripts/intake.mjs";

async function snapshot(name, html, images) {
  const dir = ".studio-local/review";
  await mkdir(dir, {recursive:true});
  const cssFiles = await readdir(".next/static/css");
  let css = (await Promise.all(cssFiles.map(f => readFile(".next/static/css/"+f,"utf8")))).join("\n");
  for (const font of await readdir(".next/static/media")) {
    if (font.endsWith(".woff2")) css = css.replaceAll("/_next/static/media/"+font,
      "data:font/woff2;base64," + (await readFile(".next/static/media/"+font)).toString("base64"));
  }
  const shell = await readFile(".next/server/app/_not-found.html","utf8");
  const classes = shell.match(/<body class="([^"]+)"/)[1];
  // These static proofs have no hydration script, so expose the no-script pictures.
  const body = html.replace(/<\/?noscript>/g, "").replace(/(src|href)="\/media\/([^?"]+)\?([^"]+)"/g, (_, attr, id, query) => {
    const bytes = images.get(query.includes("thumb=1") ? id : id + ":full");
    assert.ok(bytes, "Missing proof image " + id);
    return attr + '="data:image/webp;base64,' + bytes.toString("base64") + '"';
  })
    .replaceAll("/january-logo.jpeg","data:image/jpeg;base64," + (await readFile("public/january-logo.jpeg")).toString("base64"));
  const doc = `<!doctype html><html lang="en" data-look="seal"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style><body class="${classes}">${body}</body></html>`;
  await writeFile(join(dir, name+".html"), doc);
}

test("offline album escapes artwork text, wraps navigation and rejects missing images", () => {
  const photo=Buffer.from("fixture");
  const first={title:'Sun & <moon>',altText:'A "gold" study',thumb:photo,full:photo};
  const album=offlineShowcase([first,{...first,title:"Second"},{...first,title:"Third"}]);
  assert.match(album,/Sun &amp; &lt;moon&gt;/);
  assert.match(album,/A &quot;gold&quot; study/);
  assert.match(album,/#work-3">Previous<.*#work-2">Next</);
  assert.match(album,/#work-2">Previous<.*#work-1">Next</);
  assert.throws(()=>offlineShowcase([{...first,full:undefined}]),/Missing offline image/);
  assert.throws(()=>offlineShowcase([]),/Missing offline paintings/);
});

test("the complete intake can be reviewed, published, filtered, paged and rendered offline", async t => {
  let works;
  try { works = await inspectCollection(); }
  catch (error) {
    if (error.code === "ENOENT") return t.skip("Artist image folder is local only");
    throw error;
  }
  globalThis.React = React;
  const { load, user, files, state, close } = await studioHarness();
  t.after(close);
  const { prisma } = state;
  globalThis.studioTestUser = user;
  const { saveArtwork } = load("@/app/admin/(dashboard)/artworks/actions");
  const { gallery } = load("@/app/actions/gallery");
  const { GET } = load("@/app/media/[id]/route");
  const images = new Map();
  const drafts = [];
  const { openingHash, byPreviewOrder, previewOrder } = load("@/lib/studio/selection");
  const captions = JSON.parse(await readFile("lib/studio/intake.json","utf8"));
  works.sort(byPreviewOrder);
  assert.equal(new Set(previewOrder).size,6);
  assert.deepEqual(works.slice(0,6).map(work=>work.hash),previewOrder);
  for (const work of [...works].reverse()) {
    const form = new FormData();
    form.set("image",new File([await readFile(join("mom's artworks",work.file))],work.file,{type:"image/jpeg"}));
    const saved = await saveArtwork(form,true);
    assert.ok(saved.id,saved.error);
    for (const duplicate of work.duplicates) {
      form.set("image",new File([await readFile(join("mom's artworks",duplicate))],duplicate));
      assert.equal((await saveArtwork(form,true)).duplicate,saved.id);
    }
    const art = await prisma.artwork.findUniqueOrThrow({where:{id:saved.id}});
    assert.equal(art.publication,"DRAFT");
    assert.equal(art.saleStatus,"SOLD");
    assert.equal(art.title,captions[work.hash].title);
    assert.ok(art.altText?.trim() && art.altText !== art.title);
    drafts.push(art);
  }
  assert.equal(files.size,52);
  const originals = await Promise.all(works.map(async work => (await stat(join("mom's artworks",work.file))).size));
  const objects = Array.from(files.values(), bytes => bytes.length);
  t.diagnostic("Largest unique original " + Math.max(...originals) + " bytes");
  t.diagnostic("Largest stored derivative " + Math.max(...objects) + " bytes");
  t.diagnostic("Total private media for this import " + objects.reduce((sum,n) => sum+n,0) + " bytes");
  assert.equal((await gallery("","",1)).total,0);
  for (const draft of drafts) {
    const data = new FormData();
    for(const [key,val] of Object.entries(draft)) if(typeof val === "string") data.set(key,val);
    data.set("version",draft.updatedAt.toISOString());
    data.set("publication","PUBLISHED");
    assert.equal((await saveArtwork(data)).id,draft.id);
  }
  assert.equal((await gallery("","Nature",1)).total,5);
  // Force the intake match onto page three, then pin the verified record.
  const lead = drafts.find(row => row.imageHash === openingHash);
  await prisma.artwork.update({where:{id:lead.id}, data:{createdAt:new Date(0)}});
  assert.equal((await gallery("","",1)).works[0].id,lead.id);
  process.env.STUDIO_FEATURED_ARTWORK_ID = lead.id;
  const seen = new Set();
  const layout = load("@/app/(client)/layout.tsx").default;
  const page = load("@/app/(client)/page.tsx").default;
  for (const pageNumber of [1,2,3]) {
    const data = await gallery("","",pageNumber);
    assert.equal(data.total,26);
    assert.equal(data.works.length, pageNumber === 3 ? 2 : 12);
    assert.equal(data.works.some(row => row.id === lead.id), pageNumber === 1);
    for (const art of data.works) {
      assert.ok(!seen.has(art.id));
      seen.add(art.id);
      const response = await GET(new Request("https://test.local/media/"+art.id+"?thumb=1"),{params:{id:art.id}});
      assert.equal(response.status,200);
      images.set(art.id,Buffer.from(await response.arrayBuffer()));
    }
    const markup=renderToStaticMarkup(layout({children:await page({searchParams:{page:String(pageNumber)}})}));
    assert.equal(markup.match(/Sold out/g)?.length,data.works.length);
    assert.equal(markup.includes("Explore the collection"),pageNumber === 1);
    assert.match(markup, /<div id="top" class="exhibition /);
    assert.match(markup, /<a class="signature" aria-label="Tattva Art Studio" href="\/#top"/);
    const priority = [...markup.matchAll(/<img\b[^>]*fetchpriority="high"[^>]*>/gi)];
    assert.equal(priority.length,1);
    assert.ok(priority[0][0].includes("/media/" + data.works[0].id + "?"));
    const links = [...markup.matchAll(/<link[^>]+href="(\/media\/[^"]+)"/g)];
    const eager = [...markup.matchAll(/<img\b[^>]*loading="eager"[^>]*src="(\/media\/[^"]+)"/gi)].map(m=>m[1]);
    const deferred = [...markup.matchAll(/<img\b[^>]*loading="lazy"[^>]*src="\/media\/[^"]+"[^>]*>/gi)];
    assert.equal(deferred.length, data.works.length - eager.length);
    assert.equal((markup.match(/<noscript><img[^>]*loading="lazy"/g) ?? []).length, deferred.length);
    assert.doesNotMatch(markup, /<noscript><img[^>]*loading="eager"/);
    for (const [tag] of deferred) assert.match(tag, /fetchpriority="low"/i);
    const expected = data.works.slice(0,pageNumber === 1 ? 1 : 3);
    assert.equal(eager.length,expected.length);
    for (const [index,src] of eager.entries()) {
      assert.ok(src.startsWith("/media/" + expected[index].id + "?"));
      assert.ok(src.endsWith("thumb=1"));
    }
    assert.equal(new Set(links.map(m=>m[1])).size,links.length);
    for (const [,href] of links) assert.ok(eager.includes(href));
    assert.ok(links.some(m=>priority[0][0].includes(m[1])));
    assert.doesNotMatch(markup, /imageHash|imageUrl|[a-f0-9]{64}|studio-artworks/);
    assert.doesNotMatch(markup,/Checkout|₹|signup|Original Available|Unsplash|Existing work/i);
    if (process.env.STUDIO_SNAPSHOTS) await snapshot("gallery-"+pageNumber,markup,images);
  }
  assert.equal(seen.size,26);
  if (process.env.STUDIO_SNAPSHOTS) {
    const worksById = new Map(drafts.map(work => [work.id,work]));
    const album = [];
    for (const id of seen) {
      const {title,altText} = worksById.get(id);
      const response = await GET(new Request("https://test.local/media/"+id),{params:{id}});
      assert.equal(response.status,200);
      assert.equal(response.headers.get("content-type"),"image/webp");
      album.push({title,altText,thumb:images.get(id),full:Buffer.from(await response.arrayBuffer())});
    }
    const output = offlineShowcase(album);
    assert.equal(output.match(/<img /g)?.length,52);
    assert.equal(output.match(/class="work"/g)?.length,26);
    assert.doesNotMatch(output, /<(?:script|form|iframe)\b|href="(?!#)|src="(?!data:image\/webp;base64,)/);
    const targets = new Set([...output.matchAll(/ id="([^"]+)"/g)].map(m=>m[1]));
    for (const [,target] of output.matchAll(/href="#([^"]+)"/g)) assert.ok(targets.has(target),target);
    await writeFile(".studio-local/review/collection.html",output,{mode:0o600});
  }
  const id = drafts.at(-1).id;
  const full = await GET(new Request("https://test.local/media/"+id),{params:{id}});
  images.set(id+":full",Buffer.from(await full.arrayBuffer()));
  const about = load("@/app/(client)/about/page.tsx").default;
  const bio = renderToStaticMarkup(layout({children:await about()}));
  assert.match(bio,/from-teaching-to-art/);
  assert.match(bio,/Supported by Family/);
  if (process.env.STUDIO_SNAPSHOTS) await snapshot("about",bio,images);
  for(const [name, route, args] of [
    ["detail","artwork/[id]",{params:{id}}],["enquiry","commissions",{searchParams:{artwork:id}}]
  ]) {
    const render = load("@/app/(client)/"+route+"/page.tsx").default;
    const markup=renderToStaticMarkup(layout({children:await render(args)}));
    assert.match(markup,/wa.me\/919879571248/);
    assert.ok(markup.includes(encodeURIComponent(drafts.at(-1).title)));
    if(process.env.STUDIO_SNAPSHOTS) await snapshot(name,markup,images);
  }
  for(const [name,route] of [["edit","artworks/[id]"],["list","artworks"],["inbox","commissions"]]) {
    const admin = load("@/app/admin/(dashboard)/layout.tsx").default;
    const render = load("@/app/admin/(dashboard)/"+route+"/page.tsx").default;
    const markup=renderToStaticMarkup(await admin({children:await render({params:{id},searchParams:{}})}));
    assert.doesNotMatch(markup,/Sizes &amp; Pricing|Stock|Checkout/);
    if (process.env.STUDIO_SNAPSHOTS) await snapshot(name,'<div class="admin">'+markup+'</div>',images);
  }
  t.diagnostic("Largest thumbnail " + Math.max(...[...images].filter(([key])=>!key.endsWith(":full")).map(([,bytes])=>bytes.length)) + " bytes");
  t.diagnostic("Prioritised lead thumbnail " + images.get(lead.id).length + " bytes");
  await t.test("rename every painting in place without changing the selection, public links or history",async () => {
    const { viewerPage } = load("@/app/actions/viewer");
    const { submitCommission } = load("@/app/(client)/commissions/actions");
    const detail = load("@/app/(client)/artwork/[id]/page.tsx");
    const admin = load("@/app/admin/(dashboard)/artworks/page.tsx").default;
    const edit = load("@/app/admin/(dashboard)/artworks/[id]/page.tsx").default;
    const enquiry = new FormData();
    const email = "rename@example.test";
    for (const [key,value] of Object.entries({email,name:"Test",details:"First request",artwork:lead.id})) enquiry.set(key,value);
    assert.ok((await submitCommission(enquiry)).success);
    const history = await prisma.commission.findFirstOrThrow({where:{email}});
    assert.ok(history.details.startsWith("Reference: "+lead.title+" ("+lead.id+")"));
    // This fixture intentionally retains the historical Order columns.
    await state.db.query(`INSERT INTO "Order" (id,"clientEmail","totalAmount","stripeSessionId")
      VALUES ('order-test',$1,1,'test')`,[email]);
    await state.db.query(`INSERT INTO "OrderItem" (id,"orderId","artworkId",size,price)
      VALUES ('item-test','order-test',$1,'Test',1)`,[lead.id]);
    const item = await prisma.orderItem.findUniqueOrThrow({where:{id:"item-test"}});
    const before = await prisma.artwork.findMany({where:{publication:"PUBLISHED"}});
    const originals = new Map(files);
    const names = new Map();
    const title = "ચાંદની & उड़ान — 50%_‘૨’";
    const repeated = "સમાન નામ";
    for (const [i,art] of before.entries()) {
      const name = art.id === lead.id ? title : i < 4 ? repeated : i === 5 || i === 6 ? "क".repeat(140) : "चित्र "+i;
      const form = new FormData();
      for (const [key,value] of Object.entries(art)) if (typeof value === "string") form.set(key,value);
      form.set("title",name);
      form.set("version",art.updatedAt.toISOString());
      assert.equal((await saveArtwork(form)).id,art.id);
      names.set(art.id,name);
      const saved = await prisma.artwork.findUniqueOrThrow({where:{id:art.id}});
      assert.deepEqual(saved,{...art,title:name,updatedAt:saved.updatedAt});
      assert.ok(saved.altText && saved.altText !== name);
    }
    assert.equal(names.size,26);
    assert.deepEqual(files,originals);
    const after = [];
    for (const [number,length] of [[1,12],[2,12],[3,2]]) {
      const {works} = await gallery("","",number);
      assert.equal(works.length,length);
      const viewer = await viewerPage("","",number);
      assert.deepEqual(viewer.works.map(row=>row.id),works.map(row=>row.id));
      for (const work of viewer.works) {
        assert.equal(work.title,names.get(work.id));
        after.push(work.id);
      }
    }
    assert.deepEqual(after,[...seen]);
    assert.equal((await gallery(repeated,"",1)).total,[...names.values()].filter(n=>n===repeated).length);
    assert.deepEqual((await gallery("50%_",lead.category,1)).works.map(row=>row.id),[lead.id]);
    const escaped = title.replace("&","&amp;");
    const home = renderToStaticMarkup(await page({searchParams:{}}));
    assert.ok(home.includes('aria-label="Enlarge '+escaped+'"') && home.includes('href="/artwork/'+lead.id+'"'));
    const params = {id:lead.id};
    const searchParams = {q:"ચાંદની"};
    assert.ok(renderToStaticMarkup(await admin({searchParams})).includes("Edit painting "+escaped));
    assert.ok(renderToStaticMarkup(await edit({params,searchParams})).includes('value="'+escaped+'"'));
    assert.ok(renderToStaticMarkup(await detail.default({params})).includes(encodeURIComponent(title)));
    process.env.STUDIO_URL = "https://studio.example.test";
    const meta = await detail.generateMetadata({params});
    assert.ok(meta.openGraph.title.startsWith(title));
    assert.equal(meta.alternates.canonical.pathname,"/artwork/"+lead.id);
    assert.equal(meta.openGraph.images[0].url.pathname,"/media/"+lead.id);
    assert.ok((await submitCommission(enquiry)).success);
    assert.equal(await prisma.commission.count({where:{email}}),1,"lost response retried after rename");
    enquiry.set("details","New request");
    assert.ok((await submitCommission(enquiry)).success);
    const latest = await prisma.commission.findFirstOrThrow({where:{email,id:{not:history.id}}});
    assert.equal(latest.details,"Reference: "+title+" ("+lead.id+")\n\nNew request");
    assert.deepEqual(await prisma.commission.findUnique({where:{id:history.id}}),history);
    assert.deepEqual(await prisma.orderItem.findUnique({where:{id:item.id}}),item);
  });
  await prisma.artwork.update({where:{id:lead.id},data:{publication:"DRAFT"}});
  assert.equal((await gallery("","",1)).works[0].id,id);
  await prisma.artwork.update({where:{id:lead.id},data:{publication:"PUBLISHED",imageHash:null}});
  assert.equal((await gallery("","",1)).works[0].id,lead.id);
  const original = await prisma.artwork.findUniqueOrThrow({where:{id:lead.id}});
  await prisma.artwork.update({where:{id:lead.id},data:{imageUrl:"unsupported"}});
  assert.equal((await gallery("","",1)).works[0].id,id);
  await prisma.artwork.update({where:{id:lead.id},data:{imageUrl:original.imageUrl}});
  process.env.STUDIO_FEATURED_ARTWORK_ID = "";
  assert.equal((await gallery("","",1)).works[0].id,id);
  await prisma.artwork.update({where:{id:lead.id},data:{imageHash:lead.imageHash}});
  let skipped = 0;
  for (const work of works) {
    for (const filename of [work.file,...work.duplicates]) {
      const form = new FormData();
      form.set("image",new File([await readFile(join("mom's artworks",filename))],filename));
      assert.ok((await saveArtwork(form,true)).duplicate);
      skipped++;
    }
  }
  assert.equal(skipped,28);
  assert.equal(files.size,52);
  t.diagnostic("First 3 gallery thumbnails total " + Math.round([...images.values()].slice(0,3).reduce((n,b)=>n+b.length,0)/1024) + " KiB");
});
