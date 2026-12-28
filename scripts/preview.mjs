// Local-only fixtures. No app authorization bypass and no external service calls.
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { spawn, execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { randomUUID, randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createJiti } from "jiti";
const load = createJiti(import.meta.url);
const { prepareImage } = load("../lib/studio/images.ts");
const { openingHash, byPreviewOrder } = load("../lib/studio/selection.ts");
import { inspectCollection } from "./intake.mjs";

const host = "127.0.0.1";
// Override only for a separate disposable workspace with its own Next build output.
const port = process.env.STUDIO_PREVIEW_PORT || "3187";
if (!/^\d{4,5}$/.test(port) || +port < 1024 || +port > 65535) {
  throw new Error("Choose a local preview port from 1024 to 65535.");
}
const production = process.argv.includes("--production");
const admin = "studio@example.test";
const password = randomBytes(10).toString("hex");
const secret = randomUUID();
const db = await PGlite.create();
const files = new Map();
const sessions = new Map();
const schema = execFileSync("node_modules/.bin/prisma", [
  "migrate", "diff", "--from-empty", "--to-schema", "prisma/schema.prisma", "--script",
], { encoding: "utf8", env: { ...process.env, DIRECT_URL: "postgresql://127.0.0.1:1/unused" } });
await db.exec(schema);

const captions = JSON.parse(await readFile("lib/studio/intake.json", "utf8"));
let works = [];
try { works = await inspectCollection(); } catch (error) {
  if (error.code !== "ENOENT") throw error;
  console.log("Source folder missing. Starting with an empty test catalogue.");
}
works.sort(byPreviewOrder);
let openingId = "";
const today = Date.now();
for (const [i, work] of works.entries()) {
  const detail = captions[work.hash];
  if (!detail) continue;
  const bytes = await readFile("mom's artworks/" + work.file);
  const { fields, thumbnail, data } = await prepareImage(new File([bytes], work.file));
  const key = fields.imageUrl;
  const id = randomUUID();
  if (work.hash === openingHash) openingId = id;
  files.set(key + "/thumb.webp", thumbnail);
  files.set(key + "/view.webp", data);
  await db.query(`INSERT INTO "Artwork"
    (id,title,description,"imageUrl",category,"saleStatus","publication","imageHash","imageWidth","imageHeight","altText","createdAt","updatedAt","isAvailable")
    VALUES ($1,$2,'',$3,$4,$5,'PUBLISHED',$6,$7,$8,$9,$10,$10,false)`,
    [id,detail.title,key,detail.category,detail.saleStatus,work.hash,fields.imageWidth,fields.imageHeight,detail.altText,new Date(today-i*1000).toISOString()]);
}
const pg = new PGLiteSocketServer({ db, host, port: 0, maxConnections: 15 });
try {
  await Promise.race([
    pg.start(),
    new Promise((_, reject) => pg.addEventListener("error", event => reject(event.detail), { once: true })),
  ]);
} catch (error) {
  await db.close();
  console.error("Preview cannot open a local port. Run npm run review for offline layout proofs.", error.code);
  process.exit(1);
}
const database = "postgresql://postgres:postgres@" + pg.getServerConn() + "/postgres";
const api = createServer(async (req, res) => {
  const path = new URL(req.url, "http://localhost").pathname;
  const bearer = req.headers.authorization?.slice(7);
  const reply = (obj, status = 200) => {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(JSON.stringify(obj));
  };
  try {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = Buffer.concat(chunks);
    if (path === "/auth/v1/token") {
      const input = JSON.parse(body);
      if (input.password !== password || ![admin,"visitor@example.test"].includes(input.email)) {
        return reply({ message: "Invalid test login" },400);
      }
      const user = { id: randomUUID(), email: input.email, email_confirmed_at: new Date().toISOString(),
        app_metadata: {}, user_metadata: {}, aud: "authenticated", role: "authenticated" };
      const exp = Math.floor(Date.now()/1000)+3600;
      const token = ["{}",JSON.stringify({sub:user.id,exp}),randomUUID()].map(part => Buffer.from(part).toString("base64url")).join(".");
      sessions.set(token, user);
      return reply({access_token:token,token_type:"bearer",expires_in:3600,expires_at:exp,refresh_token:randomUUID(),user});
    }
    if (path === "/auth/v1/user" && sessions.has(bearer)) return reply(sessions.get(bearer));
    if (path === "/auth/v1/logout") { sessions.delete(bearer); return reply({}); }
    const prefix = "/storage/v1/object/studio-artworks";
    if (bearer === secret && path.startsWith(prefix)) {
      const key = path.slice(prefix.length+1);
      if (req.method === "POST") {
        if (files.has(key)) return reply({message:"Exists"},409);
        files.set(key, body);
        return reply({Key:key,Id:randomUUID()});
      }
      if (req.method === "DELETE") {
        for (const name of JSON.parse(body).prefixes) files.delete(name);
        return reply([]);
      }
      if (files.has(key)) {
        res.writeHead(200, {"content-type":"image/webp"});
        return res.end(files.get(key));
      }
    }
    reply({message:"Not available in the isolated studio"},404);
  } catch { reply({message:"Invalid request"},400); }
});
await new Promise(resolve => api.listen(0,host,resolve));
const env = {
  ...process.env, DATABASE_URL:database, DIRECT_URL:database,
  NEXT_PUBLIC_SUPABASE_URL:"http://" + host + ":" + api.address().port,
  NEXT_PUBLIC_SUPABASE_ANON_KEY:"local-preview", SUPABASE_SERVICE_ROLE_KEY:secret,
  STUDIO_FEATURED_ARTWORK_ID:openingId, ADMIN_EMAIL:admin, STUDIO_URL:"", NEXT_TELEMETRY_DISABLED:"1",
};
async function closeFixtures() {
  api.close();
  await pg.stop();
  await db.close();
}
if (production) {
  // The same disposable credentials must be used at build time and at runtime.
  // Run from a separate workspace when a different preview is already active.
  const build = spawn("npm", ["run", "build"], { env, stdio: "inherit" });
  for (const signal of ["SIGTERM", "SIGINT"]) process.once(signal, () => build.kill(signal));
  const code = await new Promise(resolve => {
    build.once("exit", resolve);
    build.once("error", () => resolve(1));
  });
  if (code !== 0) {
    await closeFixtures();
    process.exit(code || 1);
  }
}
console.log("Disposable studio preview • all changes disappear at shutdown.");
console.log("Local test sign-in",admin,password);
const nextArgs = production ? ["start"] : ["dev", "--webpack"];
const next = spawn("node_modules/.bin/next",[...nextArgs,"--hostname",host,"--port",port],{env,stdio:"inherit"});
for (const signal of ["SIGTERM","SIGINT"]) process.once(signal, () => next.kill(signal));
next.once("exit", async code => {
  await closeFixtures();
  process.exitCode = code ?? 0;
});
