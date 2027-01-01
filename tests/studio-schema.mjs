// Synthetic PostgreSQL only. No connection string or configured client.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path,import.meta.url),"utf8");
const check = await read("../prisma/studio-schema.sql");
export const previous = await read("./fixtures/previous-studio.sql");
export const july = "20260711082304_gallery_shop_init";
export const december = "20261225000100_studio_catalogue";
export const migration = name => read("../prisma/migrations/"+name+"/migration.sql");

export const ledger = `
CREATE TABLE public._prisma_migrations (
  id varchar(36) PRIMARY KEY,
  checksum varchar(64) NOT NULL,
  finished_at timestamptz,
  migration_name varchar(255) NOT NULL,
  logs text,
  rolled_back_at timestamptz,
  started_at timestamptz NOT NULL DEFAULT now(),
  applied_steps_count integer NOT NULL DEFAULT 0
);`;

// For fixture setup only. Use checksums of the actual migration bytes.
export async function entry(name) {
  assert.ok(name === july || name === december || name === "20270102000100_artwork_offers");
  const checksum = createHash("sha256").update(await migration(name)).digest("hex");
  return `INSERT INTO public._prisma_migrations
    (id,checksum,finished_at,migration_name,applied_steps_count,logs)
    VALUES ('fixture-${name.slice(0,14)}','${checksum}',now(),'${name}',1,'fixture internal notes');`;
}

export async function inspectLayout(db) {
  try {
    const rows = (await db.exec(check)).flatMap(result => result.rows);
    assert.equal(rows.length,1);
    assert.deepEqual(Object.keys(rows[0]).sort(),["catalogue","fingerprint","initial","layout","recorded"]);
    assert.match(rows[0].fingerprint,/^[a-f0-9]{64}$/);
    assert.ok(["PRE_CATALOGUE","CURRENT_MODEL","STOP"].includes(rows[0].layout));
    return rows[0];
  } catch (error) {
    await db.exec("ROLLBACK");
    throw error;
  }
}
