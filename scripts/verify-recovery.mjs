// Offline verification only. Never open a database, load .env or execute a dump.
// Supply a separately retained checksum of the original, trusted manifest.
import { createHash } from "node:crypto";
import { constants } from "node:fs";
import { lstat, open, readdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const hash = value => createHash("sha256").update(value).digest("hex");
const validDigest = value => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
const label = value => typeof value === "string" && value.trim().length > 0;

function check(ok, message) {
  if (!ok) throw new Error(message);
}

function privateEntry(stat) {
  // Basic Unix checks only. The operator must verify encryption, ACLs and sync.
  check(stat.uid === process.getuid() && !(stat.mode & 0o077), "Owner-only access required");
}

async function directory(path) {
  const stat = await lstat(path);
  check(stat.isDirectory(), "Expected a real directory");
  privateEntry(stat);
  return readdir(path);
}

async function readPrivate(path, consume) {
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = await file.stat();
    check(stat.isFile() && stat.nlink === 1, "Expected an independent regular file");
    privateEntry(stat);
    return await consume(file, stat.size);
  } finally {
    await file.close();
  }
}

async function verifyFile(path, expected) {
  await readPrivate(path, async (file, size) => {
    check(expected?.bytes === size && validDigest(expected.sha256), "Invalid size or checksum");
    const digest = createHash("sha256");
    let bytes = 0;
    for await (const chunk of file.createReadStream({ autoClose:false })) {
      bytes += chunk.length;
      digest.update(chunk);
    }
    check(bytes === size && digest.digest("hex") === expected.sha256, "File integrity check failed");
  });
}

export async function verifyRecovery(folder, trustedDigest) {
  const root = resolve(folder);
  const contents = await directory(root);
  check(contents.length === 3, "Incomplete or unexpected backup contents");
  const manifest = await readPrivate(join(root, "snapshot.json"), async (file, size) => {
    check(size > 0 && size <= 16 * 1024 * 1024, "Invalid manifest size");
    const bytes = await file.readFile();
    check(validDigest(trustedDigest) && hash(bytes) === trustedDigest, "Manifest integrity check failed");
    return JSON.parse(bytes.toString("utf8"));
  });
  const { backupId, revision, cutoff, database, objects } = manifest;
  check(manifest.format === 1 && label(backupId) && label(revision) && label(cutoff) &&
    Number.isFinite(Date.parse(cutoff)) && new Date(cutoff).toISOString() === cutoff &&
    database?.bytes > 0 && Array.isArray(objects) && objects.length > 0, "Incomplete studio manifest");

  await verifyFile(join(root, "database.dump"), database);
  const dir = join(root, "objects");
  const names = new Set(await directory(dir));
  check(names.size === objects.length, "Object count mismatch");
  const identities = new Set();
  let bytes = 0;
  for (const [index, object] of objects.entries()) {
    const { bucket, key, version } = object;
    check(label(bucket) && label(key) && (version === null || label(version)), "Missing object identity");
    const identity = JSON.stringify([bucket, key, version]);
    check(!identities.has(identity), "Duplicate object identity");
    identities.add(identity);
    // Never use remote keys as paths. Keys may differ only by case or Unicode.
    const name = index + ".bin";
    check(names.has(name), "Missing expected object");
    await verifyFile(join(dir, name), object);
    bytes += object.bytes;
  }
  return { databaseBytes:database.bytes, objects:objects.length, objectBytes:bytes };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    check(process.argv.length === 4, "Expected a backup directory and checksum");
    const totals = await verifyRecovery(process.argv[2], process.argv[3]);
    console.log("Backup bytes verified. Database restore still required.", totals);
  } catch {
    // Filesystem and parser errors can contain private paths or manifest values.
    console.error("Backup verification failed. Stop before restoring and review the protected copy.");
    process.exitCode = 1;
  }
}
