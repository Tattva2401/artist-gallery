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
  const about = await readFile(".next/server/app/about.html","utf8");
  const classes = about.match(/<body class="([^"]+)"/)[1];
  const body = html.replace(/src="\/media\/([^?"]+)\?[^"]+"/g, (_, id) =>
    'src="data:image/webp;base64,' + images.get(id)?.toString("base64") + '"')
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
  const seen = new Set();
  const layout = load("@/app/(client)/layout.tsx").default;
  const page = load("@/app/(client)/page.tsx").default;
  for (const pageNumber of [1,2,3]) {
    const data = await gallery("","",pageNumber);
    assert.equal(data.total,26);
    for (const art of data.works) {
      assert.ok(!seen.has(art.id));
      seen.add(art.id);
      const response = await GET(new Request("https://test.local/media/"+art.id+"?thumb=1"),{params:{id:art.id}});
      assert.equal(response.status,200);
      images.set(art.id,Buffer.from(await response.arrayBuffer()));
    }
    const markup=renderToStaticMarkup(layout({children:await page({searchParams:{page:String(pageNumber)}})}));
    assert.equal(markup.match(/Sold out/g)?.length,data.works.length);
    assert.doesNotMatch(markup,/Checkout|₹|signup|Original Available|Unsplash|Existing work/i);
    if (process.env.STUDIO_SNAPSHOTS) await snapshot("gallery-"+pageNumber,markup,images);
  }
  assert.equal(seen.size,26);
  const id = drafts.at(-1).id;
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
  t.diagnostic("First 3 gallery thumbnails total " + Math.round([...images.values()].slice(0,3).reduce((n,b)=>n+b.length,0)/1024) + " KiB");
});
