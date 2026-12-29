// Private paper worksheet. Only render verified intake images, never database records.
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { inspectCollection } from "./intake.mjs";

const manifest = JSON.parse(await readFile("tests/intake-manifest.json", "utf8"));
const captions = JSON.parse(await readFile("lib/studio/intake.json", "utf8"));
const works = new Map((await inspectCollection()).map(work => [work.hash, work]));
const escape = value => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const cards = [];
for (const [index, { hash }] of manifest.entries()) {
  const work = works.get(hash);
  if (!work || !captions[hash]) throw new Error("Check the intake manifest before printing.");
  works.delete(hash);
  const ref = "A" + String(index + 1).padStart(2, "0");
  const photo = await sharp(join("mom's artworks", work.file)).rotate()
    .resize(640, 480, { fit: "inside", withoutEnlargement: true }).webp({ quality: 85 }).toBuffer();
  const { title, altText } = captions[hash];
  cards.push(`<article><img src="data:image/webp;base64,${photo.toString("base64")}" alt="${escape(altText)}">
    <h2><b>${ref}</b> ${escape(title)}</h2><p>Artist’s title</p><div></div><div></div></article>`);
}
const sections = [];
for (let i = 0; i < cards.length; i += 6) {
  sections.push(`<section><header><span>Tattva Art Studio · Private</span><span>${1+i/6} / ${Math.ceil(cards.length/6)}</span></header>
    <h1>Painting titles</h1>
    <p>Match each photo to its number. Write the exact title below the working name, including punctuation. Leave it blank if undecided.</p>
    <main>${cards.slice(i,i+6).join("")}</main></section>`);
}
const output = `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">
<title>Painting titles · Tattva Art Studio</title>
<style>
*{box-sizing:border-box}body{background:#f6f3ec;color:#152e47;margin:0;font:15px/1.45 system-ui}
section{max-width:920px;margin:auto;padding:32px 22px}header{display:flex;justify-content:space-between;border-bottom:1px solid #957943;padding-bottom:9px;color:#725421;font-size:12px;letter-spacing:.08em;text-transform:uppercase}
h1,h2{font:normal 38px Georgia,serif;margin:12px 0 6px}h2{font-size:19px;overflow-wrap:anywhere}b{font:600 14px system-ui;color:#795619;margin-right:7px}
p{margin:0}main{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:24px;margin-top:20px}
article{break-inside:avoid}img{display:block;background:#ede9e0;width:100%;height:275px;object-fit:contain}
article p{font-size:12px;color:#50585e}article div{border-bottom:1px solid #a8afb3;height:25px}
@media screen and (max-width:600px){main{grid-template-columns:1fr}}
@page{size:A4;margin:12mm}
@media print{body{background:white;font-size:10pt}section{padding:0;break-after:page}section:last-child{break-after:auto}
h1{font-size:22pt;margin:2mm 0}main{gap:5mm 8mm;margin-top:4mm}h2{font-size:12pt;margin:2mm 0 1mm}
img{height:45mm}article div{height:6mm}}
</style><body>${sections.join("")}</body></html>`;
await mkdir(".studio-local", { recursive: true });
await writeFile(".studio-local/painting-titles.html", output, {mode:0o600});
console.log(`Prepared ${cards.length} paintings on ${sections.length} printable sheets.`);
