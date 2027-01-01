import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketHandler, PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { Pool } from "pg";
import { EventEmitter } from "node:events";
import { Duplex } from "node:stream";
import { readFile } from "node:fs/promises";

// The pg driver uses the real PostgreSQL wire protocol over memory streams.
// No local listener or configured Supabase database is involved.
function memoryStream(queue) {
  const server = new EventEmitter();
  const client = new Duplex({
    read() {},
    write(data, encoding, done) {
      server.emit("data", Buffer.from(data));
      done();
    },
    final(done) {
      server.emit("close");
      this.push(null);
      done();
    },
  });
  server.writable = true;
  server.write = (chunk, done) => { client.push(chunk); done(); };
  client.ref = client.unref = server.setNoDelay = client.setNoDelay = client.setKeepAlive = () => {};
  client.connect = () => {
    const handler = new PGLiteSocketHandler({ queryQueue: queue });
    handler.attach(server).then(() => client.emit("connect"));
  };
  return client;
}

export const migration = await readFile("prisma/migrations/20261225000100_studio_catalogue/migration.sql", "utf8");

export async function openTestDatabase() {
  const db = await PGlite.create();
  await db.exec(await readFile("prisma/migrations/20260711082304_gallery_shop_init/migration.sql", "utf8"));
  await db.exec(`INSERT INTO "Artwork" (id,title,description,"imageUrl","updatedAt")
    VALUES ('prior','Existing work','Retain this text','https://images.unsplash.com/example',now())`);
  await db.exec(migration);
  await db.exec(await readFile("prisma/migrations/20270102000100_artwork_offers/migration.sql","utf8"));
  return attachTestDatabase(db);
}

// Also exercise the real Prisma adapter against a restored in-memory database.
export function attachTestDatabase(db) {
  const queue = new PGLiteSocketServer({ db }).queryQueue;
  const pool = new Pool({
    max: 1, user: "postgres", database: "postgres", ssl: false,
    connectionTimeoutMillis: 5000, stream: () => memoryStream(queue),
  });
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });
  return { prisma, db, async close() {
    await prisma.$disconnect();
    await pool.end();
    await db.close();
  } };
}
