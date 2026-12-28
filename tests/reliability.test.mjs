import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server.js";
import sharp from "sharp";
import { studioHarness } from "./harness.mjs";

function form(fields) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}
async function photo(color) {
  const bytes = await sharp({ create: { width: 35, height: 20, channels: 3, background: color } }).png().toBuffer();
  return new File([bytes], "test.png", { type: "image/png" });
}

test("release interruptions with isolated database, auth and media", async t => {
  const { state, load, files, user, close } = await studioHarness();
  t.after(close);
  const { prisma } = state;
  const { saveArtwork, changeVisibility } = load("@/app/admin/(dashboard)/artworks/actions");
  const { gallery, findPublished } = load("@/app/actions/gallery");
  const { GET } = load("@/app/media/[id]/route");
  const { login } = load("@/app/admin/session");
  const fields = { title: "First", publication: "DRAFT", saleStatus: "SOLD" };
  const image = await photo("blue");
  const request = path => new Request("https://test.invalid" + path);
  globalThis.studioTestUser = user;
  const { id } = await saveArtwork(form({ ...fields, image }));
  assert.ok(id);
  process.env.STUDIO_FEATURED_ARTWORK_ID = id;
  const saved = () => prisma.artwork.findUniqueOrThrow({ where: { id } });
  const edit = async data => form({ ...fields, id, version: (await saved()).updatedAt.toISOString(), ...data });
  const media = suffix => GET(request("/media/" + id + suffix), { params: { id } });
  const pair = async status => {
    for (const suffix of ["", "?thumb=1"]) {
      const result = await media(suffix);
      assert.equal(result.status, status);
      assert.equal(result.headers.get("cache-control"), "private, no-store");
      if (status === 200) {
        const file = (await saved()).imageUrl + (suffix ? "/thumb.webp" : "/view.webp");
        assert.deepEqual(Buffer.from(await result.arrayBuffer()), files.get(file));
      }
    }
  };

  await t.test("expired editor POST is denied without a redirect, page requests still go to login", async () => {
    const proxy = load("@/proxy").default;
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-only";
    for (const path of ["new", "batch", id]) {
      const url = "https://studio.example.test/admin/artworks/" + path;
      const post = await proxy(new NextRequest(url, { method: "POST", headers: { "next-action": "test" } }));
      assert.equal(post.status, 401);
      assert.equal(post.headers.get("location"), null);
      const page = await proxy(new NextRequest(url));
      assert.equal(page.status, 303);
      assert.ok(page.headers.get("location").endsWith("/admin/login"));
    }
  });

  await t.test("authentication failure and expiry mid-upload preserve the record and earlier pair", async () => {
    const original = await saved();
    const oldFiles = new Map(files);
    const change = await edit({ title: "Edited", image: await photo("red") });
    try {
      globalThis.studioAuthOffline = true;
      assert.match(await login("", form({ email: user.email, password: "fixture" })), /connect/);
      assert.ok((await saveArtwork(change)).recover);
      await pair(503);
    } finally { delete globalThis.studioAuthOffline; }
    globalThis.studioTestUser = null;
    assert.ok((await saveArtwork(change)).recover);
    assert.ok((await saveArtwork(form({ image }), true)).recover);
    assert.equal(change.get("title"), "Edited");
    await pair(404);
    globalThis.studioTestUser = user;
    const fetch = globalThis.fetch;
    try {
      globalThis.fetch = async (...args) => {
        const response = await fetch(...args);
        if (String(args[0]).endsWith("/thumb.webp")) globalThis.studioTestUser = null;
        return response;
      };
      assert.ok((await saveArtwork(change)).recover);
    } finally { globalThis.fetch = fetch; }
    assert.deepEqual(await saved(), original);
    assert.deepEqual(files, oldFiles);
    await assert.rejects(login("", form({ email: user.email, password: "fixture" })), /Redirect \/admin$/);
    assert.equal((await saveArtwork(await edit({ title: "Newer" }))).id, id);
    assert.match((await saveArtwork(change)).error, /another window/);
    assert.equal((await saved()).title, "Newer");
    assert.deepEqual(files, oldFiles);
  });

  await t.test("database outage never reports an empty collection or an accepted save", async () => {
    const previous = await saved();
    const change = await edit({ title: "Offline" });
    const query = prisma.$queryRaw;
    const read = prisma.artwork.findUnique;
    const offline = async () => { throw new Error("Database offline"); };
    try {
      prisma.$queryRaw = offline;
      prisma.artwork.findUnique = offline;
      await assert.rejects(gallery("", "", 1), /offline/);
      assert.equal((await media("")).status, 503);
      assert.ok((await saveArtwork(change)).recover);
    } finally {
      prisma.$queryRaw = query;
      prisma.artwork.findUnique = read;
    }
    assert.deepEqual(await saved(), previous);
    assert.equal((await saveArtwork(change)).id, id);
    assert.equal((await saved()).title, "Offline");
  });

  await t.test("lost publish, replacement and hide responses are reconciled before any retry", async () => {
    const loseResponse = async (method, save) => {
      const apply = prisma.artwork[method];
      try {
        prisma.artwork[method] = async (...args) => {
          await apply.apply(prisma.artwork, args);
          throw new Error("Acknowledgement lost");
        };
        return await save();
      } finally { prisma.artwork[method] = apply; }
    };
    const publish = await edit({ publication: "PUBLISHED" });
    assert.ok((await loseResponse("update", () => saveArtwork(publish))).recover);
    globalThis.studioTestUser = null;
    assert.equal((await findPublished(id)).id, id);
    await pair(200);
    globalThis.studioTestUser = user;
    assert.match((await saveArtwork(publish)).error, /another window/);
    const previous = new Map(files);
    const replacement = await edit({ image: await photo("green"), publication: "PUBLISHED" });
    assert.ok((await loseResponse("update", () => saveArtwork(replacement))).recover);
    assert.equal(files.size, 4);
    for (const [path, bytes] of previous) assert.deepEqual(files.get(path), bytes);
    globalThis.studioTestUser = null;
    assert.equal((await gallery("", "", 1)).works[0].id, id);
    await pair(200);
    const fetch = globalThis.fetch;
    let bounded = false;
    try {
      globalThis.fetch = async (url, init) => {
        bounded = init.signal instanceof AbortSignal;
        throw new DOMException("Timeout", "TimeoutError");
      };
      assert.equal((await media("?thumb=1")).status, 503);
      assert.ok(bounded);
    } finally { globalThis.fetch = fetch; }
    await pair(200);
    globalThis.studioTestUser = user;
    assert.match((await saveArtwork(replacement)).error, /another window/);
    const hide = await edit({ publication: "DRAFT" });
    assert.match(await loseResponse("updateMany", () => changeVisibility(hide)), /refresh/i);
    globalThis.studioTestUser = null;
    assert.equal(await findPublished(id), null);
    await pair(404);
    globalThis.studioTestUser = user;
    assert.match(await changeVisibility(hide), /another window/);
    await pair(200);
  });
});
