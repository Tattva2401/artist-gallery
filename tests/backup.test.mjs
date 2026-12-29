import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { chmod, link, mkdir, mkdtemp, rename, rm, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { verifyRecovery } from "../scripts/verify-recovery.mjs";

const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const stamp = bytes => ({bytes:Buffer.byteLength(bytes),sha256:hash(bytes)});
async function backup(t) {
  const dir = await mkdtemp(join(tmpdir(),"private-fixture-"));
  t.after(() => rm(dir,{recursive:true,force:true}));
  const root = join(dir,"backup");
  await mkdir(root,{mode:0o700});
  await mkdir(join(root,"objects"),{mode:0o700});
  const put = (name, data) => writeFile(join(root,name),data,{mode:0o600});
  const manifest = {format:1,backupId:"sample",revision:"synthetic",cutoff:"2026-12-27T00:00:00.000Z",
    database:stamp("dump"),objects:[
      {bucket:"artworks",key:"private-key",version:null,...stamp("new")},
      {bucket:"artworks",key:"private-key",version:"previous",...stamp("old")},
      {bucket:"studio-artworks",key:"private-key",version:null,...stamp("alt")},
    ]};
  const save = async () => {
    const json = JSON.stringify(manifest);
    await put("snapshot.json",json);
    return hash(json);
  };
  await put("database.dump","dump");
  await put("objects/0.bin","new");
  await put("objects/1.bin","old");
  await put("objects/2.bin","alt");
  return {root,put,manifest,save,pin:await save()};
}

test("Backup verification checks each version and bucket, the database and the trusted manifest", async t => {
  const {root,put,pin,manifest,save} = await backup(t);
  const check = () => verifyRecovery(root,pin);
  assert.deepEqual(await check(),{databaseBytes:4,objects:3,objectBytes:9});
  await put("database.dump","damp");
  await assert.rejects(check(),/integrity/);
  await put("database.dump","dump");
  await put("objects/1.bin","new");
  await assert.rejects(check(),/integrity/);
  manifest.objects[1].sha256 = hash("new");
  await save();
  await assert.rejects(check(),/Manifest integrity/);
  manifest.objects[1].version = null;
  await assert.rejects(verifyRecovery(root,await save()),/Duplicate object/);
  manifest.objects[1].version = "previous";
  delete manifest.revision;
  await assert.rejects(verifyRecovery(root,await save()),/Incomplete studio/);
});

test("Missing, unexpected, renamed, shared and readable-by-others files stop recovery", async t => {
  const {root,pin,put} = await backup(t);
  const check = () => verifyRecovery(root,pin);
  const file = join(root,"objects","1.bin");
  const other = join(root,"objects","wrong.bin");
  await put("objects/wrong.bin","old");
  await assert.rejects(check(),/count mismatch/);
  await rm(file);
  await assert.rejects(check(),/Missing expected/);
  await rename(other,file);
  await chmod(file,0o644);
  await assert.rejects(check(),/Owner-only/);
  const target = join(root,"..","copy");
  await chmod(file,0o600);
  await rename(file,target);
  await assert.rejects(check(),/count mismatch/);
  await symlink(target,file);
  await assert.rejects(check());
  await rm(file);
  await link(target,file);
  await assert.rejects(check(),/independent regular/);
  await rm(file);
  await rename(target,file);
  assert.equal((await check()).objects,3);
});

test("Offline command returns failure without echoing paths, manifest values or parser errors", async t => {
  const {root,put,pin} = await backup(t);
  const run = digest => spawnSync(process.execPath,["scripts/verify-recovery.mjs",root,digest],{encoding:"utf8"});
  const ok = run(pin);
  assert.equal(ok.status,0);
  assert.match(ok.stdout,/Database restore still required/);
  assert.ok(!ok.stdout.includes("private-key"));
  await put("snapshot.json","private-key");
  const failed = run(hash("private-key"));
  assert.equal(failed.status,1);
  assert.equal(failed.stdout,"");
  assert.match(failed.stderr,/Backup verification failed/);
  assert.ok(!failed.stderr.includes(root) && !failed.stderr.includes("private-key"));
});
