import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import React from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import sharp from "sharp";
import { studioHarness } from "./harness.mjs";

const form = fields => {
  const body = new FormData();
  for (const [key, value] of Object.entries(fields)) body.set(key, value);
  return body;
};
const pixels = (width, height, color = "#bc7900") => sharp({ create: { width, height, channels: 3, background: color } });
const file = bytes => new File([bytes], "test.png", { type: "image/png" });

test("Phase 8 isolated regressions", async t => {
  globalThis.React = React;
  const { load, state, user, files, close } = await studioHarness();
  t.after(close);
  const { prisma } = state;
  const { viewerPage } = load("@/app/actions/viewer");
  const { gallery, findPublished } = load("@/app/actions/gallery");
  const { saveArtwork, changeVisibility } = load("@/app/admin/(dashboard)/artworks/actions");
  const { submitCommission } = load("@/app/(client)/commissions/actions");
  const { GET } = load("@/app/media/[id]/route");
  const { pageNumber, galleryURL, returnURL, single } = load("@/lib/studio/navigation");
  const { publicBase, sharePage } = load("@/lib/studio/sharing");
  const media = (id, suffix = "") => GET(new Request("https://studio.example.test/media/" + id + suffix), {params:{id}});
  const home = load("@/app/(client)/page.tsx").default;
  const enquiry = load("@/app/(client)/commissions/page.tsx").default;
  const metadata = load("@/app/(client)/artwork/[id]/page.tsx").generateMetadata;
  const sitemap = load("@/app/sitemap.ts").default;
  const admin = name => load("@/app/admin/(dashboard)/" + name + "/page.tsx").default;
  const args = searchParams => ({searchParams});
  await t.test("clean local return links and robust query parsing", async () => {
    for (const invalid of [["2","3"], "-7", "1.4", "Infinity", "00", "2e3", "9".repeat(60)]) assert.equal(pageNumber(invalid),1);
    assert.equal(single(["text","other"]),"");
    assert.equal(single("x".repeat(90),60).length,60);
    const valid = galleryURL("Blue & gold",2,"#1_%?","work-safe");
    assert.equal(returnURL("safe",valid),valid);
    for (const invalid of ["//outside.example/#work-safe","/admin#work-safe","/?page=2#work-other","javascript:alert(1)"]) {
      assert.equal(returnURL("safe",invalid),"/#collection");
    }
    assert.match(html(await home(args({q:["x","y"],page:"0"}))),/collection is being prepared/);
    assert.equal(publicBase(),undefined);
    process.env.STUDIO_URL = "https://localhost:3200";
    assert.equal(publicBase(),undefined);
    process.env.STUDIO_URL = "https://studio.example.test";
    const meta = sharePage("/","Studio","Paintings");
    assert.equal(meta.openGraph.images[0].url.href,"https://studio.example.test/studio-card");
    assert.equal(meta.alternates.canonical.href,"https://studio.example.test/");
  });

  await t.test("file formats, orientation, animation, broken files and upload boundaries", async () => {
    const { prepareImage } = load("@/lib/studio/images");
    const { maxUploadBytes, uploadLimitLabel } = load("@/lib/studio/rules");
    const rotated = await pixels(90,120).withMetadata({orientation:6}).jpeg().toBuffer();
    const result = await prepareImage(file(rotated));
    assert.deepEqual([result.fields.imageWidth,result.fields.imageHeight],[120,90]);
    for (const type of ["webp","png"]) {
      const { fields, data, thumbnail } = await prepareImage(file(await pixels(3000,900)[type]().toBuffer()));
      assert.deepEqual([fields.imageWidth,fields.imageHeight],[2400,720]);
      assert.equal((await sharp(data).metadata()).format,"webp");
      assert.equal((await sharp(thumbnail).metadata()).width,800);
    }
    const portrait = await prepareImage(file(await pixels(1000,2000).png().toBuffer()));
    const reduced = await sharp(portrait.thumbnail).metadata();
    assert.deepEqual([reduced.width,reduced.height],[400,800]);
    assert.deepEqual([portrait.fields.imageWidth,portrait.fields.imageHeight],[1000,2000]);
    const animated = await sharp(Buffer.concat([Buffer.alloc(300),Buffer.alloc(300,255)]),
      {raw:{width:10,height:20,channels:3,pageHeight:10}}).webp({delay:[100,100],loop:0}).toBuffer();
    assert.equal((await sharp(animated).metadata()).pages,2);
    for (const bad of [Buffer.alloc(0), Buffer.from("unreadable"), animated, await pixels(10,10).gif().toBuffer(),
      await pixels(8001,5000).png().toBuffer()]) await assert.rejects(prepareImage(file(bad)), /Choose/);
    const exact = await prepareImage(file(await pixels(8000,5000).jpeg().toBuffer()));
    assert.equal(exact.fields.imageWidth,2400);
    const padded = Buffer.alloc(maxUploadBytes + 1);
    rotated.copy(padded);
    await assert.rejects(prepareImage(file(padded)),new RegExp(uploadLimitLabel));
    assert.ok((await prepareImage(file(padded.subarray(0,maxUploadBytes)))).data.length);
  });

  globalThis.studioTestUser = user;
  const input = { title:"Moon & gold #1", category:"  Mixed   Media  ", saleStatus:"DISPLAY", publication:"DRAFT" };
  const original = file(await pixels(60,90).png().toBuffer());
  const saved = await saveArtwork(form({...input,image:original}));
  assert.ok(saved.id,saved.error);
  const id = saved.id;
  const row = () => prisma.artwork.findUniqueOrThrow({where:{id}});
  const version = async () => (await row()).updatedAt.toISOString();
  await t.test("studio pages expose distinct titles, keyboard skip targets and private indexing", async () => {
    const root = load("@/app/admin/layout.tsx").metadata;
    assert.equal(root.robots.index,false);
    const titles = new Set([root.title.default]);
    for (const path of ["page","artworks/page","artworks/batch/page","artworks/new/page","artworks/[id]/page","commissions/page"]) {
      const { metadata } = load("@/app/admin/(dashboard)/" + path + ".tsx");
      assert.ok(metadata.title);
      titles.add(metadata.title);
    }
    assert.equal(titles.size,7);
    const adminLayout = load("@/app/admin/(dashboard)/layout.tsx").default;
    const publicLayout = load("@/app/(client)/layout.tsx").default;
    for (const [layout, target] of [[adminLayout,"studio-content"],[publicLayout,"content"]]) {
      const markup = html(await layout({children:null}));
      assert.ok(markup.includes('href="#' + target + '"'));
      assert.ok(markup.includes('id="' + target + '" tabindex="-1"'));
    }
  });
  await t.test("an unconfirmed save keeps recovery in a separate tab and asks for verification before retry", () => {
    const recovery = html(React.createElement(load("@/components/admin/SaveRecovery").default));
    assert.match(recovery, /Keep this tab open/);
    assert.match(recovery, /sign in there if needed/);
    assert.match(recovery, /retry only if the change is missing/);
    assert.match(recovery, /unsaved edits and photo selections/);
    for (const href of ["/admin/login", "/admin/artworks"]) {
      const link = recovery.match(/<a [^>]*>/g).find(a => a.includes('href="' + href + '"'));
      assert.match(link, /target="_blank"/);
      assert.match(link, /rel="noopener"/);
    }
  });
  await t.test("recovery actions distinguish matching titles and never include private notes or file names", () => {
    const { RecoveryNotices } = load("@/components/admin/InterruptedWork");
    const copies = ["a","b","c"].map((id,i) => ({
      path:"/admin/artworks/"+id, kind:"editor", needsReview:false,
      data:{fields:form({ title:i===2 ? " " : "કમળ & <sky>",description:"Private story" })},
    }));
    copies.push({path:"/admin/artworks/batch",kind:"batch",needsReview:true,
      data:{queue:[{file:file("private")}] }});
    const view = html(React.createElement(RecoveryNotices,{copies,forget() {}}));
    assert.match(view,/4 unfinished items in this tab/);
    assert.match(view,/Check Paintings before retrying a save/);
    assert.doesNotMatch(view,/Private story|test.png|<sky>/);
    const controls = [...view.matchAll(/<(?:button|a) [^>]*aria-label="([^"]+)"/g)].map(m=>m[1]);
    assert.equal(controls.length,8);
    assert.equal(new Set(controls).size,8);
    assert.match(controls[0],/Return to painting .*કમળ &amp; &lt;sky&gt;.*1 of 4/);
    assert.match(controls[3],/Discard unfinished painting .*2 of 4/);
    assert.match(controls[4],/Untitled/);
    assert.equal(controls[6],"Return to queue");
    assert.match(controls[7],/Discard unfinished photo queue/);
  });
  await t.test("a second trip through history keeps an uncertain batch paused for review", t => {
    const { InterruptedWork } = load("@/components/admin/InterruptedWork");
    let unmount;
    t.mock.method(React,"useLayoutEffect",effect => {
      const cleanup = effect();
      if (cleanup) unmount = cleanup;
    });
    let copy = {path:"/admin/artworks/batch",kind:"batch",needsReview:true,
      data:{queue:[{file:file("first"),outcome:"pending",status:"Saving…",saving:true}]}};
    for (let visit=0;visit<2;visit++) {
      const value = { copies:[copy], forget() { copy=undefined; }, keep(next) { copy=next; } };
      const view=html(React.createElement(InterruptedWork.Provider,{value},React.createElement(admin("artworks/batch"))));
      assert.match(view,/Import paused/);
      assert.match(view,/Save unconfirmed/);
      assert.match(view,/Check paintings in a new tab/);
      assert.equal(copy,undefined);
      unmount();
      assert.equal(copy.needsReview,true);
      assert.equal(copy.data.queue[0].outcome,"failed");
    }
  });
  await t.test("recovered edits use the original version and an interrupted queue stays paused", async () => {
    // Supply the in-memory layout context for a fresh render of each route.
    const { InterruptedWork } = load("@/components/admin/InterruptedWork");
    const withCopy = (component,copy) =>
      html(React.createElement(InterruptedWork.Provider,{value:{copies:[copy]}},component));
    const editor = await admin("artworks/[id]")({params:{id}, searchParams:{}});
    const earlier = "2026-01-01T00:00:00.000Z";
    const fields = form({title:"Restored અભ્યાસ",medium:"Ink and gold",year:"2024",
      description:"Temporary story",publication:"DRAFT",saleStatus:"SOLD",version:earlier});
    const result = withCopy(editor,{path:"/admin/artworks/"+id,kind:"editor",needsReview:true,
      data:{fields,detailsOpen:true,fileError:""}});
    for (const text of ["Restored અભ્યાસ","Ink and gold","Temporary story","2024","Save unconfirmed",
      'name="version" value="'+earlier+'"',"Save private draft","Unsaved changes restored"]) assert.ok(result.includes(text),text);
    assert.equal((await saveArtwork(form({...input,id,version:earlier}))).error.includes("another window"),true);
    assert.equal((await prisma.artwork.findUniqueOrThrow({where:{id}})).title,input.title);

    const queue = [
      {file:file("first"),outcome:"saved",status:"Draft saved",id},
      {file:file("second"),outcome:"pending",status:"Saving…",saving:true},
      {file:file("last"),outcome:"pending",status:"Ready"},
    ];
    const batch = withCopy(React.createElement(admin("artworks/batch")),
      {path:"/admin/artworks/batch",kind:"batch",needsReview:true,data:{queue}});
    for (const text of ["1 draft saved","1 waiting","1 needs attention","Save unconfirmed",
      "Open draft","Retry remaining images","Import paused"]) assert.ok(batch.includes(text),text);
    assert.doesNotMatch(batch,/Importing…|Saving…/);
    assert.equal(queue[1].status,"Saving…");
  });
  await t.test("the server-rendered editor cannot publish or select files before hydration", async () => {
    const { uploadLimitLabel } = load("@/lib/studio/rules");
    const picker = /<input(?=[^>]*type="file")[^>]*disabled/;
    const batch = html(React.createElement(admin("artworks/batch")));
    assert.match(batch, picker);
    assert.ok(batch.includes("up to " + uploadLimitLabel));
    assert.match(batch, /Refreshing or leaving the studio can discard unsaved photos/);
    for (const page of ["artworks/new", "artworks/[id]"]) {
      const markup = html(await admin(page)({params:{id},searchParams:{}}));
      assert.match(markup, picker);
      assert.ok(markup.includes("up to " + uploadLimitLabel));
      assert.match(markup, /<fieldset[^>]*disabled/);
      assert.match(markup, /Who can see this painting\?/);
      assert.match(markup, /More details \(optional\)/);
      assert.match(markup, /type="radio"[^>]*name="publication"|name="publication"[^>]*type="radio"/);
      if (page === "artworks/new") {
        assert.match(markup, /Save private draft/);
        assert.match(markup, /<details class="studio-details">/);
        assert.doesNotMatch(markup, /value="ARCHIVED"/);
      }
    }
  });
  await t.test("metadata-only edits omit the empty file control but reject a chosen empty file", async () => {
    const { setSelectedImage } = load("@/lib/studio/rules");
    const before = await row();
    const edit = form({...input,id,version:await version(),medium:"Acrylic",image:new File([],"blob")});
    setSelectedImage(edit, new File([], "empty.jpg"));
    assert.match((await saveArtwork(edit)).error, /empty/);
    assert.deepEqual(await row(),before);
    setSelectedImage(edit, undefined);
    assert.equal(edit.has("image"),false);
    assert.equal((await saveArtwork(edit)).id,id);
    const saved = await row();
    assert.equal(saved.medium,"Acrylic");
    assert.equal(saved.imageUrl,before.imageUrl);
    assert.equal(saved.imageHash,before.imageHash);
    assert.equal(files.size,2);
  });
  await t.test("failed replacements preserve both objects, category and row, then retry", async () => {
    const before = await row();
    assert.equal(before.category,"Mixed Media");
    const beforeFiles = [...files.keys()];
    const edit = { ...input,id,category:"mixed MEDIA",version:await version(),image:file(await pixels(90,60).webp().toBuffer()) };
    state.failThumbnail = true;
    assert.match((await saveArtwork(form(edit))).error,/upload failed/);
    state.failThumbnail = false;
    assert.deepEqual(await row(),before);
    assert.deepEqual([...files.keys()],beforeFiles);
    await state.db.exec(`ALTER TABLE "Artwork" ADD CONSTRAINT "reject_replacement" CHECK (title <> 'blocked')`);
    assert.ok((await saveArtwork(form({...edit,title:"blocked"}))).error);
    assert.deepEqual(await row(),before);
    assert.deepEqual([...files.keys()],beforeFiles);
    assert.equal((await saveArtwork(form({...edit,publication:"PUBLISHED"}))).id,id);
    assert.equal((await row()).category,"Mixed Media");
    assert.equal(files.size,4);
    assert.match((await saveArtwork(form(edit))).error,/another window/);
    assert.equal((await media(id)).status,200);
    assert.match((await media(id,"?thumb=1")).headers.get("Cache-Control"),/private, no-store/);
  });

  await t.test("one published work, expired reference, private derivatives, metadata and no sample leaks", async () => {
    await prisma.artwork.update({where:{id:"prior"},data:{publication:"PUBLISHED"}});
    await prisma.artwork.create({data:{title:"Unsupported URL",imageUrl:"https://elsewhere.invalid/x",publication:"PUBLISHED",description:""}});
    assert.equal((await gallery("","",1)).total,1);
    assert.equal((await gallery("& gold","mixed media",99)).works[0].id,id);
    assert.equal((await gallery("","gone",1)).category,"");
    assert.equal((await gallery("_","",1)).total,0);
    assert.equal(await findPublished("prior"),null);
    assert.equal((await media("prior")).status,404);
    assert.equal((await sitemap()).length,4);
    assert.equal((await metadata({params:{id}})).openGraph.images[0].url.href,"https://studio.example.test/media/"+id);
    assert.match(html(await enquiry(args({artwork:id}))),/Moon &amp; gold/);
    assert.equal((html(await home(args({}))).match(/Enlarge Moon/g) ?? []).length,1);
    const draft = form({name:"A",email:"stale@example.test",artwork:id,details:"Keep this idea"});
    const change = { id, publication:"DRAFT",version:await version() };
    assert.equal(await changeVisibility(form(change)),"");
    globalThis.studioTestUser = null;
    assert.equal((await submitCommission(draft)).expired,true);
    assert.equal(await prisma.commission.count(),0);
    const unavailable = html(await enquiry(args({artwork:id})));
    assert.match(unavailable,/Continue without/);
    assert.doesNotMatch(unavailable,/Moon|Unsupported URL/);
    assert.equal((await sitemap()).length,3);
    assert.equal((await metadata({params:{id}})).title,"Painting unavailable");
    for (const variant of ["","?thumb=1"]) assert.equal((await media(id,variant)).status,404);
    await assert.rejects(changeVisibility(form(change)),/login/);
    assert.match((await saveArtwork(form({...input,id,version:await version()}))).error,/verify studio access/);
    draft.delete("artwork");
    assert.ok((await submitCommission(draft)).success);
    assert.equal((await prisma.commission.findFirstOrThrow()).details,"Keep this idea");
    globalThis.studioTestUser = user;
    assert.equal((await media(id)).status,200);
  });

  await t.test("concurrent submissions respect duplicate and rolling limit rules", async () => {
    const email = "parallel@example.test";
    const send = details => submitCommission(form({name:"Visitor",email,details}));
    const results = await Promise.all(Array.from({length:4},()=>send("one")));
    assert.ok(results.every(r=>r.success),JSON.stringify(results));
    assert.equal(await prisma.commission.count({where:{email}}),1);
    const next = await Promise.all(["two","three","four"].map(send));
    assert.equal(next.filter(r=>r.success).length,2);
    assert.equal(next.filter(r=>r.error?.includes("15 minutes")).length,1);
    assert.equal(await prisma.commission.count({where:{email}}),3);
    assert.ok((await send("one")).success);
    await prisma.commission.updateMany({where:{email},data:{createdAt:new Date(Date.now()-16*60000)}});
    assert.ok((await send("after expiry")).success);
  });

  await t.test("only retry confirmed conflicts, reconcile an interrupted response without duplication", async () => {
    const transaction = prisma.$transaction;
    const email = "interrupted@example.test";
    const send = details => submitCommission(form({name:"Visitor",email,details}));
    let attempts = 0;
    try {
      prisma.$transaction = async (...args) => {
        if (++attempts < 3) throw Object.assign(new Error("Conflict"),{code:"P2034"});
        return transaction.apply(prisma,args);
      };
      assert.ok((await send("A study of leaves")).success);
      assert.equal(attempts,3);
      attempts = 0;
      prisma.$transaction = async (...args) => {
        attempts++;
        await transaction.apply(prisma,args);
        throw new Error("Response lost");
      };
      assert.match((await send("A second idea")).error,/confirm/);
      assert.equal(attempts,1);
    } finally { prisma.$transaction = transaction; }
    assert.ok((await send("A second idea")).success);
    assert.equal(await prisma.commission.count({where:{email}}),2);
  });

  await t.test("failed cleanup keeps the known-good pair and reports the issue without a private key", async () => {
    const saved = await row();
    const old = new Map(files);
    const error = console.error;
    const log = [];
    try {
      console.error = (...args) => log.push(args);
      state.failCleanup = state.failThumbnail = true;
      const result = await saveArtwork(form({...input,id,version:await version(),image:file(await pixels(55,60).png().toBuffer())}));
      assert.match(result.error,/upload failed/);
    } finally {
      state.failCleanup = state.failThumbnail = false;
      console.error = error;
    }
    assert.deepEqual(await row(),saved);
    for (const [name,bytes] of old) assert.deepEqual(files.get(name),bytes);
    const extra = [...files.keys()].filter(name=>!old.has(name));
    assert.equal(extra.length,1);
    assert.ok(log.some(([message])=>message.includes("incomplete upload")));
    assert.ok(!JSON.stringify(log).includes(extra[0].split("/")[0]));
    assert.equal((await media(id)).status,200);
  });

  await t.test("the editor, anonymous site and inbox agree through the entire temporary lifecycle", async () => {
    const { changeInquiry } = load("@/app/admin/(dashboard)/commissions/actions");
    const data = {...input, title:"A & B #2", category:"Test works", saleStatus:"AVAILABLE"};
    const created = await saveArtwork(form({...data,image:file(await pixels(130,75).png().toBuffer())}));
    assert.ok(created.id);
    const id = created.id;
    const fresh = () => prisma.artwork.findUniqueOrThrow({where:{id}});
    const edit = async fields => form({...data,id,version:(await fresh()).updatedAt.toISOString(),...fields});
    const listing = async () => html(await admin("artworks")(args({q:data.title})));
    const overview = load("@/app/admin/(dashboard)/page.tsx").default;
    assert.doesNotMatch(await listing(),/View on site/);
    const savedOutside = html(await admin("artworks")(args({q:"no matches",saved:id})));
    assert.match(savedOutside,/Saved: A &amp; B #2/);
    assert.match(savedOutside,/Private draft. Visitors cannot see it/);
    assert.match(savedOutside,/Open draft/);
    const dashboard = html(await overview());
    for (const action of ["Add a painting", "Manage paintings", "Read enquiries"]) assert.ok(dashboard.includes(action));
    assert.equal((await saveArtwork(await edit({saleStatus:"SOLD"}))).id,id);
    assert.equal((await fresh()).publication,"DRAFT");
    assert.equal((await saveArtwork(await edit({publication:"PUBLISHED"}))).id,id);
    assert.match(await listing(),/View on site/);
    assert.match(html(await overview()),/Visible in gallery<\/span><strong>1<\/strong>/);
    globalThis.studioTestUser = null;
    assert.equal((await findPublished(id)).title,data.title);
    const publicPage = html(await enquiry(args({artwork:id})));
    assert.match(publicPage,/A%20%26%20B%20%232/);
    assert.doesNotMatch(publicPage,/localhost|127\.0\.0\.1/);
    const email = "lifecycle@example.test";
    const draft = form({name:"Fixture",email,details:"A small landscape",artwork:id});
    assert.ok((await submitCommission(draft)).success);
    assert.ok((await submitCommission(draft)).success);
    const requests = await prisma.commission.findMany({where:{email}});
    assert.equal(requests.length,1);
    const request = requests[0];
    assert.ok(request.details.includes(data.title));
    const status = form({id:request.id,version:request.updatedAt.toISOString(),status:"ACCEPTED"});
    await assert.rejects(changeInquiry("",status),/login/);
    globalThis.studioTestUser = user;
    const inbox = html(await admin("commissions")(args({state:"PENDING"})));
    assert.match(inbox,/mailto:lifecycle@example.test/);
    assert.match(inbox,/A small landscape/);
    assert.match(inbox,/IST/);
    assert.match(inbox,/<button[^>]*disabled[^>]*>Save status<\/button>/);
    assert.equal(await changeInquiry("",status),"Saved");
    assert.match(await changeInquiry("",status),/changed/);
    const accepted = html(await admin("commissions")(args({state:"ACCEPTED"})));
    assert.match(accepted,/<option value="ACCEPTED" selected="">Accepted<\/option>/);
    assert.doesNotMatch(html(await admin("commissions")(args({state:"PENDING"}))),/A small landscape/);
    assert.equal((await saveArtwork(await edit({publication:"PUBLISHED",saleStatus:"SOLD"}))).id,id);
    assert.equal((await findPublished(id)).saleStatus,"SOLD");
    const changed = await edit({publication:"PUBLISHED",saleStatus:"SOLD",image:file(await pixels(75,75).png().toBuffer())});
    assert.equal((await saveArtwork(changed)).id,id);
    const key = (await fresh()).imageUrl + "/thumb.webp";
    const thumb = files.get(key);
    assert.ok(thumb);
    files.delete(key);
    assert.equal((await media(id,"?thumb=1")).status,404);
    files.set(key,thumb);
    assert.equal((await media(id,"?thumb=1")).status,200);
    for (const publication of ["DRAFT","ARCHIVED","DRAFT"]) {
      assert.equal(await changeVisibility(await edit({publication})),"");
      assert.equal((await fresh()).publication,publication);
      assert.doesNotMatch(await listing(),/View on site/);
      globalThis.studioTestUser = null;
      assert.equal(await findPublished(id),null);
      assert.equal((await media(id)).status,404);
      globalThis.studioTestUser = user;
    }
  });

  await t.test("stable pages, retained filters, last-page removal, bounded studio lists and IST inbox", async () => {
    const time = new Date("2026-01-01T00:00:00Z");
    const records = Array.from({length:25},(_,i)=>({
      title:"Set " + String(i).padStart(2,"0"), id:"set-"+String(i).padStart(2,"0"),
      imageUrl:randomUUID(), description:"", category:"Collection", publication:"PUBLISHED",
      createdAt:time, updatedAt:time, saleStatus:"SOLD",
    }));
    await prisma.artwork.createMany({data:records});
    await prisma.commission.createMany({data:records.map(({id,title})=>({
      id,name:title,email:"case@example.test",details:title,status:"DECLINED",createdAt:time,updatedAt:time,
    }))});
    const listed = [];
    for (const page of ["1","2","3"]) {
      const data = await gallery("Set","Collection",+page);
      listed.push(...data.works.map(w=>w.id));
      const view = await viewerPage("Set", "Collection", +page);
      assert.equal(view.total,25);
      assert.deepEqual(view.works.map(w=>w.id),data.works.map(w=>w.id));
      assert.deepEqual(Object.keys(view.works[0]).sort(),["altText","id","title","updatedAt"]);
      const catalogue = html(await admin("artworks")(args({page,state:"PUBLISHED",q:"Set",sale:"SOLD"})));
      const inbox = html(await admin("commissions")(args({page,state:"DECLINED"})));
      assert.equal(catalogue.match(/catalogue-row/g)?.length,data.works.length);
      assert.equal(inbox.match(/<article/g)?.length,data.works.length);
      assert.match(inbox,/IST/);
    assert.match(inbox,/<button[^>]*disabled[^>]*>Save status<\/button>/);
      assert.match(inbox,/mailto:case@example.test/);
      assert.match(catalogue,/q=Set&amp;state=PUBLISHED&amp;sale=SOLD/);
      assert.match(inbox,/state=DECLINED/);
    }
    assert.equal(await viewerPage("Set","Collection",4),null);
    assert.equal(await viewerPage("Set","Removed",1),null);
    assert.deepEqual(listed,records.map(r=>r.id).reverse());
    await prisma.artwork.update({where:{id:"set-00"},data:{publication:"DRAFT"}});
    const last = html(await admin("artworks")(args({page:"3",state:"PUBLISHED",q:"Set",sale:"SOLD"})));
    assert.match(last,/Page 2 of 2/);
    await prisma.commission.update({where:{id:"set-00"},data:{status:"ACCEPTED"}});
    const lastInbox = html(await admin("commissions")(args({page:"3",state:"DECLINED"})));
    assert.match(lastInbox,/Page 2 of 2/);
    assert.equal(lastInbox.match(/<article/g)?.length,12);
    assert.match(html(await admin("artworks")(args({q:"no matches"}))),/No matching paintings/);
    assert.equal((await gallery("Set","Collection",999)).current,2);
  });
});
