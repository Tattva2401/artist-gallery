import test from "node:test";
import assert from "node:assert/strict";
import { readFile, mkdir, writeFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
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
  const body = html.replace(/(src|href)="\/media\/([^?"]+)\?([^"]+)"/g, (_, attr, id, query) => {
    const bytes = images.get(query.includes("thumb=1") ? id : id + ":full");
    assert.ok(bytes, "Missing proof image " + id);
    return attr + '="data:image/webp;base64,' + bytes.toString("base64") + '"';
  })
    .replaceAll("/studio-emblem.webp","data:image/webp;base64," + (await readFile("public/studio-emblem.webp")).toString("base64"));
  const doc = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style><body class="${classes}">${body}</body></html>`;
  await writeFile(join(dir, name+".html"), doc);
}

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
  const first = ["Portrait in Vermilion","Cranes in Moonlight","Sunflowers and Butterfly","Krishna","The Gramophone","Lotus Pond"];
  const captions = JSON.parse(await readFile("lib/studio/intake.json","utf8"));
  const rank = work => {
    const i = first.indexOf(captions[work.hash]?.title);
    return i === -1 ? first.length : i;
  };
  works.sort((a,b) => rank(a)-rank(b));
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
    drafts.push(art);
  }
  assert.equal(files.size,52);
  assert.equal((await gallery("","",1)).total,0);
  for (const draft of drafts) {
    const data = new FormData();
    for(const [key,val] of Object.entries(draft)) if(typeof val === "string") data.set(key,val);
    data.set("version",draft.updatedAt.toISOString());
    data.set("publication","PUBLISHED");
    assert.equal((await saveArtwork(data)).id,draft.id);
  }
  assert.equal((await gallery("","Nature",1)).total,5);
  // Promote from the last page even after the working title changes.
  const lead = drafts.find(row => row.title === "Cranes in Moonlight");
  await prisma.artwork.update({where:{id:lead.id}, data:{createdAt:new Date(0),title:"A changed caption"}});
  assert.equal((await gallery("","",1)).works[0].id,lead.id);
  await prisma.artwork.update({where:{id:lead.id}, data:{title:lead.title}});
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
    assert.match(markup, /<a class="brand" href="\/#top"/);
    const priority = [...markup.matchAll(/<img\b[^>]*fetchpriority="high"[^>]*>/gi)];
    assert.equal(priority.length,1);
    assert.ok(priority[0][0].includes("/media/" + data.works[0].id + "?"));
    const links = [...markup.matchAll(/<link[^>]+href="(\/media\/[^"]+)"/g)];
    const eager = [...markup.matchAll(/<img\b[^>]*loading="eager"[^>]*src="(\/media\/[^"]+)"/gi)].map(m=>m[1]);
    const deferred = [...markup.matchAll(/<img\b[^>]*loading="lazy"[^>]*src="\/media\/[^"]+"[^>]*>/gi)];
    assert.equal(deferred.length, data.works.length - eager.length);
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
  await prisma.artwork.update({where:{id:lead.id},data:{publication:"DRAFT"}});
  assert.equal((await gallery("","",1)).works[0].id,id);
  await prisma.artwork.update({where:{id:lead.id},data:{publication:"PUBLISHED",imageHash:null}});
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
