import { readdir, readFile, stat } from "node:fs/promises";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import sharp from "sharp";

export async function inspectCollection(directory = "mom's artworks") {
  const seen = new Map();
  const files = (await readdir(directory, { withFileTypes: true }))
    .filter(entry => entry.isFile() && /\.(jpe?g|png|webp)$/i.test(entry.name))
    .map(entry => entry.name).sort();
  for (const file of files) {
    const path = join(directory, file);
    if ((await stat(path)).size > 12 * 1024 * 1024) throw new Error(file + " exceeds 12 MB");
    const bytes = await readFile(path);
    const hash = createHash("sha256").update(bytes).digest("hex");
    const prior = seen.get(hash);
    if (prior) {
      prior.duplicates.push(file);
      continue;
    }
    const image = sharp(bytes, { limitInputPixels: 40000000, failOn: "warning" });
    const meta = await image.metadata();
    const { width, height } = meta.autoOrient ?? meta;
    await image.stats();
    seen.set(hash, { file, hash, width, height, duplicates: [] });
  }
  return [...seen.values()];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const works = await inspectCollection();
  const approved = JSON.parse(await readFile("lib/studio/intake.json", "utf8"));
  const current = new Set(works.map(work => work.hash));
  for (const file of works) {
    console.log(approved[file.hash]?.title ?? "Unreviewed", "—", file.file);
    for (const duplicate of file.duplicates) console.log("  Duplicate skipped:", duplicate);
  }
  const missing = Object.keys(approved).filter(hash => !current.has(hash));
  console.log(`${works.length} distinct images, ${missing.length} missing from the original set.`);
  if (missing.length) process.exitCode = 1;
}
