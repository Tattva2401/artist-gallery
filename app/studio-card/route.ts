import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { studio } from "@/lib/studio-content";

export const dynamic = "force-static";

// Share only the approved identity. No catalogue images are persisted in the build.
export async function GET() {
  const mask = Buffer.from('<svg width="248" height="248"><circle cx="124" cy="124" r="112" fill="white"/></svg>');
  const emblem = await sharp(await readFile("public" + studio.logoSrc)).resize(248,248).ensureAlpha()
    .composite([{ input: mask, blend: "dest-in" }]).png().toBuffer();
  const card = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
    <rect width="1200" height="630" fill="#102945"/>
    <g fill="none" stroke="#c5a462">
      <rect x="24" y="24" width="1152" height="582"/>
      <circle cx="236" cy="315" r="140"/><circle cx="236" cy="315" r="148"/>
      <path d="M455 335h605"/>
    </g>
    <g fill="#faf7ef" font-family="Georgia, serif">
      <text x="450" y="292" font-size="76">${studio.name}</text>
      <text x="454" y="404" font-size="39">Paintings by ${studio.artistName}</text>
    </g>
  </svg>`);
  const png = await sharp(card).composite([{ input: emblem, left: 112, top: 191 }]).png().toBuffer();
  return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png" } });
}
